import { useEffect, useState } from 'react';
import { Link, useRoute, useSearch } from 'wouter';
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  closestCorners,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  ArrowLeft,
  Clock,
  GitBranch,
  Link2,
  Plus,
  Settings,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import {
  useAiDecompose,
  useCreateWorkItem,
  useMoveWorkItem,
  useProjectWorkspace,
  useUpdateProject,
  type CustomFieldDef,
  type StatusColumnDef,
  type WorkItemCard,
} from '@/hooks/use-projects';
import { WorkItemDrawer } from '@/components/governance/projects/WorkItemDrawer';

type WorkspaceView = 'kanban' | 'hierarchy';

function DraggableKanbanCard({
  item,
  onOpen,
}: {
  item: WorkItemCard;
  onOpen: (id: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: item.id,
    data: { status_key: item.status_key },
  });
  const style = transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined;

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      onClick={() => onOpen(item.id)}
      data-testid="kanban-card"
      className={`cursor-pointer border border-border bg-background p-3 transition-colors hover:border-foreground ${
        isDragging ? 'opacity-60 border-2 border-foreground' : ''
      }`}
    >
      <div className="mb-1.5 flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-[11px] font-bold">{item.business_id}</span>
          <Badge variant="outline" className="h-4 px-1 text-[9px] uppercase">
            {item.item_type}
          </Badge>
        </div>
        {item.is_blocked && (
          <Badge variant="destructive" className="h-4 gap-0.5 px-1 text-[9px]">
            <ShieldAlert className="h-2.5 w-2.5" />
            Blocked
          </Badge>
        )}
      </div>
      <p className="text-xs font-semibold leading-snug text-foreground">{item.title}</p>
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5 font-mono text-[10px] text-muted-foreground">
        <span className="flex items-center gap-1">
          <Clock className="h-3 w-3" />
          {item.logged_hours}/{item.estimated_hours ?? 0}h
          {item.story_points ? ` · ${item.story_points}pt` : ''}
        </span>
        <div className="flex items-center gap-1.5">
          {item.governance_link_count > 0 && (
            <span className="inline-flex items-center gap-0.5">
              <Link2 className="h-3 w-3" />
              {item.governance_link_count}
            </span>
          )}
          <span className="truncate max-w-[90px]">{item.assignee_name ?? 'Unassigned'}</span>
        </div>
      </div>
    </div>
  );
}

function DroppableKanbanColumn({
  col,
  items,
  onOpenItem,
  onQuickAdd,
}: {
  col: StatusColumnDef;
  items: WorkItemCard[];
  onOpenItem: (id: string) => void;
  onQuickAdd: (statusKey: string, title: string) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: col.key });
  const [adding, setAdding] = useState(false);
  const [quickTitle, setQuickTitle] = useState('');
  const overWip = col.wip_limit != null && items.length > col.wip_limit;

  const submitQuick = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    onQuickAdd(col.key, quickTitle.trim());
    setQuickTitle('');
    setAdding(false);
  };

  return (
    <div
      ref={setNodeRef}
      data-testid={`kanban-col-${col.key}`}
      className={`flex min-w-[260px] flex-1 flex-col border-2 bg-muted/20 ${
        isOver ? 'border-foreground' : overWip ? 'border-destructive' : 'border-border'
      }`}
    >
      <div className="flex items-center justify-between gap-2 border-b border-border bg-card px-3 py-2">
        <div className="min-w-0">
          <p className="truncate text-xs font-bold uppercase tracking-wider">{col.label}</p>
        </div>
        <div className="flex items-center gap-1">
          <Badge
            variant={overWip ? 'destructive' : 'outline'}
            className="font-mono text-[11px]"
          >
            {items.length}
            {col.wip_limit ? `/${col.wip_limit}` : ''}
          </Badge>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-6 w-6"
            onClick={() => setAdding((v) => !v)}
            aria-label={`Add item to ${col.label}`}
            data-testid={`quick-add-${col.key}`}
          >
            <Plus className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2 p-2">
        {adding && (
          <form onSubmit={submitQuick} className="space-y-1.5 border border-border bg-background p-2">
            <Input
              autoFocus
              className="h-8 text-xs"
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder="New task title…"
              data-testid={`quick-add-input-${col.key}`}
            />
            <div className="flex justify-end gap-1">
              <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setAdding(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" className="h-7 px-2 text-xs" data-testid={`quick-add-submit-${col.key}`}>
                Add
              </Button>
            </div>
          </form>
        )}

        {items.map((it) => (
          <DraggableKanbanCard key={it.id} item={it} onOpen={onOpenItem} />
        ))}
      </div>
    </div>
  );
}

export default function ProjectWorkspace() {
  const [, params] = useRoute('/projects/:id');
  const projectId = params?.id ?? '';
  const searchStr = useSearch();

  const workspace = useProjectWorkspace(projectId || null);
  const createItem = useCreateWorkItem(projectId);
  const moveItem = useMoveWorkItem();
  const updateProject = useUpdateProject(projectId);
  const aiDecompose = useAiDecompose(projectId);

  const [view, setView] = useState<WorkspaceView>('kanban');
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);

  // Dynamic columns & custom fields state for steward settings modal
  const [draftCols, setDraftCols] = useState<StatusColumnDef[]>([]);
  const [draftFields, setDraftFields] = useState<CustomFieldDef[]>([]);
  const [newColLabel, setNewColLabel] = useState('');
  const [newColCategory, setNewColCategory] = useState<StatusColumnDef['category']>('in_progress');
  const [newColWip, setNewColWip] = useState('');
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldType, setNewFieldType] = useState<CustomFieldDef['field_type']>('text');

  // AI Architect state
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiPlan, setAiPlan] = useState<{ items: Array<Record<string, unknown>>; blocks: Array<Record<string, unknown>> } | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  );

  useEffect(() => {
    const sp = new URLSearchParams(searchStr);
    const itemParam = sp.get('item');
    if (itemParam) setSelectedItemId(itemParam);
  }, [searchStr]);

  const project = workspace.data?.project;
  const items = workspace.data?.items ?? [];

  useEffect(() => {
    if (!project) return;
    setDraftCols(project.status_columns);
    setDraftFields(project.custom_field_defs);
  }, [project]);

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over) return;
    const itemId = String(active.id);
    const targetCol = String(over.id);
    const current = items.find((i) => i.id === itemId);
    if (!current || current.status_key === targetCol) return;
    moveItem.mutate({ itemId, payload: { status_key: targetCol } });
  };

  const handleQuickAdd = (statusKey: string, title: string) => {
    createItem.mutate({ title, status_key: statusKey, item_type: 'task' });
  };

  const handleAddColumn = () => {
    const label = newColLabel.trim();
    if (!label) return;
    const key = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    if (!key || draftCols.some((c) => c.key === key)) return;
    setDraftCols([
      ...draftCols,
      {
        key,
        label,
        category: newColCategory,
        color_token: 'primary',
        wip_limit: newColWip ? Number(newColWip) : null,
        sort_order: (draftCols.length + 1) * 10,
      },
    ]);
    setNewColLabel('');
    setNewColWip('');
  };

  const handleAddCustomField = () => {
    const label = newFieldLabel.trim();
    if (!label) return;
    const key = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    if (!key || draftFields.some((f) => f.key === key)) return;
    setDraftFields([...draftFields, { key, label, field_type: newFieldType, required: false }]);
    setNewFieldLabel('');
  };

  const handleSaveSettings = async () => {
    await updateProject.mutateAsync({
      status_columns: draftCols,
      custom_field_defs: draftFields,
    });
    setSettingsOpen(false);
  };

  if (workspace.isLoading || !project) {
    return <div className="p-8 text-center text-sm text-muted-foreground">Loading project board…</div>;
  }

  const canConfigure = project.caller_permissions?.can_configure_project ?? project.can_manage ?? false;
  const cols = [...project.status_columns].sort((a, b) => a.sort_order - b.sort_order);

  return (
    <div className="mx-auto flex max-w-[1600px] flex-col gap-4 p-4">
      {/* Slim Project Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-strong-border pb-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <Button asChild variant="ghost" size="icon" className="h-8 w-8">
            <Link href="/projects">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <Badge variant="outline" className="font-mono text-xs">
            {project.project_key}
          </Badge>
          <h1 className="truncate text-lg font-bold">{project.name}</h1>
          {project.rollup && (
            <span className="hidden font-mono text-xs text-muted-foreground md:inline">
              · {project.rollup.progress_pct}% ({project.rollup.done_items}/{project.rollup.total_items}) · {project.rollup.logged_hours}/{project.rollup.estimated_hours}h · {project.rollup.story_points} pts
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button size="sm" variant={view === 'kanban' ? 'default' : 'outline'} onClick={() => setView('kanban')}>
            Board
          </Button>
          <Button size="sm" variant={view === 'hierarchy' ? 'default' : 'outline'} onClick={() => setView('hierarchy')} data-testid="view-hierarchy-btn">
            <GitBranch className="mr-1 h-3.5 w-3.5" />
            Hierarchy
          </Button>

          {/* The Architect AI Decomposer */}
          <Dialog open={aiOpen} onOpenChange={setAiOpen}>
            <DialogTrigger asChild>
              <Button size="sm" variant="outline" data-testid="open-ai-architect-btn">
                <Sparkles className="mr-1 h-3.5 w-3.5" />
                AI Architect
              </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[85vh] overflow-y-auto border-2 border-strong-border bg-background sm:max-w-xl">
              <DialogHeader>
                <DialogTitle>AI Project Architect</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <Textarea
                  rows={3}
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder="Describe a goal or proposal to decompose into an Epic -> Feature -> Task graph with effort estimates…"
                />
                <Button
                  type="button"
                  size="sm"
                  disabled={!aiPrompt.trim() || aiDecompose.isPending}
                  onClick={() =>
                    aiDecompose.mutate(
                      { prompt: aiPrompt.trim(), commit: false },
                      { onSuccess: (res) => res.plan && setAiPlan(res.plan) },
                    )
                  }
                >
                  {aiDecompose.isPending ? 'Planning…' : 'Generate Plan Preview'}
                </Button>

                {aiPlan && (
                  <div className="space-y-2 border-t border-border pt-3">
                    <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Preview ({aiPlan.items.length} work items · {aiPlan.blocks.length} dependencies)
                    </p>
                    <div className="max-h-60 space-y-1.5 overflow-y-auto">
                      {aiPlan.items.map((it, idx) => (
                        <div key={idx} className="flex items-center justify-between border border-border px-2.5 py-1.5 text-xs">
                          <span className="truncate">
                            <strong className="uppercase">[{String(it.item_type ?? 'task')}]</strong> {String(it.title ?? '')}
                          </span>
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {it.estimated_hours ? `${it.estimated_hours}h` : ''}
                          </span>
                        </div>
                      ))}
                    </div>
                    <Button
                      type="button"
                      className="w-full"
                      disabled={aiDecompose.isPending}
                      onClick={() =>
                        aiDecompose.mutate(
                          { plan: aiPlan, commit: true },
                          {
                            onSuccess: () => {
                              setAiPlan(null);
                              setAiPrompt('');
                              setAiOpen(false);
                            },
                          },
                        )
                      }
                    >
                      Commit Plan to Board
                    </Button>
                  </div>
                )}
              </div>
            </DialogContent>
          </Dialog>

          {/* Steward-only Board & Custom Fields Configurator ("less is more") */}
          {canConfigure && (
            <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
              <DialogTrigger asChild>
                <Button size="sm" variant="outline" data-testid="board-settings-btn">
                  <Settings className="mr-1 h-3.5 w-3.5" />
                  Board Settings
                </Button>
              </DialogTrigger>
              <DialogContent className="max-h-[85vh] overflow-y-auto border-2 border-strong-border bg-background sm:max-w-xl">
                <DialogHeader>
                  <DialogTitle>Dynamic Columns, WIP Limits &amp; Custom Fields</DialogTitle>
                </DialogHeader>
                <div className="space-y-4">
                  <div className="space-y-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Status Columns</p>
                    {draftCols.map((c, idx) => (
                      <div key={c.key} className="grid grid-cols-12 items-center gap-1.5 border border-border p-2 text-xs">
                        <Input
                          className="col-span-4 h-7 text-xs"
                          value={c.label}
                          onChange={(e) => {
                            const next = [...draftCols];
                            next[idx] = { ...c, label: e.target.value };
                            setDraftCols(next);
                          }}
                        />
                        <Badge variant="outline" className="col-span-3 justify-center text-[10px]">
                          {c.category}
                        </Badge>
                        <Input
                          type="number"
                          className="col-span-3 h-7 font-mono text-xs"
                          placeholder="WIP"
                          value={c.wip_limit ?? ''}
                          onChange={(e) => {
                            const next = [...draftCols];
                            next[idx] = { ...c, wip_limit: e.target.value ? Number(e.target.value) : null };
                            setDraftCols(next);
                          }}
                        />
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="col-span-2 h-7 w-7"
                          onClick={() => setDraftCols(draftCols.filter((x) => x.key !== c.key))}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    ))}
                    <div className="grid grid-cols-12 gap-1.5 pt-1">
                      <Input
                        className="col-span-4 h-8 text-xs"
                        placeholder="New column label"
                        value={newColLabel}
                        onChange={(e) => setNewColLabel(e.target.value)}
                        data-testid="settings-new-col-label"
                      />
                      <div className="col-span-4">
                        <Select value={newColCategory} onValueChange={(v) => setNewColCategory(v as StatusColumnDef['category'])}>
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="proposed">Proposed</SelectItem>
                            <SelectItem value="in_progress">In Progress</SelectItem>
                            <SelectItem value="blocked">Blocked</SelectItem>
                            <SelectItem value="done">Done</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <Input
                        type="number"
                        className="col-span-2 h-8 font-mono text-xs"
                        placeholder="WIP"
                        value={newColWip}
                        onChange={(e) => setNewColWip(e.target.value)}
                      />
                      <Button type="button" size="sm" variant="outline" className="col-span-2 h-8 text-xs" onClick={handleAddColumn} data-testid="settings-add-col-btn">
                        Add
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-2 border-t border-border pt-3">
                    <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Custom Fields</p>
                    {draftFields.map((f) => (
                      <div key={f.key} className="flex items-center justify-between border border-border px-2.5 py-1.5 text-xs">
                        <span>
                          <strong>{f.label}</strong> <span className="font-mono text-muted-foreground">({f.field_type})</span>
                        </span>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-6 w-6"
                          onClick={() => setDraftFields(draftFields.filter((x) => x.key !== f.key))}
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    ))}
                    <div className="flex gap-1.5">
                      <Input
                        className="h-8 flex-1 text-xs"
                        placeholder="Field label (e.g. Budget Code)"
                        value={newFieldLabel}
                        onChange={(e) => setNewFieldLabel(e.target.value)}
                      />
                      <Select value={newFieldType} onValueChange={(v) => setNewFieldType(v as CustomFieldDef['field_type'])}>
                        <SelectTrigger className="h-8 w-28 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="text">Text</SelectItem>
                          <SelectItem value="number">Number</SelectItem>
                          <SelectItem value="date">Date</SelectItem>
                          <SelectItem value="url">URL</SelectItem>
                        </SelectContent>
                      </Select>
                      <Button type="button" size="sm" variant="outline" className="h-8 text-xs" onClick={handleAddCustomField}>
                        Add
                      </Button>
                    </div>
                  </div>

                  <Button type="button" className="w-full" onClick={handleSaveSettings} disabled={updateProject.isPending} data-testid="settings-save-btn">
                    Save Board Configuration
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>

      {/* View 1: Kanban Board with @dnd-kit */}
      {view === 'kanban' ? (
        <DndContext sensors={sensors} collisionDetection={closestCorners} onDragEnd={handleDragEnd}>
          <div className="flex gap-3 overflow-x-auto pb-4" data-testid="project-kanban-board">
            {cols.map((col) => (
              <DroppableKanbanColumn
                key={col.key}
                col={col}
                items={items.filter((i) => i.status_key === col.key)}
                onOpenItem={(id) => setSelectedItemId(id)}
                onQuickAdd={handleQuickAdd}
              />
            ))}
          </div>
        </DndContext>
      ) : (
        /* View 2: Hierarchy & Effort Rollup Table */
        <div className="overflow-x-auto border-2 border-border bg-card" data-testid="hierarchy-table">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/40 font-mono uppercase">
              <tr>
                <th className="px-3 py-2">Key</th>
                <th className="px-3 py-2">Type</th>
                <th className="px-3 py-2">Title</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Logged / Est</th>
                <th className="px-3 py-2">Points</th>
                <th className="px-3 py-2">Progress</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {items.map((it) => (
                <tr
                  key={it.id}
                  onClick={() => setSelectedItemId(it.id)}
                  className="cursor-pointer hover:bg-muted/30"
                >
                  <td className="px-3 py-2 font-mono font-semibold">{it.business_id}</td>
                  <td className="px-3 py-2 uppercase">{it.item_type}</td>
                  <td className="px-3 py-2 font-medium">{it.title}</td>
                  <td className="px-3 py-2">
                    <Badge variant="outline">{it.status_key}</Badge>
                  </td>
                  <td className="px-3 py-2 font-mono">
                    {it.rollup ? `${it.rollup.logged_hours}h / ${it.rollup.estimated_hours}h` : `${it.logged_hours}h`}
                  </td>
                  <td className="px-3 py-2 font-mono">{it.rollup?.story_points ?? it.story_points ?? 0}</td>
                  <td className="px-3 py-2 font-mono">{it.rollup?.progress_pct ?? 0}%</td>
                </tr>
              ))}
            </tbody>
          </table>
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
