import { useState } from 'react';
import { Link, useRoute, useLocation } from 'wouter';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { LoadingState } from '@/components/governance/shared/LoadingState';
import { StatusBanner } from '@/components/governance/StatusBanner';
import { AgreementReviewDialog } from '@/components/governance/agreements/AgreementReviewDialog';
import { ActGatesPanel } from '@/components/governance/ActGatesPanel';
import { RecordDecisionAction } from '@/components/governance/RecordDecisionDialog';
import { useAgreement, useAttestAgreementConsent, useUpdateAgreementStatus, useWithdrawAgreementConsent, useRecordAgreementCeremony } from '@/hooks/use-governance';
import { useWalkthroughConsent } from '@/hooks/use-bridge';
import { useStatusExplanation } from '@/hooks/use-next-steps';
import { formatDate } from '@/lib/utils';
import { agreementStatusLabel, agreementStatusVariant } from '@/lib/agreement-status';
import { agreementTypeLabel } from '@/lib/agreement-type';
import { Pencil, History, ArrowLeft, CircleAlert, CheckCircle2, Gavel, FilePen } from 'lucide-react';
import { apiErrorMessage } from '@/lib/api-error-message';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { agreementMoveControl, isMembershipAgreement } from '@/lib/agreement-moves';
import { membershipWithdrawalWarning } from '@/lib/consent-gate';

const CONSENT_OPEN_STATUSES = ['consent', 'test', 'active', 'under_review'];
/** Statuses whose moves are review outcomes (buttons from the banner's moves), not ceremonies. */
const IN_FORCE_STATUSES = ['active', 'under_review', 'sunset'];

/** Bring the consent form into view and put the cursor in it (the `attest` move's own control). */
function focusConsentForm() {
  const field = document.getElementById('agreement-attestation');
  field?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  field?.focus();
}

export default function AgreementDetail() {
  const [, params] = useRoute('/agreements/:id');
  const id = params?.id ?? '';
  const [, navigate] = useLocation();
  const { data, isLoading, error } = useAgreement(id);
  const statusMutation = useUpdateAgreementStatus(id);
  const explanation = useStatusExplanation('agreement', id);
  const consentMutation = useAttestAgreementConsent(id);
  const letsTalkMutation = useWalkthroughConsent();
  const withdrawalMutation = useWithdrawAgreementConsent(id);
  const ceremonyMutation = useRecordAgreementCeremony(id);
  const [statusChanging, setStatusChanging] = useState(false);
  const [ceremonyEvidence, setCeremonyEvidence] = useState('');
  const [actNote, setActNote] = useState('');
  const [attestation, setAttestation] = useState('I have read and explicitly consent to this agreement.');
  const [showLetsTalk, setShowLetsTalk] = useState(false);
  const [letsTalkNote, setLetsTalkNote] = useState('');
  const [letsTalkSent, setLetsTalkSent] = useState(false);
  const [withdrawalReason, setWithdrawalReason] = useState('');
  const [confirmingWithdrawal, setConfirmingWithdrawal] = useState(false);

  if (isLoading) return <LoadingState message="Loading agreement..." />;

  if (error || !data) {
    return (
      <div className="text-center py-12">
        <p className="text-destructive">Failed to load agreement</p>
        <p className="text-sm text-muted-foreground mt-1">{error ? apiErrorMessage(error) : 'Not found'}</p>
        <Button asChild variant="outline" className="mt-4">
          <Link href="/agreements">Back to Agreements</Link>
        </Button>
      </div>
    );
  }

  const handleStatusChange = async (newStatus: string) => {
    setStatusChanging(true);
    try {
      await statusMutation.mutateAsync({
        status: newStatus,
        evidence: ceremonyEvidence.trim() || undefined,
      });
    } catch {
      // Rendered below the header from statusMutation.error
    } finally {
      setStatusChanging(false);
    }
  };

  const currentConsent = data.current_member_consent;
  const hasCurrentConsent = !!currentConsent && !currentConsent.withdrawn_at;
  const consentSummary = data.consent_summary;
  const nextCeremony = ({ draft: 'advice', advice: 'consent', consent: 'test', test: 'active' } as Record<string, string>)[data.status];
  const canConduct = data.caller_can_conduct ?? false;
  const inForce = IN_FORCE_STATUSES.includes(data.status);
  // FX-Maint (F2): each server move renders as its own control or not at all; `attest` is the consent form, never /status.
  const serverMoves = inForce && canConduct ? (explanation.data?.your_moves ?? []) : [];
  const reviewMoves = serverMoves.filter((move) => agreementMoveControl(move) === 'review');
  const consentMove = serverMoves.find((move) => agreementMoveControl(move) === 'consent');
  const blockedNotes = reviewMoves.filter((move) => !move.ready && move.blocked).map((move) => move.blocked as string);
  const ecosystemName = explanation.data?.ecosystem ?? 'this ecosystem';
  const membership = isMembershipAgreement(data);
  const isMember = data.caller_role != null;
  const canRecordActEvidence = isMember && (data.status === 'advice' || data.status === 'test');
  const declaredTestCases = data.act_policy?.test_cases ?? [];

  const handleRecordActEvidence = async () => {
    if (actNote.trim().length < 3) return;
    try {
      await ceremonyMutation.mutateAsync({ stage: data.status, note: actNote.trim() });
      setActNote('');
    } catch {
      // Error surfaced via ceremonyMutation.error
    }
  };
  const needsMyConsent =
    data.requires_explicit_consent && !hasCurrentConsent && CONSENT_OPEN_STATUSES.includes(data.status);
  const consentPending =
    data.requires_explicit_consent && !hasCurrentConsent && !CONSENT_OPEN_STATUSES.includes(data.status);

  return (
    <div className="space-y-6">
      {/* Back link */}
      <Button asChild variant="ghost" size="sm">
        <Link href="/agreements">
          <ArrowLeft className="h-4 w-4 mr-1" />
          Back to Agreements
        </Link>
      </Button>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div className="space-y-2">
          <h1 className="text-3xl font-bold">{data.title}</h1>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={agreementStatusVariant(data.status)}>{agreementStatusLabel(data.status)}</Badge>
            <Badge variant="outline">{agreementTypeLabel(data.type)}</Badge>
            <span className="text-sm text-muted-foreground">v{data.version}</span>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {/* The server's edit rule (PUT): a draft or advice agreement, an active member there. `caller_can_rollback` is
              that rule; in force, "Propose a change" below is the way (p3-health-audit-and-review-10). */}
          {(data.status === 'draft' || data.status === 'advice') && data.caller_can_rollback && (
            <Button asChild variant="outline" size="sm">
              <Link href={`/agreements/${id}/edit`}>
                <Pencil className="h-4 w-4 mr-1" />
                Edit
              </Link>
            </Button>
          )}
          <Button asChild variant="outline" size="sm">
            <Link href={`/agreements/${id}/history`}>
              <History className="h-4 w-4 mr-1" />
              History
            </Link>
          </Button>
          {/* An agreement in force changes through a ratified amending proposal, then a steward registers it. */}
          {data.caller_can_propose_change && (
            <Button asChild size="sm">
              <Link href={`/proposals/new?amends=${id}`}>
                <FilePen className="h-4 w-4 mr-1" aria-hidden="true" />
                Propose a change
              </Link>
            </Button>
          )}
          {canConduct && !inForce && (
            <Select onValueChange={handleStatusChange} disabled={statusChanging}>
              <SelectTrigger className="w-[160px] h-9">
                <SelectValue placeholder="Change Status" />
              </SelectTrigger>
              <SelectContent>
                {data.status === 'draft' && <SelectItem value="advice">Advice</SelectItem>}
                {data.status === 'advice' && <SelectItem value="consent">Consent</SelectItem>}
                {data.status === 'consent' && (
                  <SelectItem value="test">Begin Test Ceremony</SelectItem>
                )}
                {data.status === 'test' && <SelectItem value="active">Active</SelectItem>}
              </SelectContent>
            </Select>
          )}
          {reviewMoves.map((move) => (
            <AgreementReviewDialog key={move.move} agreement={data} move={move} />
          ))}
          {consentMove && needsMyConsent && (
            <Button type="button" size="sm" className="min-h-11" onClick={focusConsentForm}>
              {consentMove.label}
            </Button>
          )}
        </div>
      </div>

      {blockedNotes.map((note) => (
        <p key={note} className="border-2 border-strong-border bg-muted p-3 text-sm" role="status">{note}</p>
      ))}

      {statusMutation.error && (
        <div className="border-2 border-destructive bg-destructive/10 p-3 text-sm text-destructive" role="alert">
          {apiErrorMessage(statusMutation.error)}
        </div>
      )}

      <StatusBanner kind="agreement" id={data.id} />

      {data.review_overdue && (
        <p className="border-2 border-warning bg-warning/10 p-3 text-sm font-medium">
          Review overdue: this agreement is still in force, and its review date ({formatDate(data.review_date)}) has passed.
        </p>
      )}

      {/* Next action — the one thing this agreement needs from the caller right now */}
      {needsMyConsent && (
        <div className="border-2 border-warning bg-warning/10 p-5 space-y-3">
          <div className="flex items-center gap-2 text-warning">
            <CircleAlert className="h-5 w-5 shrink-0" />
            <p className="font-bold">Your consent is needed on this agreement</p>
          </div>
          <p className="text-sm">
            Read the agreement text below, then record your explicit attestation.
            {data.alignment_points > 0 && ` Consenting earns +${data.alignment_points} alignment.`}
          </p>
          <div className="space-y-2">
            <Label htmlFor="agreement-attestation">Your explicit consent</Label>
            <Textarea
              id="agreement-attestation"
              value={attestation}
              onChange={(event) => setAttestation(event.target.value)}
              rows={3}
            />
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                disabled={attestation.trim().length < 8 || consentMutation.isPending}
                onClick={() => consentMutation.mutate(attestation.trim())}
              >
                I Consent
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={letsTalkMutation.isPending}
                onClick={() => setShowLetsTalk((v) => !v)}
                data-testid="button-agreement-lets-talk"
              >
                Have a question / Let's Talk
              </Button>
            </div>
            {showLetsTalk && (
              <div className="space-y-2 border-t border-border pt-3">
                <Label htmlFor="agreement-lets-talk-note">Question for stewards</Label>
                <Textarea
                  id="agreement-lets-talk-note"
                  rows={2}
                  value={letsTalkNote}
                  onChange={(e) => setLetsTalkNote(e.target.value)}
                  placeholder="Share what you'd like to discuss before consenting…"
                />
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    disabled={!letsTalkNote.trim() || letsTalkMutation.isPending}
                    onClick={async () => {
                      try {
                        await letsTalkMutation.mutateAsync({
                          agreementId: id,
                          consent_stance: 'lets_talk',
                          talk_note: letsTalkNote.trim(),
                        });
                        setShowLetsTalk(false);
                        setLetsTalkSent(true);
                      } catch {
                        // Rendered below via letsTalkMutation.error
                      }
                    }}
                  >
                    {letsTalkMutation.isPending ? 'Sending…' : "Send Let's Talk note"}
                  </Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => setShowLetsTalk(false)}>
                    Cancel
                  </Button>
                </div>
              </div>
            )}
            {letsTalkSent && (
              <p role="status" className="text-sm font-medium">
                Sent to stewards for follow-up. Consent remains open until you're ready.
              </p>
            )}
          </div>
          {consentMutation.error && (
            <p className="text-sm text-destructive" role="alert">
              {apiErrorMessage(consentMutation.error)}
            </p>
          )}
          {letsTalkMutation.error && (
            <p className="text-sm text-destructive" role="alert">
              {apiErrorMessage(letsTalkMutation.error)}
            </p>
          )}
        </div>
      )}

      {hasCurrentConsent && (
        <div className="flex items-center gap-3 border-2 border-success bg-success/10 p-4 text-success">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <p className="text-sm font-medium">
            You consented to v{currentConsent.agreement_version} on {formatDate(currentConsent.attested_at)}.
            {currentConsent.alignment_awarded > 0 && ` Alignment earned: +${currentConsent.alignment_awarded}.`}
          </p>
        </div>
      )}

      {consentPending && (
        <div className="flex items-center gap-3 border-2 border-strong-border bg-muted p-4">
          <CircleAlert className="h-5 w-5 shrink-0 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            This agreement will need your consent. Consent opens when the consent ceremony begins — the
            agreement is currently in {agreementStatusLabel(data.status)}.
          </p>
        </div>
      )}

      {nextCeremony && canConduct && (
        <div className="flex items-center gap-3 border-2 border-primary bg-primary/10 p-4">
          <Gavel className="h-5 w-5 shrink-0 text-primary" />
          <p className="text-sm font-medium">
            Next stage: {agreementStatusLabel(nextCeremony)}. Write its evidence below, then change the status:
            that recorded move is the {agreementStatusLabel(nextCeremony)} ceremony.
          </p>
        </div>
      )}

      {nextCeremony && !canConduct && (
        <div className="flex items-center gap-3 border-2 border-strong-border bg-muted p-4">
          <Gavel className="h-5 w-5 shrink-0 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            Waiting for an admin or owner to move it to {agreementStatusLabel(nextCeremony)}. Each stage move, with
            its written evidence, is the agreement's recorded ceremony.
          </p>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Main column */}
        <div className="space-y-6 lg:col-span-2">
          {/* Companion plain-language summary */}
          {data.plain_summary && (
            <Card className="border-2 border-strong-border">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">In plain language</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground" data-testid="agreement-plain-summary">
                  {data.plain_summary}
                </p>
              </CardContent>
            </Card>
          )}

          {/* Full text — read before consent */}
          {data.text && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Agreement Text</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="whitespace-pre-wrap text-sm leading-relaxed">{data.text}</div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Consent & Participation</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid gap-4 text-sm sm:grid-cols-2">
                <div>
                  <p className="text-muted-foreground">Consent required</p>
                  <p className="font-medium">{data.requires_explicit_consent ? 'Yes' : 'No'}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Consent progress</p>
                  <p className="font-medium">
                    {consentSummary ? `${consentSummary.consented} of ${consentSummary.required}` : 'Not started'}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Alignment earned</p>
                  <p className="font-medium">+{data.alignment_points} when you consent</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Participation gates</p>
                  <p className="font-medium capitalize">
                    {data.prerequisite_scopes.length ? data.prerequisite_scopes.join(', ') : 'None'}
                  </p>
                </div>
              </div>

              {nextCeremony && canConduct && (
                <div className="space-y-2 border-t border-border pt-4">
                  <Label htmlFor="ceremony-evidence">{agreementStatusLabel(nextCeremony)} ceremony evidence *</Label>
                  <Textarea
                    id="ceremony-evidence"
                    value={ceremonyEvidence}
                    onChange={(event) => setCeremonyEvidence(event.target.value)}
                    placeholder="Who took part, the evidence and the outcome: recorded with this stage move."
                    rows={3}
                  />
                  <p className="text-xs text-muted-foreground">This lifecycle transition is blocked until documented evidence is recorded.</p>
                </div>
              )}

              {hasCurrentConsent && (
                <div className="space-y-2 border-t border-border pt-4">
                  <Label htmlFor="withdrawal-reason">Withdraw consent</Label>
                  <Textarea
                    id="withdrawal-reason"
                    value={withdrawalReason}
                    onChange={(event) => setWithdrawalReason(event.target.value)}
                    placeholder="Explain your reasoned withdrawal (required)."
                    rows={2}
                  />
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    disabled={withdrawalReason.trim().length < 3 || withdrawalMutation.isPending}
                    onClick={() => (membership ? setConfirmingWithdrawal(true) : withdrawalMutation.mutate(withdrawalReason.trim()))}
                  >
                    Withdraw Consent
                  </Button>
                  {withdrawalMutation.error && (
                    <p className="text-sm text-destructive" role="alert">
                      {apiErrorMessage(withdrawalMutation.error)}
                    </p>
                  )}
                  {/* Owner default: withdrawing consent to a membership agreement returns the member to pending. */}
                  <AlertDialog open={confirmingWithdrawal} onOpenChange={setConfirmingWithdrawal}>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Withdraw your consent to this membership agreement?</AlertDialogTitle>
                        <AlertDialogDescription>{membershipWithdrawalWarning(ecosystemName)}</AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel className="min-h-11">Keep my consent</AlertDialogCancel>
                        <AlertDialogAction
                          className="min-h-11"
                          onClick={() => withdrawalMutation.mutate(withdrawalReason.trim())}
                        >
                          Withdraw consent
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              )}
            </CardContent>
          </Card>

          {canRecordActEvidence && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">
                  {data.status === 'advice' ? 'Record an Advice Round' : 'Submit Test Evidence'}
                </CardTitle>
                <p className="text-xs text-muted-foreground">
                  {data.status === 'advice'
                    ? 'Each recorded round counts toward the declared minimum. The consent ceremony opens automatically when it is met.'
                    : 'Each evidence record counts toward the declared test cases. Activation happens automatically when all are evidenced.'}
                </p>
              </CardHeader>
              <CardContent className="space-y-3">
                {data.status === 'test' && declaredTestCases.length > 0 && (
                  <div>
                    <p className="text-xs text-muted-foreground">Declared test cases</p>
                    <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">
                      {declaredTestCases.map((c) => <li key={c}>{c}</li>)}
                    </ul>
                  </div>
                )}
                <div className="space-y-2">
                  <Label htmlFor="act-evidence-note">
                    {data.status === 'advice' ? 'Round summary *' : 'Evidence note *'}
                  </Label>
                  <Textarea
                    id="act-evidence-note"
                    value={actNote}
                    onChange={(event) => setActNote(event.target.value)}
                    placeholder={data.status === 'advice'
                      ? 'Summarize the advice gathered in this round and any text changes made.'
                      : 'Name the declared test case and describe the observed evidence.'}
                    rows={3}
                  />
                </div>
                <Button
                  type="button"
                  disabled={actNote.trim().length < 3 || ceremonyMutation.isPending}
                  onClick={handleRecordActEvidence}
                >
                  {ceremonyMutation.isPending
                    ? 'Recording...'
                    : data.status === 'advice' ? 'Record Advice Round' : 'Submit Evidence'}
                </Button>
                {ceremonyMutation.error && (
                  <p className="text-sm text-destructive" role="alert">
                    {apiErrorMessage(ceremonyMutation.error)}
                  </p>
                )}
              </CardContent>
            </Card>
          )}

          {data.ceremonies.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Ceremonies</CardTitle>
                <p className="text-xs text-muted-foreground">
                  Ceremonies are the recorded stage moves: each entry is a stage the agreement entered (or an advice
                  round or test evidence recorded on the way), when, and the evidence written with it.
                </p>
              </CardHeader>
              <CardContent>
                <div className="grid gap-3 sm:grid-cols-2">
                  {data.ceremonies.map((ceremony) => (
                    <div key={ceremony.id} className="border border-border p-3 text-sm">
                      <p className="font-medium capitalize">{ceremony.stage}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{formatDate(ceremony.completed_at)}</p>
                      {ceremony.evidence && <p className="mt-2 text-muted-foreground">{ceremony.evidence}</p>}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Rail column */}
        <div className="space-y-6">
          {data.gates && (
            <ActGatesPanel gates={data.gates} status={data.status} kind="agreement" registeredFrom={data.registered_from_proposal} />
          )}
          {data.status === 'active' && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Your Decision</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="mb-3 text-sm text-muted-foreground">
                  This agreement is active. Record your personal decision about it — it stays yours
                  and doubles as a follow-up task.
                </p>
                <RecordDecisionAction
                  subjectType="agreement"
                  subjectId={id}
                  subjectTitle={data.title}
                  actionLabel="Record your decision"
                />
              </CardContent>
            </Card>
          )}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Details</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-1 gap-4 text-sm">
                <div>
                  <dt className="text-muted-foreground">Proposer</dt>
                  <dd className="font-medium">{data.proposer || '-'}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Domain</dt>
                  <dd className="font-medium">{data.domain || '-'}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Hierarchy Level</dt>
                  <dd className="font-medium">{data.hierarchy_level}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Ratification Date</dt>
                  <dd className="font-medium">{formatDate(data.ratification_date)}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Review Date</dt>
                  <dd className="font-medium">{formatDate(data.review_date)}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Sunset Date</dt>
                  <dd className="font-medium">{formatDate(data.sunset_date)}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Created</dt>
                  <dd className="font-medium">{new Date(data.created_at).toLocaleDateString()}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Last Updated</dt>
                  <dd className="font-medium">{new Date(data.updated_at).toLocaleDateString()}</dd>
                </div>
                {data.affected_parties && (
                  <div>
                    <dt className="text-muted-foreground">Affected Parties</dt>
                    <dd className="flex flex-wrap gap-1 mt-1">
                      {Array.isArray(data.affected_parties)
                        ? data.affected_parties.map((party) => (
                            <Badge key={party} variant="secondary">{party}</Badge>
                          ))
                        : Object.entries(data.affected_parties).map(([key, val]) => (
                            <Badge key={key} variant="secondary">
                              {Array.isArray(val) ? val.join(', ') : key}
                            </Badge>
                          ))
                      }
                    </dd>
                  </div>
                )}
              </dl>
            </CardContent>
          </Card>

          {/* Ratification records */}
          {data.ratification_records.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Ratification Records</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <Table aria-label="Ratification records">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Participant</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Position</TableHead>
                      <TableHead>Date</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.ratification_records.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell className="font-medium">{r.participant}</TableCell>
                        <TableCell>{r.role || '-'}</TableCell>
                        <TableCell>{r.position || '-'}</TableCell>
                        <TableCell>{formatDate(r.date)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
