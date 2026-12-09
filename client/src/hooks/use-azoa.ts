import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api-client';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { keys } from '@/lib/query-keys';

export interface AzoaEcosystemConfig {
  configured?: boolean;
  id?: string;
  ecosystem_id?: string;
  enabled: boolean;
  azoa_base_url?: string;
  azoa_tenant_id?: string | null;
  azoa_oidc_client_id?: string | null;
  has_api_key?: boolean;
  require_steward_stepup?: boolean;
}

export interface AzoaBindingItem {
  id: string;
  ecosystem_id: string;
  proposal_id: string | null;
  agreement_id: string | null;
  min_version: string;
  binding_type: string;
  config_json: Record<string, unknown>;
  revoke_on: string[];
  require_stepup: boolean;
  is_active: boolean;
}

export interface AzoaMemberPreference {
  ecosystem_id: string;
  member_id: string;
  azoa_linked: boolean;
  opted_in: boolean;
  enforcement_opt_in_at: string | null;
  revoked_at: string | null;
}

export const AZOA_BINDING_TYPES = [
  { value: 'action_invite', label: 'Action invite' },
  { value: 'role_credential', label: 'Role credential' },
  { value: 'escrow_hold', label: 'Escrow hold' },
  { value: 'reserve_allocation', label: 'Reserve allocation' },
  { value: 'workflow_trigger', label: 'Workflow trigger' },
  { value: 'workflow_signal', label: 'Workflow signal' },
] as const;

export function useAzoaConfig(ecosystemId: string, enabled = true) {
  return useQuery({
    queryKey: keys.azoa.config(ecosystemId),
    queryFn: () =>
      apiFetch<AzoaEcosystemConfig>(
        `/api/v1/azoa/ecosystems/${encodeURIComponent(ecosystemId)}/config`,
      ),
    enabled: !!ecosystemId && enabled,
    retry: false,
  });
}

export function useUpdateAzoaConfig(ecosystemId: string) {
  return useApiMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiFetch<AzoaEcosystemConfig>(
        `/api/v1/azoa/ecosystems/${encodeURIComponent(ecosystemId)}/config`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
      ),
    invalidates: [keys.azoa.all],
    success: { title: 'AZOA settings saved' },
    error: 'Could not save AZOA settings',
  });
}

export function useAzoaBindings(ecosystemId: string, enabled = true) {
  return useQuery({
    queryKey: keys.azoa.bindings(ecosystemId),
    queryFn: () =>
      apiFetch<{ bindings: AzoaBindingItem[] }>(
        `/api/v1/azoa/ecosystems/${encodeURIComponent(ecosystemId)}/bindings`,
      ),
    enabled: !!ecosystemId && enabled,
    retry: false,
  });
}

export function useCreateAzoaBinding(ecosystemId: string) {
  return useApiMutation({
    mutationFn: (payload: {
      binding_type: string;
      agreement_id?: string;
      proposal_id?: string;
      min_version?: string;
      require_stepup?: boolean;
    }) =>
      apiFetch<AzoaBindingItem>(
        `/api/v1/azoa/ecosystems/${encodeURIComponent(ecosystemId)}/bindings`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
      ),
    invalidates: [keys.azoa.all],
    success: { title: 'Enforcement binding added' },
    error: 'Could not create AZOA binding',
  });
}

export function useDeleteAzoaBinding(ecosystemId: string) {
  return useApiMutation({
    mutationFn: (bindingId: string) =>
      apiFetch<{ deactivated: boolean; id: string }>(
        `/api/v1/azoa/ecosystems/${encodeURIComponent(ecosystemId)}/bindings/${encodeURIComponent(bindingId)}`,
        { method: 'DELETE' },
      ),
    invalidates: [keys.azoa.all],
    success: { title: 'Binding deactivated' },
    error: 'Could not deactivate binding',
  });
}

export function useAzoaPreference(ecosystemId: string, enabled = true) {
  return useQuery({
    queryKey: keys.azoa.preference(ecosystemId),
    queryFn: () =>
      apiFetch<AzoaMemberPreference>(
        `/api/v1/azoa/me/preference?ecosystem_id=${encodeURIComponent(ecosystemId)}`,
      ),
    enabled: !!ecosystemId && enabled,
    retry: false,
  });
}

export function useUpdateAzoaPreference() {
  return useApiMutation({
    mutationFn: (payload: { ecosystem_id: string; opt_in: boolean }) =>
      apiFetch<{ ecosystem_id: string; member_id: string; opted_in: boolean }>(
        '/api/v1/azoa/me/preference',
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
      ),
    invalidates: [keys.azoa.all],
    success: { title: 'AZOA enforcement preference saved' },
    error: 'Could not update AZOA preference',
  });
}

export function useReplayAzoaPending() {
  return useApiMutation({
    mutationFn: (ecosystem_id: string) =>
      apiFetch<{ replayed_count: number }>('/api/v1/azoa/me/replay-pending', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ecosystem_id }),
      }),
    invalidates: [keys.azoa.all],
    success: { title: 'Pending actions replayed' },
    error: 'Could not replay pending actions',
  });
}

export function useLinkAzoaAccount() {
  return useApiMutation({
    mutationFn: () =>
      apiFetch<{ url: string; mode: string }>('/api/v1/auth/oauth/azoa/link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ origin: window.location.origin }),
      }),
    silent: true,
  });
}

export function useUnlinkAzoaAccount() {
  return useApiMutation({
    mutationFn: () =>
      apiFetch<{ unlinked: boolean; provider: string }>('/api/v1/auth/oauth/azoa/link', {
        method: 'DELETE',
      }),
    invalidates: [keys.azoa.all],
    success: { title: 'AZOA unlinked' },
    error: 'Could not unlink AZOA',
  });
}
