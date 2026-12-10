import { useState } from 'react';
import { AlertTriangle, Clock, GitBranch, Scale, ShieldAlert, Thermometer } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { apiErrorMessage } from '@/lib/api-error-message';
import {
  useAddressObjection,
  useAppealRoughConsensus,
  useCallRoughConsensus,
  useCreateAlternative,
  useFlagUnheardPower,
  useProposalAlternatives,
  useProposalTemperature,
  useSubmitTemperature,
  useUpdateAlternativeStatus,
} from '@/hooks/use-rough-consensus';
import type {
  AccommodationStatus,
  ActConsentGateDetail,
  AlternativeStatus,
  ProposalDetail as ProposalDetailData,
  TemperatureSignal,
} from '@/types/api';

const TEMPERATURE_OPTIONS: Array<{ value: TemperatureSignal; label: string }> = [
  { value: 'strong_support', label: 'Strong support' },
  { value: 'can_live_with', label: 'Can live with' },
  { value: 'concern', label: 'Concern' },
];

const ACCOMMODATION_OPTIONS: Array<{ value: AccommodationStatus; label: string }> = [
  { value: 'accommodated', label: 'Accommodated in proposal' },
  { value: 'weighed_tradeoff_documented', label: 'Weighed trade-off documented' },
  { value: 'out_of_charter_scope', label: 'Out of charter scope' },
];

function formatCountdown(endsAtIso: string | null | undefined): string | null {
  if (!endsAtIso) return null;
  const diffMs = Date.parse(endsAtIso) - Date.now();
  if (Number.isNaN(diffMs)) return null;
  if (diffMs <= 0) return 'Confirmation window ended';
  const hours = Math.floor(diffMs / 3600_000);
  const minutes = Math.floor((diffMs % 3600_000) / 60_000);
  return `${hours}h ${minutes}m remaining`;
}

export function TemperaturePollCard({
  proposalId,
  canParticipate,
}: {
  proposalId: string;
  canParticipate: boolean;
}) {
  const query = useProposalTemperature(proposalId);
  const submit = useSubmitTemperature(proposalId);
  const [note, setNote] = useState('');

  const data = query.data;
  const counts = data?.counts ?? { strong_support: 0, can_live_with: 0, concern: 0 };

  return (
    <Card className="border-2 border-strong-border">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center justify-between gap-2 text-base">
          <span className="flex items-center gap-2">
            <Thermometer className="h-4 w-4" aria-hidden="true" />
            Temperature poll
          </span>
          <Badge variant="outline">Informational only</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-3 gap-2 text-center">
          {TEMPERATURE_OPTIONS.map((opt) => (
            <div key={opt.value} className="border border-border p-2.5">
              <p className="text-xl font-black">{counts[opt.value] ?? 0}</p>
              <p className="text-xs text-muted-foreground">{opt.label}</p>
            </div>
          ))}
        </div>

        {canParticipate && (
          <div className="space-y-2 border-t border-border pt-3">
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional brief note…"
              aria-label="Temperature note"
            />
            <div className="flex flex-wrap gap-2">
              {TEMPERATURE_OPTIONS.map((opt) => (
                <Button
                  key={opt.value}
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={submit.isPending}
                  data-testid={`button-temp-${opt.value}`}
                  onClick={() => {
                    submit.mutate({ signal: opt.value, note: note.trim() || undefined });
                    setNote('');
                  }}
                >
                  {opt.label}
                </Button>
              ))}
            </div>
            {submit.error && (
              <p role="alert" className="text-xs text-destructive">{apiErrorMessage(submit.error)}</p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function RoughConsensusCallerPanel({
  data,
  canParticipate,
}: {
  data: ProposalDetailData;
  canParticipate: boolean;
}) {
  const gate = data.gates?.consent as (NonNullable<ProposalDetailData['gates']>['consent'] & ActConsentGateDetail) | undefined;
  const isRough =
    data.decision_type === 'rough_consensus' || gate?.mode === 'rough_consensus';
  if (!isRough) return null;

  const addressObjection = useAddressObjection(data.id);
  const callConsensus = useCallRoughConsensus(data.id);
  const flagUnheard = useFlagUnheardPower(data.id);
  const appeal = useAppealRoughConsensus(data.id);

  const [objectorName, setObjectorName] = useState('');
  const [accommodationStatus, setAccommodationStatus] = useState<AccommodationStatus>('accommodated');
  const [howAddressed, setHowAddressed] = useState('');
  const [callRationale, setCallRationale] = useState('');
  const [appealReason, setAppealReason] = useState('');
  const [dissentNote, setDissentNote] = useState('');

  const countdown = formatCountdown(data.rough_consensus_confirm_ends_at ?? gate?.rough_consensus_confirm_ends_at);
  const isProposer = data.caller_is_proposer ?? false;
  const canManage = data.caller_can_manage ?? false;
  const canCall = canParticipate && !isProposer && canManage;
  const callerObjected = data.caller_position?.position === 'object';

  return (
    <Card className="border-2 border-strong-border" data-testid="rough-consensus-panel">
      <CardHeader className="pb-3">
        <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
          <span className="flex items-center gap-2">
            <Scale className="h-4 w-4" aria-hidden="true" />
            Rough Consensus (RFC 7282)
          </span>
          {gate?.appeal_hold && <Badge variant="destructive">Safeguard appeal hold</Badge>}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        {/* Summary metrics */}
        <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
          <span>Unaddressed objections: <strong className="text-foreground">{gate?.unaddressed_objections ?? 0}</strong></span>
          <span>Addressed: <strong className="text-foreground">{gate?.addressed_objections ?? 0}</strong></span>
          <span>Open appeals: <strong className="text-foreground">{gate?.open_appeals ?? 0}</strong></span>
        </div>

        {/* Called state & 48h countdown */}
        {data.rough_consensus_called_at && (
          <div className="space-y-2 border-2 border-strong-border bg-muted/40 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-sm font-bold">
                <Clock className="h-4 w-4" aria-hidden="true" />
                Rough consensus called
              </span>
              {countdown && <Badge variant="secondary">{countdown}</Badge>}
            </div>
            {data.rough_consensus_rationale && (
              <p className="whitespace-pre-wrap text-sm text-muted-foreground">{data.rough_consensus_rationale}</p>
            )}
          </div>
        )}

        {/* Address objection form */}
        {data.status === 'consent' && canManage && (
          <form
            className="space-y-3 border-t border-border pt-4"
            onSubmit={async (e) => {
              e.preventDefault();
              if (howAddressed.trim().length < 40) return;
              try {
                await addressObjection.mutateAsync({
                  objector: objectorName.trim() || undefined,
                  accommodation_status: accommodationStatus,
                  how_addressed: howAddressed.trim(),
                });
                setObjectorName('');
                setHowAddressed('');
              } catch {
                // Shown via addressObjection.error
              }
            }}
          >
            <p className="text-sm font-bold">Address an objection</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="rc-objector">Objector name</Label>
                <Input
                  id="rc-objector"
                  value={objectorName}
                  onChange={(e) => setObjectorName(e.target.value)}
                  placeholder="Member display name"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="rc-accommodation">Accommodation status</Label>
                <Select
                  value={accommodationStatus}
                  onValueChange={(v) => setAccommodationStatus(v as AccommodationStatus)}
                >
                  <SelectTrigger id="rc-accommodation">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ACCOMMODATION_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="rc-how-addressed">How addressed (min 40 chars)</Label>
              <Textarea
                id="rc-how-addressed"
                rows={2}
                value={howAddressed}
                onChange={(e) => setHowAddressed(e.target.value)}
                placeholder="Document how the objection was accommodated or weighed…"
              />
            </div>
            {addressObjection.error && (
              <p role="alert" className="text-xs text-destructive">{apiErrorMessage(addressObjection.error)}</p>
            )}
            <Button type="submit" size="sm" variant="outline" disabled={addressObjection.isPending || howAddressed.trim().length < 40}>
              {addressObjection.isPending ? 'Saving…' : 'Record accommodation'}
            </Button>
          </form>
        )}

        {/* Consensus caller action */}
        {data.status === 'consent' && canCall && !data.rough_consensus_called_at && (
          <form
            className="space-y-2 border-t border-border pt-4"
            onSubmit={async (e) => {
              e.preventDefault();
              if (callRationale.trim().length < 40) return;
              try {
                await callConsensus.mutateAsync(callRationale.trim());
                setCallRationale('');
              } catch {
                // Shown via callConsensus.error
              }
            }}
          >
            <Label htmlFor="rc-call-rationale" className="text-sm font-bold">
              Call rough consensus (non-author, min 40 chars)
            </Label>
            <Textarea
              id="rc-call-rationale"
              rows={2}
              value={callRationale}
              onChange={(e) => setCallRationale(e.target.value)}
              placeholder="Summarize why objections have been addressed and rough consensus holds…"
            />
            {callConsensus.error && (
              <p role="alert" className="text-xs text-destructive">{apiErrorMessage(callConsensus.error)}</p>
            )}
            <Button type="submit" size="sm" disabled={callConsensus.isPending || callRationale.trim().length < 40}>
              {callConsensus.isPending ? 'Calling…' : 'Call rough consensus (48h window)'}
            </Button>
          </form>
        )}

        {/* Dissent & Safeguard Appeal */}
        {canParticipate && data.status === 'consent' && (
          <div className="space-y-3 border-t border-border pt-4">
            <p className="flex items-center gap-1.5 text-sm font-bold">
              <ShieldAlert className="h-4 w-4" aria-hidden="true" />
              Dissent &amp; safeguard appeal
            </p>
            {callerObjected && (
              <div className="flex flex-wrap gap-2">
                <Input
                  value={dissentNote}
                  onChange={(e) => setDissentNote(e.target.value)}
                  placeholder="Optional note on unheard concern"
                  className="max-w-xs"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={flagUnheard.isPending}
                  onClick={() => {
                    flagUnheard.mutate(dissentNote.trim());
                    setDissentNote('');
                  }}
                >
                  <AlertTriangle className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                  Flag unheard power
                </Button>
              </div>
            )}
            <form
              className="flex flex-wrap gap-2"
              onSubmit={async (e) => {
                e.preventDefault();
                if (appealReason.trim().length < 10) return;
                try {
                  await appeal.mutateAsync(appealReason.trim());
                  setAppealReason('');
                } catch {
                  // Shown via appeal.error
                }
              }}
            >
              <Input
                value={appealReason}
                onChange={(e) => setAppealReason(e.target.value)}
                placeholder="Reason to file or co-sign a 2-member safeguard appeal (min 10 chars)"
                className="min-w-[240px] flex-1"
              />
              <Button type="submit" size="sm" variant="destructive" disabled={appeal.isPending || appealReason.trim().length < 10}>
                {appeal.isPending ? 'Submitting…' : 'File / co-sign appeal'}
              </Button>
            </form>
            {appeal.error && (
              <p role="alert" className="text-xs text-destructive">{apiErrorMessage(appeal.error)}</p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function AlternativesSection({
  proposalId,
  proposalStatus,
  canParticipate,
  canManage,
}: {
  proposalId: string;
  proposalStatus: string;
  canParticipate: boolean;
  canManage: boolean;
}) {
  const query = useProposalAlternatives(proposalId);
  const createAlt = useCreateAlternative(proposalId);
  const updateStatus = useUpdateAlternativeStatus(proposalId);

  const [openForm, setOpenForm] = useState(false);
  const [title, setTitle] = useState('');
  const [proposedChange, setProposedChange] = useState('');
  const [rationale, setRationale] = useState('');

  const items = query.data?.items ?? [];
  const canProposeAlt = canParticipate && (proposalStatus === 'advice' || proposalStatus === 'consent');

  return (
    <Card className="border-2 border-strong-border" data-testid="alternatives-section">
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <GitBranch className="h-4 w-4" aria-hidden="true" />
          Alternatives ({items.length})
        </CardTitle>
        {canProposeAlt && (
          <Button type="button" size="sm" variant="outline" onClick={() => setOpenForm((v) => !v)}>
            {openForm ? 'Close' : 'Propose alternative'}
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {openForm && canProposeAlt && (
          <form
            className="space-y-3 border border-border p-3"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!title.trim() || !proposedChange.trim() || !rationale.trim()) return;
              try {
                await createAlt.mutateAsync({
                  title: title.trim(),
                  proposed_change: proposedChange.trim(),
                  rationale: rationale.trim(),
                });
                setTitle('');
                setProposedChange('');
                setRationale('');
                setOpenForm(false);
              } catch {
                // Shown via createAlt.error
              }
            }}
          >
            <div className="space-y-1">
              <Label htmlFor="alt-title">Title *</Label>
              <Input id="alt-title" value={title} onChange={(e) => setTitle(e.target.value)} required />
            </div>
            <div className="space-y-1">
              <Label htmlFor="alt-change">Proposed change *</Label>
              <Textarea id="alt-change" rows={3} value={proposedChange} onChange={(e) => setProposedChange(e.target.value)} required />
            </div>
            <div className="space-y-1">
              <Label htmlFor="alt-rationale">Rationale *</Label>
              <Textarea id="alt-rationale" rows={2} value={rationale} onChange={(e) => setRationale(e.target.value)} required />
            </div>
            {createAlt.error && (
              <p role="alert" className="text-xs text-destructive">{apiErrorMessage(createAlt.error)}</p>
            )}
            <Button type="submit" size="sm" disabled={createAlt.isPending || !title.trim() || !proposedChange.trim() || !rationale.trim()}>
              {createAlt.isPending ? 'Saving…' : 'Submit alternative'}
            </Button>
          </form>
        )}

        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">No counter-proposals yet.</p>
        ) : (
          <ul className="space-y-3">
            {items.map((alt) => (
              <li key={alt.id} className="space-y-2 border border-border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-sm">{alt.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {alt.author_name} · {new Date(alt.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  {canManage ? (
                    <Select
                      value={alt.status}
                      onValueChange={(v) => updateStatus.mutate({ altId: alt.id, status: v as AlternativeStatus })}
                    >
                      <SelectTrigger className="h-8 w-32 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="open">Open</SelectItem>
                        <SelectItem value="integrated">Integrated</SelectItem>
                        <SelectItem value="selected">Selected</SelectItem>
                        <SelectItem value="declined">Declined</SelectItem>
                      </SelectContent>
                    </Select>
                  ) : (
                    <Badge variant="outline">{alt.status}</Badge>
                  )}
                </div>
                <p className="whitespace-pre-wrap text-sm">{alt.proposed_change}</p>
                <p className="text-xs text-muted-foreground">{alt.rationale}</p>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
