import { keys } from '@/lib/query-keys';
import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useLocation } from 'wouter';
import { apiFetch } from '@/lib/api-client';
import { apiErrorMessage } from '@/lib/api-error-message';
import { joinGateMessage, quizForJoin, type JoinGates, type JoinTarget } from '@/lib/join-gates';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { holdsMembershipIn } from '@/lib/ecosystem-join';
import { useEcosystemJoinEvents } from '@/hooks/use-calendar';
import { buildGoogleCalendarUrl } from '@/lib/calendar';

const QUIZ_STATUS_BADGE: Record<
  JoinGates['required_quizzes'][number]['status'],
  { label: string; variant: 'success' | 'warning' | 'destructive' | 'secondary' }
> = {
  passed: { label: 'Passed', variant: 'success' },
  completed: { label: 'Completed', variant: 'success' },
  required: { label: 'Action required', variant: 'warning' },
  unavailable: { label: 'Needs steward repair', variant: 'destructive' },
  bypassed: { label: 'Waived', variant: 'secondary' },
};

export function JoinRequirements({
  type,
  id,
  gates: initial,
  returnTo,
  ecosystemId,
  prepare,
  onStatusChange,
}: {
  type: JoinTarget;
  id: string;
  gates?: JoinGates;
  returnTo?: string;
  ecosystemId?: string;
  prepare?: () => Promise<unknown>;
  onStatusChange?: (gates: JoinGates) => void;
}) {
  const [location, navigate] = useLocation();
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);
  const { user, ecosystems, refreshSession } = useAuth();
  const [prepared, setPrepared] = useState('');
  const enrollmentScope = `${user?.id}:${type}:${id}`;
  const canReadAgreements = type !== 'ecosystem' || holdsMembershipIn(id, ecosystems) || prepared === enrollmentScope;
  const targetEcosystemId = ecosystemId ?? (type === 'ecosystem' ? id : undefined);
  const joinEventsQuery = useEcosystemJoinEvents(type === 'ecosystem' ? id : '');
  const joinEvents = joinEventsQuery.data?.events ?? [];
  const query = useQuery({
    queryKey: keys.joinGates.target(type, id),
    queryFn: async () => (await apiFetch<{ join_gates: JoinGates }>(`/api/v1/${type}s/${encodeURIComponent(id)}/join-gates`)).join_gates,
    enabled: !!id,
    initialData: initial,
    staleTime: 0,
  });

  const onStatusChangeRef = useRef(onStatusChange);
  onStatusChangeRef.current = onStatusChange;

  useEffect(() => {
    if (query.data) {
      onStatusChangeRef.current?.(query.data);
    }
  }, [query.data]);

  const syncedReturnRef = useRef(false);
  useEffect(() => {
    if (syncedReturnRef.current) return;
    if (new URLSearchParams(window.location.search).get('joinedQuiz') === '1') {
      syncedReturnRef.current = true;
      // ConsentGatePage already calls refreshSession + invalidates joinGates.all on mount.
      if (!(type === 'ecosystem' && returnTo === '/welcome/consent')) {
        void query.refetch();
        void refreshSession();
      }
    }
  }, [type, returnTo]);

  async function start(quizId: string) {
    setFailure('');
    setBusy(true);
    const quizPath = quizForJoin(quizId, returnTo || location, targetEcosystemId);
    try {
      const result = await prepare?.();
      if ((result as { status?: string } | undefined)?.status === 'quiz_unavailable') {
        setFailure('The required entry quiz is no longer available. Ask a steward to publish or repair it.');
        void query.refetch();
        return;
      }
      navigate(quizPath);
    } catch (error) {
      const code = (error as { code?: string; body?: { code?: string } }).code || (error as { body?: { code?: string } }).body?.code;
      if (code === 'JOIN_QUIZ_REQUIRED') navigate(quizPath);
      else setFailure(apiErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function startJoining() {
    if (!prepare) return;
    setFailure('');
    setBusy(true);
    try {
      await prepare();
      setPrepared(enrollmentScope);
      await query.refetch();
    } catch (error) {
      setFailure(apiErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  const gates = query.data;
  return (
    <section className="min-w-0 space-y-3 border border-border p-4" aria-label="Joining requirements">
      <h3 className="font-bold">Before you join</h3>
      {query.isLoading ? (
        <p role="status">Checking entry requirements…</p>
      ) : query.error ? (
        <div role="alert" className="space-y-2">
          <p>{apiErrorMessage(query.error)}</p>
          <Button variant="outline" size="sm" onClick={() => query.refetch()}>Retry requirements</Button>
        </div>
      ) : gates ? (
        <>
          <p className="text-sm text-muted-foreground">{joinGateMessage(gates)}</p>
          {gates.quiz_bypass?.applied && (
            <p className="text-sm font-bold">
              Entry quizzes waived for node administrator. The server records this exemption; no passing result is created.
            </p>
          )}
          {gates.required_quizzes.map((quiz) => {
            const badge = QUIZ_STATUS_BADGE[quiz.status] ?? { label: 'Action required', variant: 'warning' as const };
            return (
              <div
                key={`${quiz.scope_type}-${quiz.scope_id}-${quiz.id}`}
                className="border-t border-border pt-3 flex min-w-0 flex-wrap items-center justify-between gap-3"
              >
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className="font-medium break-words">{quiz.title}</span>
                  <Badge variant={badge.variant}>{badge.label}</Badge>
                </div>
                {quiz.status === 'required' && (
                  <Button size="sm" className="h-auto max-w-full whitespace-normal text-center" disabled={busy} onClick={() => start(quiz.id)}>
                    {busy ? 'Preparing…' : quiz.completion_mode === 'completion' ? 'Start entry questionnaire' : 'Start entry quiz'}
                  </Button>
                )}
              </div>
            );
          })}
          {gates.required_agreements.length > 0 && !canReadAgreements && (
            <div className="space-y-3 border-t border-border pt-3 text-sm">
              <p>
                Start joining to read the required agreements and choose whether to consent. This creates a pending membership request; you cannot participate until all entry requirements are met. You can read and consent before answering the entry quiz or questionnaire.
              </p>
              {prepare ? (
                <Button size="sm" className="h-auto max-w-full whitespace-normal text-center" disabled={busy} onClick={startJoining}>
                  {busy ? 'Preparing membership request…' : 'Start joining to read agreements'}
                </Button>
              ) : (
                <Link className="inline-flex min-h-11 items-center underline font-bold" href={`/ethos/${id}`}>Open ecosystem to start joining</Link>
              )}
            </div>
          )}
          {gates.required_agreements.map((agreement) => (
            <div
              key={agreement.id}
              className="border-t border-border pt-3 flex min-w-0 flex-wrap items-center justify-between gap-3"
            >
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span className="font-medium break-words">
                  {agreement.title}
                  {agreement.version ? <span className="ml-1.5 text-xs text-muted-foreground">v{agreement.version}</span> : null}
                </span>
                <Badge variant="warning">Action required</Badge>
              </div>
              {canReadAgreements && (
                <Button asChild size="sm">
                  <Link href={`/agreements/${agreement.id}`}>Read and consent</Link>
                </Button>
              )}
            </div>
          ))}
          {joinEvents.length > 0 && (
            <div className="space-y-2 border-t border-border pt-3" data-testid="ecosystem-join-events">
              <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-muted-foreground">
                Upcoming welcome &amp; onboarding sessions
              </p>
              {joinEvents.map((ev) => (
                <div key={ev.id} className="flex flex-wrap items-center justify-between gap-2 border border-border p-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium">{ev.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(ev.start_at).toLocaleString()}
                      {ev.location ? ` · ${ev.location}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button asChild size="sm">
                      <Link href={`/meetings/${ev.id}`}>Join Live Session</Link>
                    </Button>
                    <Button asChild size="sm" variant="outline">
                      <a href={`/api/v1/meet/events/${encodeURIComponent(ev.id)}/invite.ics`} download>
                        .ics
                      </a>
                    </Button>
                    <Button asChild size="sm" variant="outline">
                      <a
                        href={buildGoogleCalendarUrl(ev, typeof window !== 'undefined' ? window.location.origin : '')}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Google Cal
                      </a>
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
          <Button
            size="sm"
            variant="outline"
            disabled={query.isFetching}
            onClick={() => {
              void Promise.allSettled([query.refetch(), refreshSession()]);
            }}
          >
            Check requirements again
          </Button>
        </>
      ) : null}
      {failure && <p role="alert" className="text-sm text-destructive">{failure}</p>}
    </section>
  );
}
