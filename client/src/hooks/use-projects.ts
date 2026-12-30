import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api-client';
import { useToast } from '@/hooks/use-toast';
import { apiErrorMessage } from '@/lib/api-error-message';

export interface StatusColumnDef {
  key: string;
  label: string;
  category: 'proposed' | 'in_progress' | 'blocked' | 'done';
  color_token: string;
  wip_limit: number | null;
  sort_order: number;
  entry_criteria?: string | null;
  definition_of_done?: string | null;
}

export interface CustomFieldDef {
  key: string;
  label: string;
  field_type: 'text' | 'number' | 'boolean' | 'date' | 'select' | 'multi_select' | 'url';
  options?: string[];
  required?: boolean;
  applies_to?: string[];
}

export interface ProjectRollup {
  total_items: number;
  done_items: number;
  blocked_items: number;
  progress_pct: number;
  story_points: number;
  estimated_hours: number;
  logged_hours: number;
  remaining_hours: number;
}

export interface ProjectItem {
  id: string;
  ecosystem_id: string;
  domain_id: string | null;
  project_key: string;
  name: string;
  description: string | null;
  status: string;
  visibility: string;
  lead_member_id: string | null;
  swimlane_mode: 'none' | 'epic' | 'domain' | 'iteration';
  status_columns: StatusColumnDef[];
  custom_field_defs: CustomFieldDef[];
  start_at: string | null;
  target_end_at: string | null;
  can_manage?: boolean;
  caller_permissions?: {
    can_configure_project: boolean;
    can_edit_items: boolean;
  };
  rollup?: ProjectRollup | null;
}

export interface ProjectIterationItem {
  id: string;
  project_id: string;
  name: string;
  goal: string | null;
  status: string;
  start_at: string | null;
  end_at: string | null;
  capacity_hours: number | null;
  sort_order: number;
}

export interface WorkItemRollup {
  is_blocked: boolean;
  blocker_ids: string[];
  children_total: number;
  children_done: number;
  progress_pct: number;
  story_points: number;
  estimated_hours: number;
  logged_hours: number;
  remaining_hours: number;
  start_at: string | null;
  due_at: string | null;
}

export interface WorkItemCard {
  id: string;
  project_id: string;
  ecosystem_id: string;
  business_id: string;
  item_type: 'epic' | 'feature' | 'task';
  parent_id: string | null;
  domain_id: string | null;
  domain_name: string | null;
  iteration_id: string | null;
  title: string;
  description: string | null;
  acceptance_criteria: Array<{ id: string; text: string; done: boolean }>;
  status_key: string;
  status_category: 'proposed' | 'in_progress' | 'blocked' | 'done';
  priority: 'critical' | 'high' | 'medium' | 'low';
  sort_order: number;
  assignee_member_id: string | null;
  assignee_name: string | null;
  tags: string[];
  custom_fields: Record<string, unknown>;
  start_at: string | null;
  due_at: string | null;
  completed_at: string | null;
  story_points: number | null;
  estimated_hours: number | null;
  logged_hours: number;
  remaining_hours: number | null;
  is_blocked: boolean;
  blocker_ids: string[];
  rollup?: WorkItemRollup | null;
  governance_link_count: number;
}

export interface GovernanceLinkItem {
  id: string;
  project_id: string;
  work_item_id: string | null;
  target_kind: string;
  target_id: string;
  relation_type: string;
  note: string | null;
  target_title: string;
  target_status: string | null;
  target_url: string | null;
}

export interface WorkItemEdge {
  id: string;
  direction: 'outgoing' | 'incoming';
  relation: string;
  other_item_id: string;
  other_business_id: string | null;
  other_title: string | null;
  other_status_category: string | null;
  note: string | null;
}

export interface TimeEntryItem {
  id: string;
  work_item_id: string;
  member_id: string | null;
  member_name: string | null;
  hours: number;
  remaining_hours_after: number | null;
  note: string | null;
  logged_at: string | null;
}

export function useProjects(ecosystemId?: string) {
  const qs = ecosystemId ? `?ecosystem_id=${encodeURIComponent(ecosystemId)}` : '';
  return useQuery({
    queryKey: ['projects', 'list', ecosystemId ?? 'all'],
    queryFn: () => apiFetch<{ items: ProjectItem[] }>(`/api/v1/projects${qs}`),
  });
}

export function useEcosystemBoard(scope: 'my_desk' | 'ecosystem', ecosystemId?: string) {
  const params = new URLSearchParams({ scope });
  if (ecosystemId) params.set('ecosystem_id', ecosystemId);
  return useQuery({
    queryKey: ['projects', 'board', scope, ecosystemId ?? 'all'],
    queryFn: () =>
      apiFetch<{
        scope: string;
        projects: Record<string, { id: string; name: string; project_key: string }>;
        items: WorkItemCard[];
      }>(`/api/v1/projects/board?${params.toString()}`),
  });
}

export function useProjectWorkspace(projectId: string | null) {
  return useQuery({
    queryKey: ['projects', 'workspace', projectId],
    queryFn: () =>
      apiFetch<{
        project: ProjectItem;
        iterations: ProjectIterationItem[];
        items: WorkItemCard[];
        work_item_links: Array<{ id: string; source_item_id: string; target_item_id: string; link_type: string }>;
        governance_links: GovernanceLinkItem[];
      }>(`/api/v1/projects/${encodeURIComponent(projectId!)}`),
    enabled: !!projectId,
  });
}

export function useWorkItemDetail(itemId: string | null) {
  return useQuery({
    queryKey: ['projects', 'item', itemId],
    queryFn: () =>
      apiFetch<{
        item: WorkItemCard;
        project: ProjectItem | null;
        parent: WorkItemCard | null;
        children: WorkItemCard[];
        links: WorkItemEdge[];
        governance_links: GovernanceLinkItem[];
        time_entries: TimeEntryItem[];
      }>(`/api/v1/projects/items/${encodeURIComponent(itemId!)}`),
    enabled: !!itemId,
  });
}

export function useByGovernance(targetKind: string, targetId: string | undefined) {
  return useQuery({
    queryKey: ['projects', 'by-governance', targetKind, targetId],
    queryFn: () =>
      apiFetch<{ projects: ProjectItem[]; items: WorkItemCard[] }>(
        `/api/v1/projects/by-governance/${encodeURIComponent(targetKind)}/${encodeURIComponent(targetId!)}`,
      ),
    enabled: !!targetId,
  });
}

export function useCreateProject() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiFetch<{ project: ProjectItem }>('/api/v1/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['projects'] });
      toast({ title: 'Project created', description: 'Shared ecosystem Kanban board is ready.' });
    },
    onError: (err) => {
      toast({ title: 'Could not create project', description: apiErrorMessage(err), variant: 'destructive' });
    },
  });
}

export function useUpdateProject(projectId: string) {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiFetch<{ project: ProjectItem }>(`/api/v1/projects/${encodeURIComponent(projectId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['projects'] });
      toast({ title: 'Board configuration saved' });
    },
    onError: (err) => {
      toast({ title: 'Could not update project', description: apiErrorMessage(err), variant: 'destructive' });
    },
  });
}

export function useCreateWorkItem(projectId: string) {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiFetch<{ item: WorkItemCard }>(`/api/v1/projects/${encodeURIComponent(projectId)}/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['projects'] });
      toast({ title: `Created ${res.item.business_id}`, description: res.item.title });
    },
    onError: (err) => {
      toast({ title: 'Could not create work item', description: apiErrorMessage(err), variant: 'destructive' });
    },
  });
}

export function useUpdateWorkItem() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: ({ itemId, payload }: { itemId: string; payload: Record<string, unknown> }) =>
      apiFetch<{ item: WorkItemCard }>(`/api/v1/projects/items/${encodeURIComponent(itemId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['projects'] });
    },
    onError: (err) => {
      toast({ title: 'Could not update item', description: apiErrorMessage(err), variant: 'destructive' });
    },
  });
}

export function useMoveWorkItem() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: ({ itemId, payload }: { itemId: string; payload: Record<string, unknown> }) =>
      apiFetch<{ item: WorkItemCard; wip_exceeded: boolean; wip_limit: number | null; column_count: number }>(
        `/api/v1/projects/items/${encodeURIComponent(itemId)}/move`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
      ),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['projects'] });
      if (res.wip_exceeded) {
        toast({
          title: 'WIP limit exceeded',
          description: `Column now has ${res.column_count} items (limit ${res.wip_limit}).`,
        });
      }
    },
    onError: (err) => {
      toast({ title: 'Could not move item', description: apiErrorMessage(err), variant: 'destructive' });
    },
  });
}

export function useLogWorkItemEffort() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: ({ itemId, payload }: { itemId: string; payload: { hours: number; remaining_hours?: number; note?: string } }) =>
      apiFetch<{ time_entry: TimeEntryItem; item: WorkItemCard }>(
        `/api/v1/projects/items/${encodeURIComponent(itemId)}/time-entries`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
      ),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['projects'] });
      toast({ title: `Logged ${res.time_entry.hours}h`, description: `${res.item.business_id} total: ${res.item.logged_hours}h` });
    },
    onError: (err) => {
      toast({ title: 'Could not log effort', description: apiErrorMessage(err), variant: 'destructive' });
    },
  });
}

export function useAddWorkItemLink() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: ({ itemId, payload }: { itemId: string; payload: { target_business_id?: string; target_item_id?: string; link_type: string; note?: string } }) =>
      apiFetch(`/api/v1/projects/items/${encodeURIComponent(itemId)}/links`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['projects'] });
    },
    onError: (err) => {
      toast({ title: 'Could not link work items', description: apiErrorMessage(err), variant: 'destructive' });
    },
  });
}

export function useAddGovernanceLink(projectId: string) {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: (payload: { work_item_id?: string; target_kind: string; target_id: string; relation_type: string; note?: string }) =>
      apiFetch(`/api/v1/projects/${encodeURIComponent(projectId)}/governance-links`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['projects'] });
      toast({ title: 'Governance record linked' });
    },
    onError: (err) => {
      toast({ title: 'Could not link governance record', description: apiErrorMessage(err), variant: 'destructive' });
    },
  });
}

export function useAiDecompose(projectId: string) {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: (payload: { prompt?: string; plan?: Record<string, unknown>; commit: boolean }) =>
      apiFetch<{ committed: boolean; plan?: { items: Array<Record<string, unknown>>; blocks: Array<Record<string, unknown>> }; created_count?: number }>(
        `/api/v1/projects/${encodeURIComponent(projectId)}/ai-decompose`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
      ),
    onSuccess: (res) => {
      if (res.committed) {
        qc.invalidateQueries({ queryKey: ['projects'] });
        toast({ title: 'AI plan committed', description: `Created ${res.created_count ?? 0} work items.` });
      }
    },
    onError: (err) => {
      toast({ title: 'AI Architect failed', description: apiErrorMessage(err), variant: 'destructive' });
    },
  });
}
