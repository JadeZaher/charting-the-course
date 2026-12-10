import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api-client';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { affects, keys } from '@/lib/query-keys';

export interface CharterSolutionMark {
  id: string;
  member_id: string;
  solution_key: string;
}

export interface CharterMember {
  member_id: string;
  display_name: string;
  role: string;
  member_status: string;
}

export interface CircleCharter {
  id: string;
  ecosystem_id: string;
  domain_id: string | null;
  author_member_id: string | null;
  title: string;
  status: 'pool_draft' | 'primary' | 'official' | string;
  is_primary: boolean;
  version: number;
  sections: Record<string, unknown>;
  required_badges: string[];
  joining_note: string | null;
  completeness: number;
  locked_at: string | null;
  locked_by_member_id: string | null;
  created_at: string;
  updated_at: string;
  match_pct?: number | null;
  members?: CharterMember[];
  solution_marks?: CharterSolutionMark[];
}

export interface CharterPetition {
  id: string;
  ecosystem_id: string;
  target_charter_id: string;
  petitioner_member_id: string;
  source_charter_id: string | null;
  message: string | null;
  status: 'pending' | 'accepted' | 'declined' | 'merged' | string;
  reviewed_by_member_id: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface CanonPackSummary {
  slug: string;
  name: string;
  version: string;
  canon_commit: string;
  description: string;
  agreement_count: number;
  walkthrough_note_count: number;
  ethos_team_count: number;
  solution_count: number;
}

export interface CanonPackImportResult {
  pack_slug: string;
  ecosystem_id: string;
  agreements_created: number;
  agreements_updated: number;
  domains_created: number;
  domains_existing: number;
  charters_created: number;
  charters_existing: number;
  lock_direct_agreement_edits: boolean;
  decision_record_id: string | null;
}

export const CHARTER_SECTIONS = [
  { key: 'purpose', label: '1. Purpose' },
  { key: 'domain_scope', label: '2. Domain & Scope' },
  { key: 'accountabilities', label: '3. Accountabilities' },
  { key: 'decision_rights', label: '4. Decision Rights' },
  { key: 'membership_criteria', label: '5. Membership & Roles' },
  { key: 'meetings_cadence', label: '6. Cadence & Rituals' },
  { key: 'resources_budget', label: '7. Resources & Stewardship' },
  { key: 'metrics_review', label: '8. Health & Review' },
  { key: 'next_steps', label: '9. Next Steps' },
] as const;

export function useCharters(params: { domain_id?: string; status?: string } = {}) {
  const qs = new URLSearchParams();
  if (params.domain_id) qs.set('domain_id', params.domain_id);
  if (params.status) qs.set('status', params.status);
  const queryStr = qs.toString();
  return useQuery({
    queryKey: keys.charters.list(params),
    queryFn: () =>
      apiFetch<{ charters: CircleCharter[]; count: number }>(
        `/api/v1/charters/${queryStr ? `?${queryStr}` : ''}`,
      ),
  });
}

export function useCharter(id: string) {
  return useQuery({
    queryKey: keys.charters.detail(id),
    queryFn: () =>
      apiFetch<{ charter: CircleCharter }>(`/api/v1/charters/${encodeURIComponent(id)}`),
    enabled: !!id,
  });
}

export function useCreateCharter() {
  return useApiMutation({
    mutationFn: (payload: {
      title: string;
      ecosystem_id?: string;
      sections?: Record<string, unknown>;
      joining_note?: string;
    }) =>
      apiFetch<{ charter: CircleCharter }>('/api/v1/charters/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }),
    invalidates: affects.charters,
    success: { title: 'Charter created' },
    error: 'Could not create charter',
  });
}

export function useUpdateCharter(id: string) {
  return useApiMutation({
    mutationFn: (payload: {
      title?: string;
      sections?: Record<string, unknown>;
      joining_note?: string;
      next_steps_summary?: string;
    }) =>
      apiFetch<{ charter: CircleCharter }>(`/api/v1/charters/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }),
    invalidates: affects.charters,
    success: { title: 'Charter saved' },
    error: 'Could not save charter',
  });
}

export function useLockCharter(id: string) {
  return useApiMutation({
    mutationFn: () =>
      apiFetch<{ charter: CircleCharter }>(`/api/v1/charters/${encodeURIComponent(id)}/lock`, {
        method: 'POST',
      }),
    invalidates: affects.charters,
    success: { title: 'Charter locked as official' },
    error: 'Could not lock charter',
  });
}

export function usePromoteCharter(id: string) {
  return useApiMutation({
    mutationFn: () =>
      apiFetch<{ charter: CircleCharter }>(`/api/v1/charters/${encodeURIComponent(id)}/promote`, {
        method: 'POST',
      }),
    invalidates: affects.charters,
    success: { title: 'Promoted to primary charter' },
    error: 'Could not promote charter',
  });
}

export function useMarkCharterSolution(id: string) {
  return useApiMutation({
    mutationFn: (solution_key: string) =>
      apiFetch<{ charter_id: string; solution_key: string; marked: boolean; total_marks: number }>(
        `/api/v1/charters/${encodeURIComponent(id)}/solutions/mark`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ solution_key }),
        },
      ),
    invalidates: [keys.charters.detail(id), keys.charters.all],
    success: { title: 'Solution mark updated' },
    error: 'Could not toggle solution mark',
  });
}

export function useCharterPetitions(charterId: string) {
  return useQuery({
    queryKey: keys.charters.petitions(charterId),
    queryFn: () =>
      apiFetch<{ petitions: CharterPetition[] }>(
        `/api/v1/charters/${encodeURIComponent(charterId)}/petitions`,
      ),
    enabled: !!charterId,
  });
}

export function useCreateCharterPetition(charterId: string) {
  return useApiMutation({
    mutationFn: (payload: { message: string; source_charter_id?: string }) =>
      apiFetch<{ petition: CharterPetition }>(
        `/api/v1/charters/${encodeURIComponent(charterId)}/petitions`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
      ),
    invalidates: [keys.charters.petitions(charterId)],
    success: { title: 'Petition submitted' },
    error: 'Could not submit petition',
  });
}

export function useReviewCharterPetition(charterId: string) {
  return useApiMutation({
    mutationFn: ({ petitionId, decision }: { petitionId: string; decision: 'accept' | 'decline' }) =>
      apiFetch<{ petition: CharterPetition }>(
        `/api/v1/charters/petitions/${encodeURIComponent(petitionId)}/review`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ decision }),
        },
      ),
    invalidates: [keys.charters.petitions(charterId), keys.charters.detail(charterId)],
    success: { title: 'Petition reviewed' },
    error: 'Could not review petition',
  });
}

export function useCanonPacks(enabled = true) {
  return useQuery({
    queryKey: keys.charters.canonPacks(),
    queryFn: () => apiFetch<{ canon_packs: CanonPackSummary[] }>('/api/v1/charters/canon-packs'),
    enabled,
    retry: false,
  });
}

export function useImportCanonPack() {
  return useApiMutation({
    mutationFn: ({
      slug,
      ecosystem_id,
      lock_agreements = true,
    }: {
      slug: string;
      ecosystem_id?: string;
      lock_agreements?: boolean;
    }) =>
      apiFetch<CanonPackImportResult>(
        `/api/v1/charters/canon-packs/${encodeURIComponent(slug)}/import`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...(ecosystem_id ? { ecosystem_id } : {}),
            lock_agreements,
          }),
        },
      ),
    invalidates: affects.charters,
    success: { title: 'Canon pack imported' },
    error: 'Could not import canon pack',
  });
}
