import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGoogleCalendarUrl,
  buildOutlookCalendarUrl,
  buildWebcalUrl,
  describeAutomationRule,
  formatReminderMinutes,
  groupItemsByDate,
  type CalendarItem,
} from './calendar';

const SAMPLE_EVENT: CalendarItem = {
  id: 'ev-1',
  kind: 'event',
  event_type: 'consent_ceremony',
  ecosystem_id: 'eco-1',
  ecosystem_name: 'Solaris',
  title: 'Q4 Consent Circle',
  description: 'Ratify shared solar budget.',
  start_at: '2026-11-25T18:00:00Z',
  end_at: '2026-11-25T19:00:00Z',
  all_day: false,
  location: 'Main Hall',
  meeting_url: 'https://meet.example/solaris',
  status: 'scheduled',
  link: '/calendar?event=ev-1',
  reminder_minutes: [60],
};

test('buildGoogleCalendarUrl and buildOutlookCalendarUrl encode timed and all-day items', () => {
  const gUrl = new URL(buildGoogleCalendarUrl(SAMPLE_EVENT, 'https://neos.example/'));
  assert.equal(gUrl.hostname, 'calendar.google.com');
  assert.equal(gUrl.searchParams.get('text'), 'Q4 Consent Circle');
  assert.equal(gUrl.searchParams.get('dates'), '20261125T180000Z/20261125T190000Z');
  assert.ok((gUrl.searchParams.get('details') ?? '').includes('https://neos.example/calendar?event=ev-1'));

  const allDay: CalendarItem = { ...SAMPLE_EVENT, kind: 'proposal', all_day: true, start_at: '2026-11-28', end_at: '2026-11-28' };
  const gAllDay = new URL(buildGoogleCalendarUrl(allDay));
  assert.equal(gAllDay.searchParams.get('dates'), '20261128/20261129');

  const outlook = new URL(buildOutlookCalendarUrl(SAMPLE_EVENT));
  assert.equal(outlook.hostname, 'outlook.live.com');
  assert.equal(outlook.searchParams.get('subject'), 'Q4 Consent Circle');
});

test('buildWebcalUrl converts http and https feed links to webcal', () => {
  assert.equal(buildWebcalUrl('https://api.neos.example/api/v1/calendar/feed/abc.ics'), 'webcal://api.neos.example/api/v1/calendar/feed/abc.ics');
  assert.equal(buildWebcalUrl('http://localhost:8000/api/v1/calendar/feed/abc.ics'), 'webcal://localhost:8000/api/v1/calendar/feed/abc.ics');
});

test('formatReminderMinutes, describeAutomationRule, and groupItemsByDate work deterministically', () => {
  assert.equal(formatReminderMinutes(15), '15 min before');
  assert.equal(formatReminderMinutes(60), '1 hour before');
  assert.equal(formatReminderMinutes(1440), '1 day before');
  assert.equal(formatReminderMinutes(4320), '3 days before');

  assert.equal(
    describeAutomationRule({ trigger_type: 'event_starting_soon', action_type: 'send_notification', trigger_config: { lead_minutes: 60 } }),
    'When a governance event is 1 hour before -> send notification',
  );

  const grouped = groupItemsByDate([
    { ...SAMPLE_EVENT, id: 'b', start_at: '2026-11-26T10:00:00Z' },
    { ...SAMPLE_EVENT, id: 'a', start_at: '2026-11-25T18:00:00Z' },
    { ...SAMPLE_EVENT, id: 'c', start_at: '2026-11-25T20:00:00Z' },
  ]);
  assert.deepEqual(grouped.map((g) => g.dateKey), ['2026-11-25', '2026-11-26']);
  assert.deepEqual(grouped[0].items.map((i) => i.id), ['a', 'c']);
});

test('validateEventTimeRange rejects end before start and accepts equal or later end', async () => {
  const { validateEventTimeRange } = await import('./calendar');
  assert.equal(validateEventTimeRange('2026-11-25T18:00', '2026-11-25T18:00'), null);
  assert.equal(validateEventTimeRange('2026-11-25T18:00', '2026-11-25T19:00'), null);
  assert.match(validateEventTimeRange('2026-11-25T19:00', '2026-11-25T18:00') ?? '', /on or after/i);
  assert.match(validateEventTimeRange('not-a-date', '2026-11-25T18:00') ?? '', /valid start and end/i);
});
