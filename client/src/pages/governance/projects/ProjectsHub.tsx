import { useEffect, useState } from 'react';
import { Link, useSearch } from 'wouter';
import { Clock, FolderKanban, Plus, ShieldAlert } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/contexts/AuthContext';
import { useEcosystem } from '@/contexts/EcosystemContext';
import { isStewardIn } from '@/lib/ecosystem-join';
import { useCreateProject, useEcosystemBoard, useProjects } from '@/hooks/use-projects';
import { WorkItemDrawer } from '@/components/governance/projects/WorkItemDrawer';

type HubTab = 'projects' | 'ecosystem_board' | 'my_desk';

const CANONICAL_LANES = [
  { key: 'proposed', label: 'Proposed' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'blocked', label: 'Blocked' },
  { key: 'done', label: 'Done' },
] as const;

export default function ProjectsHub() {
  const { ecosystems } = useAuth();
  const { selected } = useEcosystem();
  const searchStr = useSearch();
  const activeEcoId = selected?.id ?? ecosystems.find((e) => e.membership_status === 'active')?.id ?? '';
  const isSteward = activeEcoId ? isStewardIn(activeEcoId, ecosystems) : false;

  const [tab, setTab] = useState<HubTab>('projects');
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  // Create project form
  const [name, setName] = useState('');
  const [projectKey, setProjectKey] = useState('');
  const [description, setDescription] = useState('');

  const projectsQuery = useProjects(activeEcoId || undefined);
  const myDeskQuery = useEcosystemBoard('my_desk', activeEcoId || undefined);
  const ecoBoardQuery = useEcosystemBoard('ecosystem', activeEcoId || undefined);
  const createProject = useCreateProject();

  // Deep-link support for /projects?item=<uuid> (from notifications)
  useEffect(() => {
    const params = new URLSearchParams(searchStr);
    const itemParam = params.get('item');
    if (itemParam) setSelectedItemId(itemParam);
  }, [searchStr]);

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !activeEcoId) return;
    await createProject.mutateAsync({
      ecosystem_id: activeEcoId,
      name: name.trim(),
      project_key: (projectKey.trim() || name.trim().slice(0, 4)).toUpperCase(),
      description: description.trim() || undefined,
    });
    setName('');
    setProjectKey('');
    setDescription('');
    setCreateOpen(false);
  };

  const projects = projectsQuery.data?.items ?? [];

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-strong-border pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Ecosystem Projects &amp; Kanban</h1>
          <p className="text-sm text-muted-foreground">
            Shared boards, per-project work-item graphs, effort rollups, and governance links.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isSteward && (
            <Dialog open={createOpen} onOpenChange={setCreateOpen}>
              <DialogTrigger asChild>
                <Button size="sm" data-testid="new-project-btn">
                  <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
                  New Project
                </Button>
              </DialogTrigger>
              <DialogContent className="border-2 border-strong-border bg-background sm:max-w-md">
                <DialogHeader>
                  <DialogTitle>Create Ecosystem Project</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleCreateProject} className="space-y-3">
                  <div className="space-y-1">
                    <Label htmlFor="proj-name">Project Name</Label>
                    <Input
                      id="proj-name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g., Treasury & Commons Rollout"
                      data-testid="create-project-name"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="proj-key">Key (2–16 chars)</Label>
                    <Input
                      id="proj-key"
                      className="font-mono uppercase"
                      value={projectKey}
                      onChange={(e) => setProjectKey(e.target.value.toUpperCase())}
                      placeholder="e.g., GOV"
                      data-testid="create-project-key"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="proj-desc">Description</Label>
                    <Textarea
                      id="proj-desc"
                      rows={3}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Shared goals, scope, and deliverables…"
                    />
                  </div>
                  <Button type="submit" className="w-full" disabled={!name.trim() || createProject.isPending} data-testid="create-project-submit">
                    {createProject.isPending ? 'Creating…' : 'Create Project'}
                  </Button>
                </form>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>

      {/* 3 Clean Ruled Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'projects', label: `Projects (${projects.length})` },
            { id: 'ecosystem_board', label: 'Ecosystem Kanban' },
            { id: 'my_desk', label: 'My Desk' },
          ] as const
        ).map((t) => (
          <Button
            key={t.id}
            type="button"
            size="sm"
            variant={tab === t.id ? 'default' : 'outline'}
            onClick={() => setTab(t.id)}
            data-testid={`hub-tab-${t.id}`}
          >
            {t.label}
          </Button>
        ))}
      </div>

      {/* Tab 1: Projects Directory */}
      {tab === 'projects' && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3" data-testid="projects-grid">
          {projects.length === 0 ? (
            <Card className="border-2 border-border md:col-span-2 lg:col-span-3">
              <CardContent className="py-12 text-center text-sm text-muted-foreground">
                No projects yet in this ecosystem. {isSteward ? 'Click "New Project" to create the first Kanban board.' : 'Ask an ecosystem or domain steward to start a project.'}
              </CardContent>
            </Card>
          ) : (
            projects.map((p) => (
              <Link key={p.id} href={`/projects/${p.id}`}>
                <Card
                  className="h-full cursor-pointer border-2 border-strong-border bg-card transition-colors hover:border-foreground"
                  data-testid="project-card"
                >
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="outline" className="font-mono text-xs">
                        {p.project_key}
                      </Badge>
                      <Badge variant="secondary" className="text-[10px] uppercase">
                        {p.status}
                      </Badge>
                    </div>
                    <CardTitle className="mt-1 flex items-center gap-2 text-base">
                      <FolderKanban className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{p.name}</span>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3 text-xs text-muted-foreground">
                    {p.description && <p className="line-clamp-2">{p.description}</p>}
                    {p.rollup && (
                      <div className="space-y-1.5 border-t border-border pt-2 font-mono text-[11px]">
                        <div className="flex justify-between">
                          <span>{p.rollup.done_items}/{p.rollup.total_items} done</span>
                          <span>{p.rollup.progress_pct}%</span>
                        </div>
                        <div className="flex justify-between">
                          <span>{p.rollup.logged_hours}h / {p.rollup.estimated_hours}h</span>
                          <span>{p.rollup.story_points} pts</span>
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </Link>
            ))
          )}
        </div>
      )}

      {/* Tab 2: Cross-Project Ecosystem Kanban */}
      {tab === 'ecosystem_board' && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4" data-testid="ecosystem-kanban">
          {CANONICAL_LANES.map((lane) => {
            const laneItems = (ecoBoardQuery.data?.items ?? []).filter((i) => i.status_category === lane.key);
            return (
              <div key={lane.key} className="flex flex-col border-2 border-border bg-muted/20">
                <div className="flex items-center justify-between border-b border-border bg-card px-3 py-2">
                  <span className="text-xs font-bold uppercase tracking-wider">{lane.label}</span>
                  <Badge variant="outline" className="font-mono text-[11px]">
                    {laneItems.length}
                  </Badge>
                </div>
                <div className="space-y-2 p-2">
                  {laneItems.map((it) => (
                    <button
                      key={it.id}
                      type="button"
                      onClick={() => setSelectedItemId(it.id)}
                      className="w-full border border-border bg-background p-2.5 text-left hover:border-foreground"
                    >
                      <div className="mb-1 flex items-center justify-between gap-1">
                        <span className="font-mono text-[11px] font-semibold">{it.business_id}</span>
                        {it.is_blocked && <ShieldAlert className="h-3.5 w-3.5 text-destructive" />}
                      </div>
                      <p className="text-xs font-medium">{it.title}</p>
                      <div className="mt-2 flex items-center justify-between font-mono text-[10px] text-muted-foreground">
                        <span>{it.logged_hours}/{it.estimated_hours ?? 0}h</span>
                        <span>{it.assignee_name ?? 'Unassigned'}</span>
                      </div>
                    </button>
                  ))}
                  {laneItems.length === 0 && (
                    <p className="py-6 text-center text-xs text-muted-foreground">Empty</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Tab 3: My Desk */}
      {tab === 'my_desk' && (
        <div className="space-y-2" data-testid="my-desk-list">
          {(myDeskQuery.data?.items ?? []).length === 0 ? (
            <Card className="border-2 border-border">
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                No work items assigned to you yet.
              </CardContent>
            </Card>
          ) : (
            (myDeskQuery.data?.items ?? []).map((it) => (
              <button
                key={it.id}
                type="button"
                onClick={() => setSelectedItemId(it.id)}
                className="flex w-full flex-wrap items-center justify-between gap-3 border-2 border-border bg-card px-4 py-3 text-left hover:border-foreground"
              >
                <div className="flex items-center gap-2.5">
                  <Badge variant="outline" className="font-mono text-xs">
                    {it.business_id}
                  </Badge>
                  <span className="text-sm font-semibold">{it.title}</span>
                  {it.is_blocked && <Badge variant="destructive">Blocked</Badge>}
                </div>
                <div className="flex items-center gap-3 font-mono text-xs text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    {it.logged_hours}/{it.estimated_hours ?? 0}h
                  </span>
                  <Badge variant="secondary">{it.status_key}</Badge>
                </div>
              </button>
            ))
          )}
        </div>
      )}

      <WorkItemDrawer
        itemId={selectedItemId}
        onClose={() => setSelectedItemId(null)}
        onSelectItem={(nextId) => setSelectedItemId(nextId)}
      />
    </div>
  );
}
