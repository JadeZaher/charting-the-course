import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api-client';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { affects, keys } from '@/lib/query-keys';
import type {
  AccommodationStatus,
  AlternativeStatus,
  ProposalAlternativeItem,
  TemperaturePollResponse,
  TemperatureSignal,
} from '@/types/api';

export function useProposalTemperature(proposalId: string) {
  return useQuery({
    queryKey: keys.proposals.temperature(proposalId),
    queryFn: () =>
      apiFetch<TemperaturePollResponse>(
        `/api/v1/proposals/${encodeURIComponent(proposalId)}/temperature`,
      ),
    enabled: !!proposalId,
  });
}

export function useSubmitTemperature(proposalId: string) {
  return useApiMutation({
    mutationFn: (payload: { signal: TemperatureSignal; note?: string }) =>
      apiFetch(`/api/v1/proposals/${encodeURIComponent(proposalId)}/temperature`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }),
    invalidates: [keys.proposals.temperature(proposalId)],
    success: { title: 'Temperature recorded' },
    error: 'Could not record temperature',
  });
}

export function useProposalAlternatives(proposalId: string) {
  return useQuery({
    queryKey: keys.proposals.alternatives(proposalId),
    queryFn: () =>
      apiFetch<{ items: ProposalAlternativeItem[]; total: number }>(
        `/api/v1/proposals/${encodeURIComponent(proposalId)}/alternatives`,
      ),
    enabled: !!proposalId,
  });
}

export function useCreateAlternative(proposalId: string) {
  return useApiMutation({
    mutationFn: (payload: { title: string; proposed_change: string; rationale: string }) =>
      apiFetch<ProposalAlternativeItem>(
        `/api/v1/proposals/${encodeURIComponent(proposalId)}/alternatives`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
      ),
    invalidates: [keys.proposals.alternatives(proposalId)],
    success: { title: 'Counter-proposal added' },
    error: 'Could not add counter-proposal',
  });
}

export function useUpdateAlternativeStatus(proposalId: string) {
  return useApiMutation({
    mutationFn: ({ altId, status }: { altId: string; status: AlternativeStatus }) =>
      apiFetch<ProposalAlternativeItem>(
        `/api/v1/proposals/${encodeURIComponent(proposalId)}/alternatives/${encodeURIComponent(altId)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status }),
        },
      ),
    invalidates: [keys.proposals.alternatives(proposalId)],
    success: { title: 'Alternative status updated' },
    error: 'Could not update alternative status',
  });
}

export function useAddressObjection(proposalId: string) {
  return useApiMutation({
    mutationFn: (payload: {
      objector?: string;
      how_addressed: string;
      accommodation_status: AccommodationStatus;
    }) =>
      apiFetch(`/api/v1/proposals/${encodeURIComponent(proposalId)}/objections/address`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }),
    invalidates: affects.proposals,
    success: { title: 'Objection addressed' },
    error: 'Could not address objection',
  });
}

export function useCallRoughConsensus(proposalId: string) {
  return useApiMutation({
    mutationFn: (rationale: string) =>
      apiFetch(`/api/v1/proposals/${encodeURIComponent(proposalId)}/call-rough-consensus`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rationale }),
      }),
    invalidates: affects.proposals,
    success: { title: 'Rough consensus called', description: '48-hour confirmation window started.' },
    error: 'Could not call rough consensus',
  });
}

export function useFlagUnheardPower(proposalId: string) {
  return useApiMutation({
    mutationFn: (note: string) =>
      apiFetch(`/api/v1/proposals/${encodeURIComponent(proposalId)}/unheard-power-flag`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note }),
      }),
    invalidates: affects.proposals,
    success: { title: 'Dissent flag recorded' },
    error: 'Could not record flag',
  });
}

export function useAppealRoughConsensus(proposalId: string) {
  return useApiMutation({
    mutationFn: (reason: string) =>
      apiFetch<{ appeal_id: string; status: string; hold_active: boolean }>(
        `/api/v1/proposals/${encodeURIComponent(proposalId)}/appeal`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason }),
        },
      ),
    invalidates: affects.proposals,
    success: { title: 'Safeguard appeal submitted' },
    error: 'Could not submit safeguard appeal',
  });
}
