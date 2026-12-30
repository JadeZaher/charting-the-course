import { useEffect, useState } from 'react';
import { Link } from 'wouter';
import { Clock, ExternalLink, GitBranch, Link2, Plus, ShieldAlert } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import {
  useAddGovernanceLink,
  useAddWorkItemLink,
  useLogWorkItemEffort,
  useUpdateWorkItem,
  useWorkItemDetail,
} from '@/hooks/use-projects';

interface WorkItemDrawerProps {
  itemId: string | null;
  onClose: () => void;
  onSelectItem?: (nextId: string) => void;
}

export function WorkItemDrawer({ itemId, onClose, onSelectItem }: WorkItemDrawerProps) {
  const detail = useWorkItemDetail(itemId);
  const updateItem = useUpdateWorkItem();
  const logEffort = useLogWorkItemEffort();
  const addLink = useAddWorkItemLink();

  const item = detail.data?.item;
  const project = detail.data?.project;
  const addGovLink = useAddGovernanceLink(project?.id ?? '');

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [estHours, setEstHours] = useState('');
  const [remHours, setRemHours] = useState('');
  const [points, setPoints] = useState('');
  const [startAt, setStartAt] = useState('');
  const [dueAt, setDueAt] = useState('');

  // Log effort form
  const [logHrs, setLogHrs] = useState('');
  const [logNote, setLogNote] = useState('');

  // DAG link form
  const [targetBizId, setTargetBizId] = useState('');
  const [linkType, setLinkType] = useState<'blocks' | 'relates_to' | 'duplicates'>('blocks');

  // Governance link form
  const [govKind, setGovKind] = useState<'proposal' | 'agreement' | 'domain' | 'share_need' | 'collaboration' | 'meeting_session'>('proposal');
  const [govTargetId, setGovTargetId] = useState('');
  const [govRelation, setGovRelation] = useState<'implements' | 'governs' | 'fulfills' | 'spawned_from' | 'discussed_in' | 'relates_to'>('implements');

  useEffect(() => {
    if (!item) return;
    setTitle(item.title);
    setDescription(item.description ?? '');
    setEstHours(item.estimated_hours != null ? String(item.estimated_hours) : '');
    setRemHours(item.remaining_hours != null ? String(item.remaining_hours) : '');
    setPoints(item.story_points != null ? String(item.story_points) : '');
    setStartAt(item.start_at ? item.start_at.slice(0, 16) : '');
    setDueAt(item.due_at ? item.due_at.slice(0, 16) : '');
  }, [item]);

  const handleSaveCore = () => {
    if (!item) return;
    updateItem.mutate({
      itemId: item.id,
      payload: {
        title: title.trim() || item.title,
        description,
        estimated_hours: estHours ? Number(estHours) : null,
        remaining_hours: remHours ? Number(remHours) : null,
        story_points: points ? Number(points) : null,
        start_at: startAt ? new Date(startAt).toISOString() : null,
        due_at: dueAt ? new Date(dueAt).toISOString() : null,
      },
    });
  };

  const handleLogEffort = (e: React.FormEvent) => {
    e.preventDefault();
    if (!item || !logHrs) return;
    logEffort.mutate(
      { itemId: item.id, payload: { hours: Number(logHrs), note: logNote.trim() || undefined } },
      {
        onSuccess: () => {
          setLogHrs('');
          setLogNote('');
        },
      },
    );
  };

  const handleAddDagLink = (e: React.FormEvent) => {
    e.preventDefault();
    if (!item || !targetBizId.trim()) return;
    addLink.mutate(
      { itemId: item.id, payload: { target_business_id: targetBizId.trim().toUpperCase(), link_type: linkType } },
      { onSuccess: () => setTargetBizId('') },
    );
  };

  const handleAddGovLink = (e: React.FormEvent) => {
    e.preventDefault();
    if (!item || !project || !govTargetId.trim()) return;
    addGovLink.mutate(
      {
        work_item_id: item.id,
        target_kind: govKind,
        target_id: govTargetId.trim(),
        relation_type: govRelation,
      },
      { onSuccess: () => setGovTargetId('') },
    );
  };

  return (
    <Sheet open={!!itemId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent
        side="right"
        className="w-full overflow-y-auto border-l-2 border-strong-border bg-background sm:max-w-xl"
        data-testid="work-item-drawer"
      >
        {detail.isLoading || !item ? (
          <div className="py-12 text-center text-sm text-muted-foreground">Loading work item…</div>
        ) : (
          <div className="space-y-5 pb-8">
            <SheetHeader className="space-y-2 border-b border-border pb-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="font-mono text-xs">
                  {item.business_id}
                </Badge>
                <Badge variant="secondary" className="uppercase text-[10px]">
                  {item.item_type}
                </Badge>
                {item.is_blocked && (
                  <Badge variant="destructive" className="gap-1 text-[10px]">
                    <ShieldAlert className="h-3 w-3" />
                    Blocked
                  </Badge>
                )}
              </div>
              <SheetTitle className="sr-only">{item.title}</SheetTitle>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onBlur={handleSaveCore}
                className="border-0 px-0 text-lg font-bold shadow-none focus-visible:ring-0"
                data-testid="drawer-title-input"
              />
            </SheetHeader>

            {/* Status & Priority */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Status Column</Label>
                <Select
                  value={item.status_key}
                  onValueChange={(v) => updateItem.mutate({ itemId: item.id, payload: { status_key: v } })}
                >
                  <SelectTrigger className="h-9 text-xs" data-testid="drawer-status-select">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(project?.status_columns ?? []).map((col) => (
                      <SelectItem key={col.key} value={col.key}>
                        {col.label} ({col.category})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Priority</Label>
                <Select
                  value={item.priority}
                  onValueChange={(v) => updateItem.mutate({ itemId: item.id, payload: { priority: v } })}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="critical">Critical</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="low">Low</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Schedule & Effort Tracking */}
            <div className="space-y-3 border border-border p-3">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                <Clock className="h-3.5 w-3.5" />
                Schedule &amp; Effort Tracking
              </p>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-[11px]">Start Time</Label>
                  <Input type="datetime-local" className="h-8 text-xs" value={startAt} onChange={(e) => setStartAt(e.target.value)} onBlur={handleSaveCore} />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Deadline</Label>
                  <Input type="datetime-local" className="h-8 text-xs" value={dueAt} onChange={(e) => setDueAt(e.target.value)} onBlur={handleSaveCore} />
                </div>
              </div>
              <div className="grid grid-cols-4 gap-2">
                <div className="space-y-1">
                  <Label className="text-[11px]">Points</Label>
                  <Input type="number" step="0.5" className="h-8 font-mono text-xs" value={points} onChange={(e) => setPoints(e.target.value)} onBlur={handleSaveCore} />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Est (h)</Label>
                  <Input type="number" step="0.5" className="h-8 font-mono text-xs" value={estHours} onChange={(e) => setEstHours(e.target.value)} onBlur={handleSaveCore} />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Logged (h)</Label>
                  <div className="flex h-8 items-center border border-border bg-muted/40 px-2 font-mono text-xs" data-testid="drawer-logged-hours">
                    {item.logged_hours}h
                  </div>
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Rem (h)</Label>
                  <Input type="number" step="0.5" className="h-8 font-mono text-xs" value={remHours} onChange={(e) => setRemHours(e.target.value)} onBlur={handleSaveCore} />
                </div>
              </div>

              {item.rollup && item.rollup.children_total > 0 && (
                <div className="bg-muted/40 px-2.5 py-1.5 font-mono text-[11px] text-muted-foreground">
                  Subtree rollup: {item.rollup.children_done}/{item.rollup.children_total} done ({item.rollup.progress_pct}%) · {item.rollup.logged_hours}h / {item.rollup.estimated_hours}h · {item.rollup.story_points} pts
                </div>
              )}

              <form onSubmit={handleLogEffort} className="flex gap-1.5 border-t border-border pt-2">
                <Input
                  type="number"
                  step="0.25"
                  min="0.25"
                  className="h-8 w-20 font-mono text-xs"
                  placeholder="Hrs"
                  value={logHrs}
                  onChange={(e) => setLogHrs(e.target.value)}
                  data-testid="drawer-log-hours-input"
                />
                <Input
                  className="h-8 flex-1 text-xs"
                  placeholder="Work note…"
                  value={logNote}
                  onChange={(e) => setLogNote(e.target.value)}
                />
                <Button type="submit" size="sm" className="h-8 text-xs" disabled={!logHrs || logEffort.isPending} data-testid="drawer-log-hours-btn">
                  Log Time
                </Button>
              </form>
            </div>

            {/* Dynamic Custom Fields */}
            {project && project.custom_field_defs.length > 0 && (
              <div className="space-y-2 border border-border p-3">
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Custom Fields</p>
                <div className="grid grid-cols-2 gap-2">
                  {project.custom_field_defs
                    .filter((f) => !f.applies_to || f.applies_to.includes(item.item_type))
                    .map((field) => {
                      const val = String(item.custom_fields?.[field.key] ?? '');
                      return (
                        <div key={field.key} className="space-y-1">
                          <Label className="text-[11px]">{field.label}</Label>
                          {field.field_type === 'select' && field.options?.length ? (
                            <Select
                              value={val}
                              onValueChange={(v) =>
                                updateItem.mutate({
                                  itemId: item.id,
                                  payload: { custom_fields: { ...item.custom_fields, [field.key]: v } },
                                })
                              }
                            >
                              <SelectTrigger className="h-8 text-xs">
                                <SelectValue placeholder="Select…" />
                              </SelectTrigger>
                              <SelectContent>
                                {field.options.map((opt) => (
                                  <SelectItem key={opt} value={opt}>
                                    {opt}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          ) : (
                            <Input
                              className="h-8 text-xs"
                              defaultValue={val}
                              onBlur={(e) =>
                                updateItem.mutate({
                                  itemId: item.id,
                                  payload: { custom_fields: { ...item.custom_fields, [field.key]: e.target.value } },
                                })
                              }
                            />
                          )}
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            {/* Description */}
            <div className="space-y-1">
              <Label className="text-xs">Description</Label>
              <Textarea
                rows={3}
                className="text-xs"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                onBlur={handleSaveCore}
                placeholder="Context, deliverables, and notes…"
              />
            </div>

            {/* Azure DevOps Work-Item Graph (Dependencies & Hierarchy) */}
            <div className="space-y-2 border border-border p-3">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                <GitBranch className="h-3.5 w-3.5" />
                Work-Item Graph ({detail.data?.links.length ?? 0} links · {detail.data?.children.length ?? 0} children)
              </p>

              {(detail.data?.links ?? []).map((lk) => (
                <div key={lk.id} className="flex items-center justify-between border border-border px-2.5 py-1.5 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <Badge variant={lk.relation === 'blocked_by' ? 'destructive' : 'outline'} className="text-[10px] uppercase">
                      {lk.relation.replace('_', ' ')}
                    </Badge>
                    <button
                      type="button"
                      className="truncate font-mono hover:underline"
                      onClick={() => onSelectItem?.(lk.other_item_id)}
                    >
                      {lk.other_business_id} · {lk.other_title}
                    </button>
                  </div>
                </div>
              ))}

              <form onSubmit={handleAddDagLink} className="flex gap-1.5 pt-1">
                <Select value={linkType} onValueChange={(v) => setLinkType(v as typeof linkType)}>
                  <SelectTrigger className="h-8 w-28 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="blocks">Blocks</SelectItem>
                    <SelectItem value="relates_to">Relates to</SelectItem>
                    <SelectItem value="duplicates">Duplicates</SelectItem>
                  </SelectContent>
                </Select>
                <Input
                  className="h-8 flex-1 font-mono text-xs"
                  placeholder="Target key (e.g. GOV-2)"
                  value={targetBizId}
                  onChange={(e) => setTargetBizId(e.target.value)}
                  data-testid="drawer-link-bizid-input"
                />
                <Button type="submit" size="sm" variant="outline" className="h-8 px-2 text-xs" disabled={!targetBizId.trim()} data-testid="drawer-add-link-btn">
                  <Plus className="h-3.5 w-3.5" />
                </Button>
              </form>
            </div>

            {/* NEOS Governance Links */}
            <div className="space-y-2 border border-border p-3">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                <Link2 className="h-3.5 w-3.5" />
                Linked NEOS Governance ({detail.data?.governance_links.length ?? 0})
              </p>

              {(detail.data?.governance_links ?? []).map((gl) => (
                <div key={gl.id} className="flex items-center justify-between border border-border px-2.5 py-1.5 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <Badge variant="secondary" className="text-[10px] uppercase">
                      {gl.target_kind}
                    </Badge>
                    <span className="truncate font-medium">{gl.target_title}</span>
                  </div>
                  {gl.target_url && (
                    <Link href={gl.target_url} className="shrink-0 text-muted-foreground hover:text-foreground">
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                  )}
                </div>
              ))}

              <form onSubmit={handleAddGovLink} className="grid grid-cols-12 gap-1.5 pt-1">
                <div className="col-span-4">
                  <Select value={govKind} onValueChange={(v) => setGovKind(v as typeof govKind)}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="proposal">Proposal</SelectItem>
                      <SelectItem value="agreement">Agreement</SelectItem>
                      <SelectItem value="domain">Domain</SelectItem>
                      <SelectItem value="share_need">Share/Need</SelectItem>
                      <SelectItem value="collaboration">Collab</SelectItem>
                      <SelectItem value="meeting_session">Meeting</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <Input
                  className="col-span-6 h-8 font-mono text-xs"
                  placeholder="Record UUID…"
                  value={govTargetId}
                  onChange={(e) => setGovTargetId(e.target.value)}
                />
                <Button type="submit" size="sm" variant="outline" className="col-span-2 h-8 text-xs" disabled={!govTargetId.trim()}>
                  Link
                </Button>
              </form>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
