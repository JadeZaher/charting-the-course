import { useEffect, useState } from 'react';
import { Link } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import { Check, FileCheck2, Loader2, MessageCircleQuestion, RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/contexts/AuthContext';
import { useWalkthroughAgreements, useWalkthroughConsent } from '@/hooks/use-bridge';
import { useJoinEcosystem } from '@/hooks/use-onboarding';
import { apiErrorMessage } from '@/lib/api-error-message';
import { activeEcosystemIds, consentGateHeading } from '@/lib/consent-gate';
import type { JoinGates } from '@/lib/join-gates';
import { keys } from '@/lib/query-keys';
import type { PendingConsentGate, WalkthroughAgreementItem } from '@/types/api';
import { JoinRequirements } from '@/components/JoinRequirements';

/** The agreement-consent gate: what a pending member must consent to before taking part (see client/src/AGENTS.md). */
export default function ConsentGatePage() {
  const { pendingConsents, ecosystems, member, refreshSession } = useAuth();
  const queryClient = useQueryClient();
  const [isChecking, setIsChecking] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [liveGates, setLiveGates] = useState<Record<string, JoinGates>>({});

  const checkAgain = async () => {
    setIsChecking(true);
    setStatusMessage('Checking status.');
    try {
      await Promise.all([
        refreshSession(),
        queryClient.invalidateQueries({ queryKey: keys.joinGates.all }),
        queryClient.invalidateQueries({ queryKey: keys.onboarding.all }),
      ]);
      setStatusMessage('Status refreshed.');
    } catch {
      setStatusMessage('Status could not be refreshed.');
    } finally {
      setIsChecking(false);
    }
  };

  // Consent is recorded on each agreement's page or inline below; re-read the gate on mount.
  useEffect(() => {
    void checkAgain();
  }, []);

  if (pendingConsents.length === 0) {
    const isActiveSomewhere = activeEcosystemIds({ pendingConsents, memberships: ecosystems, member }).length > 0;
    return (
      <section className="mx-auto min-w-0 max-w-2xl border-2 border-strong-border bg-card p-4 sm:p-10" aria-live="polite">
        <p className="sr-only" role={statusMessage === 'Status could not be refreshed.' ? 'alert' : 'status'}>{statusMessage}</p>
        <FileCheck2 className="h-8 w-8" aria-hidden="true" />
        {isActiveSomewhere ? (
          <>
            <h1 className="mt-5 break-words text-3xl font-black tracking-[-0.035em] text-wrap">You're an active member</h1>
            <p className="mt-3 text-sm leading-7 text-muted-foreground">No ecosystem agreements are waiting for your consent.</p>
            <Button asChild className="mt-8">
              <Link href="/dashboard">Go to your dashboard</Link>
            </Button>
          </>
        ) : (
          <>
            <h1 className="mt-5 break-words text-3xl font-black tracking-[-0.035em] text-wrap">Nothing is waiting for your consent</h1>
            <p className="mt-3 text-sm leading-7 text-muted-foreground">
              You are not taking part in an ecosystem right now. Find one to learn about and join.
            </p>
            <Button asChild className="mt-8">
              <Link href="/ecosystems">Find an ecosystem</Link>
            </Button>
          </>
        )}
      </section>
    );
  }

  return (
    <div className="mx-auto min-w-0 max-w-2xl space-y-6">
      <p className="sr-only" role={statusMessage === 'Status could not be refreshed.' ? 'alert' : 'status'}>{statusMessage}</p>
      {pendingConsents.map((gate, index) => {
        const Heading = consentGateHeading(index);
        const activeGates = liveGates[gate.ecosystem_id] ?? gate.join_gates;
        return (
          <section key={gate.ecosystem_id} className="min-w-0 border-2 border-strong-border bg-card p-4 sm:p-10" aria-labelledby={`gate-${gate.ecosystem_id}`}>
            <FileCheck2 className="h-8 w-8" aria-hidden="true" />
            <Heading id={`gate-${gate.ecosystem_id}`} className="mt-5 break-words text-3xl font-black tracking-[-0.035em] text-wrap">
              Before you take part in {gate.ecosystem_name}
            </Heading>
            <p className="mt-3 text-sm leading-7 text-muted-foreground">
              Review and consent to the membership agreements below, or flag any item to talk through with a steward first.
            </p>

            <WalkthroughAgreementList
              ecosystemId={gate.ecosystem_id}
              onConsentChanged={() => void checkAgain()}
            />

            {gate.join_gates ? (
              <>
                <div className="mt-6">
                  <JoinRequirements
                    type="ecosystem"
                    id={gate.ecosystem_id}
                    gates={gate.join_gates}
                    ecosystemId={gate.ecosystem_id}
                    returnTo="/welcome/consent"
                    onStatusChange={(updated) => {
                      setLiveGates((prev) =>
                        prev[gate.ecosystem_id] === updated ? prev : { ...prev, [gate.ecosystem_id]: updated },
                      );
                    }}
                  />
                </div>
                {gate.required_agreements.length === 0 && activeGates?.required_agreements.length === 0 && activeGates.eligible && (
                  <CheckMembership gate={gate} />
                )}
              </>
            ) : gate.required_agreements.length === 0 ? (
              <CheckMembership gate={gate} />
            ) : null}

            <p className="mt-6 text-sm">
              <Link href={`/ethos/${gate.ecosystem_id}`} className="font-bold text-link underline underline-offset-4 hover:no-underline">
                Learn about {gate.ecosystem_name} first
              </Link>
            </p>
          </section>
        );
      })}
      <Button variant="outline" className="h-auto max-w-full whitespace-normal text-center" onClick={checkAgain} disabled={isChecking}>
        <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />
        {isChecking ? 'Checking…' : "I've completed the requirements, check again"}
      </Button>
    </div>
  );
}

function WalkthroughAgreementList({
  ecosystemId,
  onConsentChanged,
}: {
  ecosystemId: string;
  onConsentChanged: () => void;
}) {
  const walkthrough = useWalkthroughAgreements(ecosystemId);
  const items = walkthrough.data?.items ?? [];

  if (items.length === 0) return null;

  return (
    <ol className="mt-6 space-y-4" aria-label="Membership agreements walkthrough">
      {items.map((item) => (
        <WalkthroughAgreementCard key={item.id} item={item} onConsentChanged={onConsentChanged} />
      ))}
    </ol>
  );
}

function WalkthroughAgreementCard({
  item,
  onConsentChanged,
}: {
  item: WalkthroughAgreementItem;
  onConsentChanged: () => void;
}) {
  const submit = useWalkthroughConsent();
  const [talking, setTalking] = useState(false);
  const [note, setNote] = useState(item.consent?.talk_note ?? '');

  const consented = item.consent?.consent_stance === 'yes' && !item.consent.withdrawn_at;
  const letsTalkOpen = item.consent?.consent_stance === 'lets_talk' && !item.consent.talk_resolved_at;

  const handleConsent = async () => {
    try {
      await submit.mutateAsync({ agreementId: item.id, consent_stance: 'yes' });
      setTalking(false);
      onConsentChanged();
    } catch {
      // Rendered inline via submit.error
    }
  };

  const handleLetsTalk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!note.trim()) return;
    try {
      await submit.mutateAsync({
        agreementId: item.id,
        consent_stance: 'lets_talk',
        talk_note: note.trim(),
      });
      setTalking(false);
      onConsentChanged();
    } catch {
      // Rendered inline via submit.error
    }
  };

  return (
    <li className="border-2 border-strong-border bg-background p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold">{item.title}</span>
            {item.version && <span className="text-xs text-muted-foreground">v{item.version}</span>}
            {consented && <Badge variant="success">Consented</Badge>}
            {letsTalkOpen && <Badge variant="warning">Let's Talk open</Badge>}
          </div>
          {item.plain_summary && (
            <p className="border-l-2 border-strong-border pl-3 text-sm text-muted-foreground" data-testid={`plain-summary-${item.id}`}>
              {item.plain_summary}
            </p>
          )}
        </div>
        <Link href={`/agreements/${item.id}`} className="text-xs font-semibold text-link underline underline-offset-4">
          Full text
        </Link>
      </div>

      {letsTalkOpen && item.consent?.talk_note && !talking && (
        <p className="text-xs text-muted-foreground">
          Your question: "{item.consent.talk_note}"
        </p>
      )}

      {!consented && (
        <div className="space-y-3 pt-1">
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              disabled={submit.isPending}
              onClick={() => void handleConsent()}
              data-testid={`button-consent-yes-${item.id}`}
            >
              <Check className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              I Consent
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={submit.isPending}
              onClick={() => setTalking((v) => !v)}
              data-testid={`button-consent-lets-talk-${item.id}`}
            >
              <MessageCircleQuestion className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Have a question / Let's Talk
            </Button>
          </div>

          {talking && (
            <form onSubmit={handleLetsTalk} className="space-y-2 border-t border-border pt-3">
              <Label htmlFor={`talk-note-${item.id}`} className="text-xs">
                What would you like to clarify with a steward?
              </Label>
              <Textarea
                id={`talk-note-${item.id}`}
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Share a brief question or concern…"
                required
              />
              <div className="flex gap-2">
                <Button type="submit" size="sm" disabled={submit.isPending || !note.trim()}>
                  {submit.isPending ? 'Sending…' : "Send Let's Talk note"}
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => setTalking(false)}>
                  Cancel
                </Button>
              </div>
            </form>
          )}

          {submit.error && (
            <p role="alert" className="text-xs text-destructive">
              {apiErrorMessage(submit.error)}
            </p>
          )}
        </div>
      )}
    </li>
  );
}

/** A pending membership with nothing left to consent to: joining again lets the server finish it (outcome `gate_cleared`). */
function CheckMembership({ gate }: { gate: PendingConsentGate }) {
  const join = useJoinEcosystem(gate.ecosystem_id, { ecosystemName: gate.ecosystem_name, silent: true });
  return (
    <div className="mt-6 space-y-3 border border-border p-4">
      <p className="text-sm">
        No agreements are waiting for your consent in {gate.ecosystem_name}. Check your membership to finish joining.
      </p>
      <Button size="sm" onClick={() => join.mutate()} disabled={join.isPending}>
        {join.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
        {join.isPending ? 'Checking…' : 'Check my membership'}
      </Button>
      {join.isError && (
        <p className="text-sm text-destructive" role="alert">
          {apiErrorMessage(join.error)} If this keeps happening, ask a steward of {gate.ecosystem_name} for help.
        </p>
      )}
    </div>
  );
}
