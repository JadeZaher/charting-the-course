import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api-client';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { affects, keys } from '@/lib/query-keys';

export interface OutboundWebhookItem {
  id: string;
  owner_user_id: string;
  scope: 'personal' | 'ecosystem';
  ecosystem_id: string | null;
  name: string;
  target_url: string;
  secret_prefix: string;
  event_types: string[];
  active: boolean;
  last_delivered_at: string | null;
  last_failed_at: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface OutboundWebhookDeliveryItem {
  id: string;
  webhook_id: string;
  event_id: string;
  event_type: string;
  attempt_count: number;
  status: 'pending' | 'processing' | 'delivered' | 'failed' | 'dead_letter';
  last_http_status: number | null;
  last_error: string | null;
  next_attempt_at: string | null;
  delivered_at: string | null;
  created_at: string | null;
}

export interface WebhooksListResponse {
  webhooks_supported: boolean;
  event_catalog: string[];
  webhooks: OutboundWebhookItem[];
}

export function useOutboundWebhooks() {
  return useQuery({
    queryKey: keys.webhooks.list(),
    queryFn: () => apiFetch<WebhooksListResponse>('/api/v1/webhooks/'),
  });
}

export function useWebhookDeliveries(webhookId: string | null) {
  return useQuery({
    queryKey: keys.webhooks.deliveries(webhookId ?? undefined),
    queryFn: () =>
      apiFetch<{ deliveries: OutboundWebhookDeliveryItem[] }>(
        `/api/v1/webhooks/${encodeURIComponent(webhookId ?? '')}/deliveries`,
      ),
    enabled: Boolean(webhookId),
  });
}

export function useCreateWebhook() {
  return useApiMutation({
    mutationFn: (payload: {
      name: string;
      scope: 'personal' | 'ecosystem';
      ecosystem_id?: string | null;
      target_url: string;
      event_types: string[];
    }) =>
      apiFetch<{ webhook: OutboundWebhookItem; signing_secret: string }>('/api/v1/webhooks/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }),
    invalidates: affects.webhooks,
    success: { title: 'Webhook endpoint added', description: 'Copy your signing secret below — it is only shown once.' },
    silent: true,
  });
}

export function useUpdateWebhook() {
  return useApiMutation({
    mutationFn: ({ id, ...patch }: { id: string; active?: boolean; name?: string; event_types?: string[] }) =>
      apiFetch<{ webhook: OutboundWebhookItem }>(`/api/v1/webhooks/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      }),
    invalidates: affects.webhooks,
    success: { title: 'Webhook updated' },
    silent: true,
  });
}

export function useRotateWebhookSecret() {
  return useApiMutation({
    mutationFn: (id: string) =>
      apiFetch<{ webhook: OutboundWebhookItem; signing_secret: string }>(
        `/api/v1/webhooks/${encodeURIComponent(id)}/rotate-secret`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        },
      ),
    invalidates: affects.webhooks,
    success: { title: 'Signing secret rotated', description: 'Replace the secret on your receiver immediately.' },
    silent: true,
  });
}

export function useTestWebhook() {
  return useApiMutation({
    mutationFn: (id: string) =>
      apiFetch<{ ok: boolean; delivery: OutboundWebhookDeliveryItem }>(
        `/api/v1/webhooks/${encodeURIComponent(id)}/test`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        },
      ),
    invalidates: affects.webhooks,
    silent: true,
  });
}

export function useDeleteWebhook() {
  const queryClient = useQueryClient();
  return useApiMutation({
    mutationFn: (id: string) =>
      apiFetch<{ deleted: boolean; id: string }>(`/api/v1/webhooks/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
      }),
    onSuccess: (_data, id) => {
      queryClient.removeQueries({ queryKey: keys.webhooks.detail(id) });
    },
    invalidates: affects.webhooks,
    success: { title: 'Webhook deleted' },
    silent: true,
  });
}
