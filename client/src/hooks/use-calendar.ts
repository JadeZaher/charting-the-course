import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api-client';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { affects, keys } from '@/lib/query-keys';
import type {
  AutomationRuleItem,
  CalendarFeedTokenSummary,
  CalendarItem,
  EventAlertItem,
} from '@/lib/calendar';

export function useCalendarItems(params: { start?: string; end?: string; ecosystem_id?: string } = {}) {
  const qs = new URLSearchParams();
  if (params.start) qs.set('start', params.start);
  if (params.end) qs.set('end', params.end);
  if (params.ecosystem_id) qs.set('ecosystem_id', params.ecosystem_id);
  const queryStr = qs.toString();
  return useQuery({
    queryKey: keys.calendar.items(params),
    queryFn: () =>
      apiFetch<{ items: CalendarItem[]; start: string; end: string }>(
        `/api/v1/calendar/items${queryStr ? `?${queryStr}` : ''}`,
      ),
  });
}

export function useEcosystemJoinEvents(ecosystemId: string) {
  return useQuery({
    queryKey: keys.calendar.joinEvents(ecosystemId),
    queryFn: () =>
      apiFetch<{ ecosystem_id: string; events: CalendarItem[] }>(
        `/api/v1/calendar/ecosystems/${encodeURIComponent(ecosystemId)}/join-events`,
      ),
    enabled: !!ecosystemId,
  });
}

export function useCreateGovernanceEvent() {
  return useApiMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiFetch<CalendarItem>('/api/v1/calendar/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }),
    invalidates: affects.calendar,
    success: { title: 'Event scheduled', description: 'Added to the governance calendar.' },
    error: 'Could not schedule event',
  });
}

export function useRsvpEvent() {
  return useApiMutation({
    mutationFn: ({ eventId, status, reminder_minutes }: { eventId: string; status: string; reminder_minutes?: number[] }) =>
      apiFetch<{ event_id: string; status: string; reminder_minutes: number[] }>(
        `/api/v1/calendar/events/${encodeURIComponent(eventId)}/rsvp`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status, ...(reminder_minutes ? { reminder_minutes } : {}) }),
        },
      ),
    invalidates: affects.calendar,
    success: { title: 'RSVP updated' },
    error: 'Could not update RSVP',
  });
}

export function useCalendarFeedTokens() {
  return useQuery({
    queryKey: keys.calendar.feedTokens(),
    queryFn: () => apiFetch<{ tokens: CalendarFeedTokenSummary[] }>('/api/v1/calendar/feed-tokens'),
  });
}

export function useCreateCalendarFeedToken() {
  return useApiMutation({
    mutationFn: (payload: { label: string; include_events: boolean; include_commitments: boolean }) =>
      apiFetch<CalendarFeedTokenSummary & { token: string; feed_path: string; feed_url: string }>(
        '/api/v1/calendar/feed-tokens',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
      ),
    invalidates: affects.calendar,
    success: { title: 'Calendar feed link created' },
    error: 'Could not create feed link',
  });
}

export function useRevokeCalendarFeedToken() {
  return useApiMutation({
    mutationFn: (tokenId: string) =>
      apiFetch<{ revoked: boolean }>(`/api/v1/calendar/feed-tokens/${encodeURIComponent(tokenId)}`, {
        method: 'DELETE',
      }),
    invalidates: affects.calendar,
    success: { title: 'Calendar feed link revoked' },
    error: 'Could not revoke feed link',
  });
}

export function useEventAlerts() {
  return useQuery({
    queryKey: keys.calendar.alerts(),
    queryFn: () => apiFetch<{ alerts: EventAlertItem[] }>('/api/v1/calendar/alerts'),
  });
}

export function useCreateEventAlert() {
  return useApiMutation({
    mutationFn: (payload: {
      source_kind: string;
      source_id: string;
      title: string;
      remind_before_minutes: number;
      channels: string[];
      ecosystem_id?: string;
      target_at?: string;
    }) =>
      apiFetch<EventAlertItem>('/api/v1/calendar/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }),
    invalidates: affects.calendar,
    success: { title: 'Alert added' },
    error: 'Could not add alert',
  });
}

export function useDeleteEventAlert() {
  return useApiMutation({
    mutationFn: (alertId: string) =>
      apiFetch<{ deleted: boolean }>(`/api/v1/calendar/alerts/${encodeURIComponent(alertId)}`, {
        method: 'DELETE',
      }),
    invalidates: affects.calendar,
    success: { title: 'Alert removed' },
    error: 'Could not remove alert',
  });
}

export function useAutomationRules() {
  return useQuery({
    queryKey: keys.automations.list(),
    queryFn: () => apiFetch<{ rules: AutomationRuleItem[] }>('/api/v1/automations/'),
  });
}

export function useCreateAutomationRule() {
  return useApiMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiFetch<AutomationRuleItem>('/api/v1/automations/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }),
    invalidates: affects.automations,
    success: { title: 'Automation rule saved' },
    error: 'Could not save automation rule',
  });
}

export function useUpdateAutomationRule() {
  return useApiMutation({
    mutationFn: ({ id, ...payload }: { id: string } & Record<string, unknown>) =>
      apiFetch<AutomationRuleItem>(`/api/v1/automations/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }),
    invalidates: affects.automations,
    success: { title: 'Automation rule updated' },
    error: 'Could not update automation rule',
  });
}

export function useDeleteAutomationRule() {
  return useApiMutation({
    mutationFn: (id: string) =>
      apiFetch<{ deleted: boolean }>(`/api/v1/automations/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),
    invalidates: affects.automations,
    success: { title: 'Automation rule deleted' },
    error: 'Could not delete automation rule',
  });
}

export function useTestAutomationRule() {
  return useApiMutation({
    mutationFn: (id: string) =>
      apiFetch<{
        rule_id: string;
        rule_name: string;
        match_count: number;
        matches: Array<{ source_kind: string; source_id: string; title: string; when: string }>;
      }>(`/api/v1/automations/${encodeURIComponent(id)}/test`, {
        method: 'POST',
      }),
    silent: true,
  });
}
