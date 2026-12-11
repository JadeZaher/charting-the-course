/** Pure helpers for Governance Calendar, external calendar links, alerts, and automation rules. */

export interface CalendarItem {
  id: string;
  kind: 'event' | 'proposal' | 'agreement' | 'audit' | 'quiz_assignment';
  event_type: string;
  ecosystem_id: string;
  ecosystem_name?: string | null;
  domain_id?: string | null;
  title: string;
  description?: string | null;
  start_at: string;
  end_at: string;
  all_day: boolean;
  timezone?: string;
  location?: string | null;
  meeting_url?: string | null;
  visibility?: string;
  is_join_event?: boolean;
  join_stage?: 'before_join' | 'after_join' | 'optional';
  status: string;
  link: string;
  my_rsvp?: 'going' | 'maybe' | 'declined' | null;
  rsvp_counts?: { going: number; maybe: number; declined: number };
  reminder_minutes: number[];
}

export interface CalendarFeedTokenSummary {
  id: string;
  label: string;
  include_commitments: boolean;
  include_events: boolean;
  ecosystem_ids: string[] | null;
  last_used_at: string | null;
  created_at: string | null;
}

export interface EventAlertItem {
  id: string;
  user_id: string;
  ecosystem_id: string | null;
  source_kind: string;
  source_id: string;
  title: string;
  remind_before_minutes: number;
  channels: string[];
  fire_at: string;
  fired_at: string | null;
  status: string;
}

export interface AutomationRuleItem {
  id: string;
  owner_user_id: string;
  ecosystem_id: string | null;
  scope: 'personal' | 'ecosystem';
  name: string;
  description: string | null;
  trigger_type: 'event_starting_soon' | 'commitment_due_soon' | 'proposal_entered_consent' | 'newcomer_joined' | 'quiz_assigned';
  trigger_config: Record<string, unknown>;
  action_type: 'send_notification' | 'create_event_alert' | 'digest_highlight' | 'outbound_webhook';
  action_config: Record<string, unknown>;
  enabled: boolean;
  last_triggered_at: string | null;
  trigger_count: number;
}

export const EVENT_TYPE_OPTIONS = [
  { value: 'community_call', label: 'Community call' },
  { value: 'advice_circle', label: 'Advice circle' },
  { value: 'consent_ceremony', label: 'Consent ceremony' },
  { value: 'orientation_session', label: 'Orientation session' },
  { value: 'onboarding_call', label: 'Ecosystem join / welcome call' },
  { value: 'review_session', label: 'Agreement review session' },
  { value: 'custom', label: 'Custom governance event' },
] as const;

export const REMINDER_PRESETS = [
  { minutes: 15, label: '15 min before' },
  { minutes: 60, label: '1 hour before' },
  { minutes: 1440, label: '1 day before' },
  { minutes: 4320, label: '3 days before' },
] as const;

export const AUTOMATION_PRESETS = [
  {
    id: 'consent-deadline-24h',
    name: '24h reminder before consent & advice deadlines',
    description: 'Notify me when an active proposal deadline is within 24 hours.',
    scope: 'personal' as const,
    trigger_type: 'commitment_due_soon' as const,
    trigger_config: { lead_minutes: 1440 },
    action_type: 'send_notification' as const,
    action_config: { channels: ['in_app', 'email'] },
  },
  {
    id: 'event-1h-before',
    name: '1h alert before upcoming governance events',
    description: 'Alert me 1 hour before scheduled governance sessions in my ecosystems.',
    scope: 'personal' as const,
    trigger_type: 'event_starting_soon' as const,
    trigger_config: { lead_minutes: 60 },
    action_type: 'send_notification' as const,
    action_config: { channels: ['in_app', 'email'] },
  },
  {
    id: 'proposal-consent-entered',
    name: 'Alert when a proposal enters Consent',
    description: 'Send a notification whenever a proposal is ready for consent.',
    scope: 'personal' as const,
    trigger_type: 'proposal_entered_consent' as const,
    trigger_config: { lead_minutes: 4320 },
    action_type: 'send_notification' as const,
    action_config: { channels: ['in_app', 'email'] },
  },
  {
    id: 'steward-newcomer-joined',
    name: 'Notify stewards when a newcomer joins',
    description: 'Alert ecosystem stewards when a newcomer requests or activates membership.',
    scope: 'ecosystem' as const,
    trigger_type: 'newcomer_joined' as const,
    trigger_config: { lead_minutes: 1440 },
    action_type: 'send_notification' as const,
    action_config: { channels: ['in_app', 'email'] },
  },
] as const;

function compactUtc(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.replace(/[-:]/g, '').slice(0, 15) + 'Z';
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function compactDate(iso: string): string {
  return iso.slice(0, 10).replace(/-/g, '');
}

/** Build a Google Calendar "Add event" deep-link URL for any CalendarItem. */
export function buildGoogleCalendarUrl(item: CalendarItem, origin = ''): string {
  const params = new URLSearchParams({ action: 'TEMPLATE', text: item.title });
  if (item.all_day) {
    const start = compactDate(item.start_at);
    const nextDay = new Date(`${item.start_at.slice(0, 10)}T00:00:00Z`);
    nextDay.setUTCDate(nextDay.getUTCDate() + 1);
    params.set('dates', `${start}/${compactDate(nextDay.toISOString())}`);
  } else {
    params.set('dates', `${compactUtc(item.start_at)}/${compactUtc(item.end_at || item.start_at)}`);
  }
  const details = [item.description, item.meeting_url ? `Meeting: ${item.meeting_url}` : null, origin && item.link.startsWith('/') ? `${origin.replace(/\/+$/, '')}${item.link}` : null]
    .filter(Boolean)
    .join('\n\n');
  if (details) params.set('details', details);
  if (item.location) params.set('location', item.location);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/** Build an Outlook Web "Add event" deep-link URL. */
export function buildOutlookCalendarUrl(item: CalendarItem): string {
  const params = new URLSearchParams({
    path: '/calendar/action/compose',
    rru: 'addevent',
    subject: item.title,
    startdt: item.all_day ? `${item.start_at.slice(0, 10)}T09:00:00Z` : item.start_at,
    enddt: item.all_day ? `${item.start_at.slice(0, 10)}T10:00:00Z` : item.end_at || item.start_at,
  });
  if (item.description) params.set('body', item.description);
  if (item.location) params.set('location', item.location);
  return `https://outlook.live.com/calendar/0/deeplink/compose?${params.toString()}`;
}

/** Convert an https:// or http:// feed URL into a webcal:// subscription URL. */
export function buildWebcalUrl(feedUrl: string): string {
  return feedUrl.replace(/^https?:\/\//i, 'webcal://');
}

export function formatReminderMinutes(minutes: number): string {
  if (minutes === 0) return 'At start';
  if (minutes < 60) return `${minutes} min before`;
  if (minutes % 1440 === 0) {
    const days = minutes / 1440;
    return days === 1 ? '1 day before' : `${days} days before`;
  }
  const hours = Math.round((minutes / 60) * 10) / 10;
  return hours === 1 ? '1 hour before' : `${hours} hours before`;
}

export function describeAutomationRule(rule: Pick<AutomationRuleItem, 'trigger_type' | 'action_type' | 'trigger_config'>): string {
  const lead = typeof rule.trigger_config?.lead_minutes === 'number' ? formatReminderMinutes(rule.trigger_config.lead_minutes) : null;
  const triggerLabels: Record<string, string> = {
    event_starting_soon: lead ? `When a governance event is ${lead}` : 'When a governance event is starting soon',
    commitment_due_soon: lead ? `When a commitment deadline is ${lead}` : 'When a commitment is due soon',
    proposal_entered_consent: 'When a proposal is in Consent',
    newcomer_joined: 'When a newcomer joins',
    quiz_assigned: 'When a quiz is assigned',
  };
  const actionLabels: Record<string, string> = {
    send_notification: 'send notification',
    create_event_alert: 'create event alert',
    digest_highlight: 'highlight in digest',
    outbound_webhook: 'send outbound webhook',
  };
  return `${triggerLabels[rule.trigger_type] ?? rule.trigger_type} -> ${actionLabels[rule.action_type] ?? rule.action_type}`;
}

export function groupItemsByDate(items: readonly CalendarItem[]): Array<{ dateKey: string; items: CalendarItem[] }> {
  const map = new Map<string, CalendarItem[]>();
  for (const item of items) {
    const key = item.start_at.slice(0, 10);
    const bucket = map.get(key) ?? [];
    bucket.push(item);
    map.set(key, bucket);
  }
  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dateKey, group]) => ({ dateKey, items: group }));
}

/** Returns an actionable error string if the event time range is invalid, or null when valid (end >= start). */
export function validateEventTimeRange(startLocal: string, endLocal: string): string | null {
  const startMs = Date.parse(startLocal);
  const endMs = Date.parse(endLocal);
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
    return 'Enter valid start and end times.';
  }
  if (endMs < startMs) {
    return 'End time must be on or after the start time.';
  }
  return null;
}
