import { useEffect, useState } from 'react';
import {
  Check,
  Download,
  FileCode2,
  Lock,
  Package,
  Plus,
  Send,
  Star,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { QueryState } from '@/components/QueryState';
import { useAuth } from '@/contexts/AuthContext';
import { useEcosystem } from '@/contexts/EcosystemContext';
import { apiErrorMessage } from '@/lib/api-error-message';
import { isStewardIn } from '@/lib/ecosystem-join';
import {
  CHARTER_SECTIONS,
  useCanonPacks,
  useCharter,
  useCharterPetitions,
  useCharters,
  useCreateCharter,
  useCreateCharterPetition,
  useImportCanonPack,
  useLockCharter,
  useMarkCharterSolution,
  usePromoteCharter,
  useReviewCharterPetition,
  useUpdateCharter,
  type CanonPackImportResult,
  type CircleCharter,
} from '@/hooks/use-charters';

function sectionText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'text' in value && typeof (value as { text?: unknown }).text === 'string') {
    return (value as { text: string }).text;
  }
  if (value == null) return '';
  return JSON.stringify(value, null, 2);
}

export default function ChartersPage() {
  const { ecosystems } = useAuth();
  const { selected } = useEcosystem();
  const activeEcoId = selected?.id ?? ecosystems.find((e) => e.membership_status === 'active')?.id ?? '';
  const isSteward = activeEcoId ? isStewardIn(activeEcoId, ecosystems) : false;

  const chartersQuery = useCharters();
  const canonPacksQuery = useCanonPacks(isSteward);
  const createCharter = useCreateCharter();
  const importCanonPack = useImportCanonPack();

  const [selectedId, setSelectedId] = useState<string>('');
  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newPurpose, setNewPurpose] = useState('');
  const [importResult, setImportResult] = useState<CanonPackImportResult | null>(null);

  const charters = chartersQuery.data?.charters ?? [];
  const activeCharterId = selectedId || charters[0]?.id || '';
  const omniPack =
    canonPacksQuery.data?.canon_packs.find((p) => p.slug.includes('omnione')) ??
    canonPacksQuery.data?.canon_packs[0];

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    try {
      const res = await createCharter.mutateAsync({
        title: newTitle.trim(),
        ecosystem_id: activeEcoId || undefined,
        sections: newPurpose.trim() ? { purpose: newPurpose.trim() } : {},
      });
      setSelectedId(res.charter.id);
      setNewTitle('');
      setNewPurpose('');
      setCreating(false);
    } catch {
      // Surfaced via createCharter.error
    }
  };

  const handleImportCanonPack = async () => {
    const slug = omniPack?.slug ?? 'omnione-canon';
    try {
      const res = await importCanonPack.mutateAsync({
        slug,
        ecosystem_id: activeEcoId || undefined,
        lock_agreements: true,
      });
      setImportResult(res);
    } catch {
      // Surfaced via importCanonPack.error
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-strong-border pb-5">
        <h1 className="text-3xl font-black tracking-[-0.035em]">Circle Charters &amp; Pool</h1>
        <div className="flex flex-wrap items-center gap-2">
          {isSteward && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={importCanonPack.isPending}
              onClick={() => void handleImportCanonPack()}
              data-testid="button-import-canon-pack"
            >
              <Package className="mr-1.5 h-4 w-4" aria-hidden="true" />
              {importCanonPack.isPending
                ? 'Importing…'
                : 'Import Canon Pack (OmniOne 72 Agreements + 14 ETHOS)'}
            </Button>
          )}
          <Button type="button" onClick={() => setCreating((v) => !v)} data-testid="button-new-charter">
            <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
            {creating ? 'Close' : 'New charter'}
          </Button>
        </div>
      </header>

      {importCanonPack.error && (
        <p role="alert" className="border-2 border-destructive bg-destructive/10 p-3 text-sm text-destructive">
          {apiErrorMessage(importCanonPack.error)}
        </p>
      )}

      {importResult && (
        <div role="status" className="border-2 border-strong-border bg-muted/40 p-4 text-sm" data-testid="canon-import-result">
          <strong>Canon Pack imported:</strong> {importResult.agreements_created} agreements created,{' '}
          {importResult.domains_created} domains created, {importResult.charters_created} charters created.
        </div>
      )}

      {creating && (
        <Card className="border-2 border-strong-border">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">New pool charter</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="charter-new-title">Title *</Label>
                <Input
                  id="charter-new-title"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Watershed Stewardship Circle"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="charter-new-purpose">Purpose</Label>
                <Textarea
                  id="charter-new-purpose"
                  rows={2}
                  value={newPurpose}
                  onChange={(e) => setNewPurpose(e.target.value)}
                  placeholder="Core mandate of this circle…"
                />
              </div>
              {createCharter.error && (
                <p role="alert" className="text-xs text-destructive">{apiErrorMessage(createCharter.error)}</p>
              )}
              <div className="flex gap-2">
                <Button type="submit" size="sm" disabled={createCharter.isPending || !newTitle.trim()}>
                  {createCharter.isPending ? 'Creating…' : 'Create charter'}
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={() => setCreating(false)}>
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <QueryState
        query={chartersQuery}
        errorTitle="Could not load charters"
        isEmpty={(data) => data.charters.length === 0}
        empty={
          <div className="border-2 border-dashed border-border p-8 text-center space-y-2">
            <p className="font-semibold">No circle charters in this ecosystem yet.</p>
            <Button type="button" size="sm" variant="outline" onClick={() => setCreating(true)}>
              Create first charter
            </Button>
          </div>
        }
      >
        {(data) => (
          <div className="grid gap-6 lg:grid-cols-12">
            <aside className="space-y-2 lg:col-span-4" aria-label="Charter pool">
              <ul className="space-y-2">
                {data.charters.map((c) => {
                  const isSelected = c.id === activeCharterId;
                  return (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(c.id)}
                        aria-current={isSelected ? 'true' : undefined}
                        className={`w-full border-2 p-3.5 text-left transition-colors ${
                          isSelected
                            ? 'border-foreground bg-muted/60'
                            : 'border-border bg-card hover:border-strong-border'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="font-bold text-sm">{c.title}</span>
                          <div className="flex flex-wrap items-center gap-1">
                            {c.locked_at && (
                              <Badge variant="success" className="gap-1">
                                <Lock className="h-3 w-3" aria-hidden="true" />
                                Official
                              </Badge>
                            )}
                            {c.is_primary && !c.locked_at && <Badge variant="default">Primary</Badge>}
                            {typeof c.match_pct === 'number' && (
                              <Badge variant="outline" data-testid={`match-pct-${c.id}`}>
                                {Math.round(c.match_pct)}% match
                              </Badge>
                            )}
                          </div>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          v{c.version} · {Math.round((c.completeness ?? 0) * 100)}% complete
                        </p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </aside>

            <section className="lg:col-span-8">
              {activeCharterId && (
                <CharterWorkspace
                  charterId={activeCharterId}
                  fallback={data.charters.find((c) => c.id === activeCharterId)}
                  isSteward={isSteward}
                />
              )}
            </section>
          </div>
        )}
      </QueryState>
    </div>
  );
}

function CharterWorkspace({
  charterId,
  fallback,
  isSteward,
}: {
  charterId: string;
  fallback?: CircleCharter;
  isSteward: boolean;
}) {
  const detailQuery = useCharter(charterId);
  const petitionsQuery = useCharterPetitions(charterId);
  const updateCharter = useUpdateCharter(charterId);
  const lockCharter = useLockCharter(charterId);
  const promoteCharter = usePromoteCharter(charterId);
  const markSolution = useMarkCharterSolution(charterId);
  const createPetition = useCreateCharterPetition(charterId);
  const reviewPetition = useReviewCharterPetition(charterId);

  const charter = detailQuery.data?.charter ?? fallback;
  const isLocked = Boolean(charter?.locked_at);

  const [sectionDrafts, setSectionDrafts] = useState<Record<string, string>>({});
  const [nextStepsSummary, setNextStepsSummary] = useState('');
  const [solutionKeyInput, setSolutionKeyInput] = useState('');
  const [petitionMsg, setPetitionMsg] = useState('');

  useEffect(() => {
    if (!charter) return;
    const initial: Record<string, string> = {};
    for (const sec of CHARTER_SECTIONS) {
      initial[sec.key] = sectionText(charter.sections?.[sec.key]);
    }
    setSectionDrafts(initial);
  }, [charter?.id, charter?.version, charter?.updated_at]);

  if (!charter) return null;

  const handleSaveSections = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLocked) {
      await updateCharter.mutateAsync({
        sections: { next_steps: sectionDrafts.next_steps ?? '' },
        next_steps_summary: nextStepsSummary.trim() || undefined,
      });
      setNextStepsSummary('');
      return;
    }
    await updateCharter.mutateAsync({ sections: sectionDrafts });
  };

  return (
    <div className="space-y-6">
      <Card className="border-2 border-strong-border">
        <CardHeader className="flex flex-wrap flex-row items-start justify-between gap-3 border-b border-border pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="text-xl font-black">{charter.title}</CardTitle>
              {isLocked && (
                <Badge variant="success" className="gap-1" data-testid="badge-official-locked">
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  Official · Locked
                </Badge>
              )}
              {typeof charter.match_pct === 'number' && (
                <Badge variant="outline">{Math.round(charter.match_pct)}% match</Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Version {charter.version} · {charter.status}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isSteward && !charter.is_primary && !isLocked && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={promoteCharter.isPending}
                onClick={() => promoteCharter.mutate()}
              >
                <Star className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                Promote
              </Button>
            )}
            {isSteward && !isLocked && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={lockCharter.isPending}
                onClick={() => lockCharter.mutate()}
                data-testid="button-lock-charter"
              >
                <Lock className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                Lock official
              </Button>
            )}
            <Button asChild size="sm" variant="outline">
              <a href={`/api/v1/charters/${encodeURIComponent(charter.id)}/export?format=html`}>
                <Download className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                HTML
              </a>
            </Button>
            <Button asChild size="sm" variant="outline">
              <a href={`/api/v1/charters/${encodeURIComponent(charter.id)}/export?format=json`}>
                <FileCode2 className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                JSON
              </a>
            </Button>
          </div>
        </CardHeader>

        <CardContent className="pt-5">
          <form onSubmit={handleSaveSections} className="space-y-4">
            {CHARTER_SECTIONS.map((sec) => {
              const readOnly = isLocked && sec.key !== 'next_steps';
              return (
                <div key={sec.key} className="space-y-1">
                  <Label htmlFor={`charter-sec-${sec.key}`} className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    {sec.label} {isLocked && sec.key === 'next_steps' && '(editable while locked)'}
                  </Label>
                  <Textarea
                    id={`charter-sec-${sec.key}`}
                    rows={sec.key === 'next_steps' ? 3 : 2}
                    value={sectionDrafts[sec.key] ?? ''}
                    readOnly={readOnly}
                    className={readOnly ? 'bg-muted/50 text-muted-foreground' : undefined}
                    onChange={(e) =>
                      setSectionDrafts((prev) => ({ ...prev, [sec.key]: e.target.value }))
                    }
                  />
                </div>
              );
            })}

            {isLocked && (
              <div className="space-y-1">
                <Label htmlFor="charter-next-steps-summary" className="text-xs">
                  Change note (optional)
                </Label>
                <Input
                  id="charter-next-steps-summary"
                  value={nextStepsSummary}
                  onChange={(e) => setNextStepsSummary(e.target.value)}
                  placeholder="Brief summary of Next Steps update"
                />
              </div>
            )}

            <Button type="submit" size="sm" disabled={updateCharter.isPending} data-testid="button-save-charter">
              {updateCharter.isPending
                ? 'Saving…'
                : isLocked
                  ? 'Save Next Steps'
                  : 'Save charter'}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Solution marks (allowed even when locked) */}
      <Card className="border-2 border-strong-border">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Solution marks ({charter.solution_marks?.length ?? 0})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {(charter.solution_marks?.length ?? 0) > 0 && (
            <div className="flex flex-wrap gap-2">
              {charter.solution_marks?.map((m) => (
                <Badge key={m.id} variant="secondary" className="gap-1.5">
                  {m.solution_key}
                  <button
                    type="button"
                    aria-label={`Toggle ${m.solution_key}`}
                    onClick={() => markSolution.mutate(m.solution_key)}
                    className="hover:text-destructive"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                </Badge>
              ))}
            </div>
          )}
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!solutionKeyInput.trim()) return;
              markSolution.mutate(solutionKeyInput.trim());
              setSolutionKeyInput('');
            }}
          >
            <Input
              value={solutionKeyInput}
              onChange={(e) => setSolutionKeyInput(e.target.value)}
              placeholder="Solution key (e.g. rainwater-harvesting)"
              aria-label="Solution key"
            />
            <Button type="submit" size="sm" variant="outline" disabled={markSolution.isPending || !solutionKeyInput.trim()}>
              Mark
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Pool petitions */}
      <Card className="border-2 border-strong-border">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Pool petitions ({petitionsQuery.data?.petitions.length ?? 0})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            className="flex flex-wrap gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!petitionMsg.trim()) return;
              try {
                await createPetition.mutateAsync({ message: petitionMsg.trim() });
                setPetitionMsg('');
              } catch {
                // Surfaced via toast
              }
            }}
          >
            <Input
              value={petitionMsg}
              onChange={(e) => setPetitionMsg(e.target.value)}
              placeholder="Request to join or merge into this charter…"
              className="min-w-[220px] flex-1"
              aria-label="Petition message"
            />
            <Button type="submit" size="sm" variant="outline" disabled={createPetition.isPending || !petitionMsg.trim()}>
              <Send className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Petition
            </Button>
          </form>

          {(petitionsQuery.data?.petitions.length ?? 0) === 0 ? (
            <p className="text-sm text-muted-foreground">No petitions yet.</p>
          ) : (
            <ul className="space-y-2">
              {petitionsQuery.data?.petitions.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 border border-border p-3 text-sm">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <Badge variant={p.status === 'accepted' ? 'success' : p.status === 'declined' ? 'secondary' : 'warning'}>
                        {p.status}
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        {new Date(p.created_at).toLocaleDateString()}
                      </span>
                    </div>
                    {p.message && <p className="text-sm">{p.message}</p>}
                  </div>
                  {isSteward && p.status === 'pending' && (
                    <div className="flex gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        disabled={reviewPetition.isPending}
                        onClick={() => reviewPetition.mutate({ petitionId: p.id, decision: 'accept' })}
                      >
                        <Check className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                        Accept
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={reviewPetition.isPending}
                        onClick={() => reviewPetition.mutate({ petitionId: p.id, decision: 'decline' })}
                      >
                        Decline
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
