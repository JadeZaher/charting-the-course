import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api-client';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { affects, keys } from '@/lib/query-keys';
import type {
  BridgeDraftItem,
  BridgeMemberLink,
  BridgePendingPost,
  WalkthroughAgreementItem,
  WalkthroughConsentRecord,
} from '@/types/api';

export function useBridgeDrafts(enabled = true) {
  return useQuery({
    queryKey: keys.bridge.drafts(),
    queryFn: () => apiFetch<{ items: BridgeDraftItem[] }>('/api/v1/bridge/me/drafts'),
    enabled,
    retry: false,
  });
}

export function useAcceptBridgeDraft() {
  return useApiMutation({
    mutationFn: ({
      proposalId,
      open_advice = true,
      title,
      proposed_change,
      rationale,
      affected_domain,
      decision_type,
    }: {
      proposalId: string;
      open_advice?: boolean;
      title?: string;
      proposed_change?: string;
      rationale?: string;
      affected_domain?: string;
      decision_type?: string;
    }) =>
      apiFetch<BridgeDraftItem & { auto_transitions?: string[] }>(
        `/api/v1/bridge/me/drafts/${encodeURIComponent(proposalId)}/accept`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            open_advice,
            ...(title !== undefined ? { title } : {}),
            ...(proposed_change !== undefined ? { proposed_change } : {}),
            ...(rationale !== undefined ? { rationale } : {}),
            ...(affected_domain !== undefined ? { affected_domain } : {}),
            ...(decision_type !== undefined ? { decision_type } : {}),
          }),
        },
      ),
    invalidates: affects.bridge,
    success: { title: 'Opened for advice' },
    error: 'Could not accept room draft',
  });
}

export function useDiscardBridgeDraft() {
  return useApiMutation({
    mutationFn: (proposalId: string) =>
      apiFetch<{ id: string; status: string }>(
        `/api/v1/bridge/me/drafts/${encodeURIComponent(proposalId)}`,
        { method: 'DELETE' },
      ),
    invalidates: affects.bridge,
    success: { title: 'Draft discarded' },
    error: 'Could not discard room draft',
  });
}

export function useBridgeConsent(ecosystemId?: string) {
  const qs = ecosystemId ? `?ecosystem_id=${encodeURIComponent(ecosystemId)}` : '';
  return useQuery({
    queryKey: keys.bridge.consent(ecosystemId),
    queryFn: () => apiFetch<{ items: BridgeMemberLink[] }>(`/api/v1/bridge/me/consent${qs}`),
  });
}

export function useUpdateBridgeConsent() {
  return useApiMutation({
    mutationFn: (payload: { ecosystem_id: string; allow_room_drafts: boolean }) =>
      apiFetch<BridgeMemberLink>('/api/v1/bridge/me/consent', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }),
    invalidates: [keys.bridge.all],
    success: { title: 'Bridge room preference saved' },
    error: 'Could not update bridge consent',
  });
}

export function useCreateBridgePairCode() {
  return useApiMutation({
    mutationFn: (ecosystem_id: string) =>
      apiFetch<{ ecosystem_id: string; pair_code: string; room_actor_ref: string; expires_at: string }>(
        '/api/v1/bridge/me/pair-code',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ecosystem_id }),
        },
      ),
    invalidates: [keys.bridge.all],
    success: { title: 'Pairing code created' },
    error: 'Could not create pairing code',
  });
}

export function useBridgePendingPosts() {
  return useQuery({
    queryKey: keys.bridge.pendingPosts(),
    queryFn: () => apiFetch<{ items: BridgePendingPost[] }>('/api/v1/bridge/me/pending-posts'),
  });
}

export function useApproveBridgePendingPost() {
  return useApiMutation({
    mutationFn: ({ confirmationId, reject = false }: { confirmationId: string; reject?: boolean }) =>
      apiFetch<BridgePendingPost>(
        `/api/v1/bridge/me/pending-posts/${encodeURIComponent(confirmationId)}/approve`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reject }),
        },
      ),
    invalidates: [keys.bridge.all],
    success: { title: 'Post decision recorded' },
    error: 'Could not process pending post',
  });
}

export interface BridgeHandoffClaimResponse {
  handoff_id: string;
  ecosystem_id: string;
  ecosystem_name: string;
  member_id: string;
  current_status: string;
  trigger?: string | null;
  required_agreements: Array<{ id: string; title: string; version: string | null }>;
  recommended_domain_id?: string | null;
  recommended_team_id?: string | null;
  starter_draft_payload?: Record<string, unknown> | null;
}

export function useClaimBridgeHandoff() {
  return useApiMutation({
    mutationFn: (payload: {
      token: string;
      pin?: string;
      key_did?: string;
      key_proof_signature?: string;
      display_name?: string;
    }) =>
      apiFetch<BridgeHandoffClaimResponse>('/api/v1/bridge/onboarding/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }),
    invalidates: [keys.onboarding.all, keys.joinGates.all, keys.ecosystems.all],
    silent: true,
  });
}

export function useWalkthroughAgreements(ecosystemId: string) {
  return useQuery({
    queryKey: keys.onboarding.walkthrough(ecosystemId),
    queryFn: () =>
      apiFetch<{ ecosystem_id: string; member_status: string; items: WalkthroughAgreementItem[] }>(
        `/api/v1/onboarding/agreements/${encodeURIComponent(ecosystemId)}`,
      ),
    enabled: !!ecosystemId,
  });
}

export function useWalkthroughConsent() {
  return useApiMutation({
    mutationFn: ({
      agreementId,
      consent_stance,
      talk_note,
      attestation,
    }: {
      agreementId: string;
      consent_stance: 'yes' | 'lets_talk';
      talk_note?: string;
      attestation?: string;
    }) =>
      apiFetch<{
        agreement_id: string;
        plain_summary: string | null;
        member_status: string;
        consent: WalkthroughConsentRecord;
      }>(`/api/v1/onboarding/agreements/${encodeURIComponent(agreementId)}/consent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          consent_stance,
          ...(talk_note ? { talk_note } : {}),
          ...(attestation ? { attestation } : {}),
        }),
      }),
    invalidates: [...affects.agreements, keys.onboarding.all],
    silent: true,
  });
}
