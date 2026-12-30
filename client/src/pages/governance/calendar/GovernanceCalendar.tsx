import { useMemo, useState } from 'react';
import { Link } from 'wouter';
import {
  Bell,
  Calendar as CalendarIcon,
  Check,
  Copy,
  Download,
  ExternalLink,
  MoreHorizontal,
  Plus,
  Sparkles,
  Trash2,
  Video,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { QueryState } from '@/components/QueryState';
import { useAuth } from '@/contexts/AuthContext';
import { useEcosystem } from '@/contexts/EcosystemContext';
import { apiErrorMessage } from '@/lib/api-error-message';
import { isStewardIn } from '@/lib/ecosystem-join';
import {
  buildGoogleCalendarUrl,
  buildOutlookCalendarUrl,
  buildWebcalUrl,
  EVENT_TYPE_OPTIONS,
  formatReminderMinutes,
  groupItemsByDate,
  REMINDER_PRESETS,
  validateEventTimeRange,
  type CalendarItem,
} from '@/lib/calendar';
import {
  useCalendarFeedTokens,
  useCalendarItems,
  useCreateCalendarFeedToken,
  useCreateEventAlert,
  useCreateGovernanceEvent,
  useDeleteEventAlert,
  useEventAlerts,
  useRevokeCalendarFeedToken,
  useRsvpEvent,
} from '@/hooks/use-calendar';

type KindFilter = 'all' | CalendarItem['kind'];

function defaultLocalDatetime(hoursFromNow: number): string {
  const d = new Date(Date.now() + hoursFromNow * 3600_000);
  d.setMinutes(0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function kindBadgeLabel(kind: CalendarItem['kind']): string {
  switch (kind) {
    case 'event': return 'Event';
    case 'proposal': return 'Proposal';
    case 'agreement': return 'Agreement';
    case 'audit': return 'Audit';
    case 'quiz_assignment': return 'Quiz';
  }
}

function rsvpPrimaryLabel(status: CalendarItem['my_rsvp']): string {
  if (status === 'going') return 'Going';
  if (status === 'maybe') return 'Maybe';
  if (status === 'declined') return "Can't go";
  return 'RSVP';
}

export default function GovernanceCalendar() {
  const { ecosystems } = useAuth();
  const { selected } = useEcosystem();
  const [filterKind, setFilterKind] = useState<KindFilter>('all');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [copiedFeedId, setCopiedFeedId] = useState<string | null>(null);
  const [createdFeedUrl, setCreatedFeedUrl] = useState<string | null>(null);

  // New event form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [eventType, setEventType] = useState<string>('community_call');
  const [startLocal, setStartLocal] = useState(() => defaultLocalDatetime(24));
  const [endLocal, setEndLocal] = useState(() => defaultLocalDatetime(25));
  const [location, setLocation] = useState('');
  const [meetingUrl, setMeetingUrl] = useState('');
  const [isJoinEvent, setIsJoinEvent] = useState(false);
  const [joinStage, setJoinStage] = useState<'before_join' | 'after_join' | 'optional'>('before_join');
  const [timeError, setTimeError] = useState<string | null>(null);

  // Feed token creation state
  const [feedLabel, setFeedLabel] = useState('My Calendar Sync');
  const [includeEvents, setIncludeEvents] = useState(true);
  const [includeCommitments, setIncludeCommitments] = useState(true);

  const activeEcoId = selected?.id ?? ecosystems.find((e) => e.membership_status === 'active')?.id ?? '';
  const isSteward = activeEcoId ? isStewardIn(activeEcoId, ecosystems) : false;

  const calendarQuery = useCalendarItems(activeEcoId ? { ecosystem_id: activeEcoId } : {});
  const tokensQuery = useCalendarFeedTokens();
  const alertsQuery = useEventAlerts();

  const createEvent = useCreateGovernanceEvent();
  const rsvpEvent = useRsvpEvent();
  const createFeedToken = useCreateCalendarFeedToken();
  const revokeFeedToken = useRevokeCalendarFeedToken();
  const createAlert = useCreateEventAlert();
  const deleteAlert = useDeleteEventAlert();

  const items = calendarQuery.data?.items ?? [];
  const filteredItems = useMemo(
    () => (filterKind === 'all' ? items : items.filter((item) => item.kind === filterKind)),
    [items, filterKind],
  );
  const grouped = useMemo(() => groupItemsByDate(filteredItems), [filteredItems]);
  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const liveRangeError = validateEventTimeRange(startLocal, endLocal);

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !activeEcoId) return;
    const rangeErr = validateEventTimeRange(startLocal, endLocal);
    if (rangeErr) {
      setTimeError(rangeErr);
      return;
    }
    setTimeError(null);
    try {
      await createEvent.mutateAsync({
        ecosystem_id: activeEcoId,
        title: title.trim(),
        description: description.trim() || null,
        event_type: eventType,
        start_at: new Date(startLocal).toISOString(),
        end_at: new Date(endLocal).toISOString(),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        location: location.trim() || null,
        meeting_url: meetingUrl.trim() || null,
        is_join_event: isSteward ? isJoinEvent : false,
        join_stage: joinStage,
      });
      setTitle('');
      setDescription('');
      setLocation('');
      setMeetingUrl('');
      setIsJoinEvent(false);
      setShowCreateForm(false);
    } catch {
      // Rendered inline via createEvent.error
    }
  };

  const handleGenerateFeed = async () => {
    try {
      const res = await createFeedToken.mutateAsync({
        label: feedLabel.trim() || 'My Calendar Sync',
        include_events: includeEvents,
        include_commitments: includeCommitments,
      });
      const resolvedUrl = res.feed_path.startsWith('/') && origin ? `${origin}${res.feed_path}` : res.feed_url;
      setCreatedFeedUrl(resolvedUrl);
    } catch {
      // Surfaced by useApiMutation toast + error state
    }
  };

  const handleCopyText = async (text: string, id: string) => {
    try {
      await navigator.clipboard?.writeText(text);
      setCopiedFeedId(id);
      setTimeout(() => setCopiedFeedId(null), 2500);
    } catch {
      // Fallback: user can copy from readOnly input
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-strong-border pb-5">
        <h1 className="text-3xl font-black tracking-[-0.035em]">Governance Calendar</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/settings/automations">
              <Sparkles className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Automations
            </Link>
          </Button>
          {activeEcoId && (
            <Button onClick={() => setShowCreateForm((v) => !v)} data-testid="button-toggle-schedule-event">
              <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
              {showCreateForm ? 'Close' : 'Schedule event'}
            </Button>
          )}
        </div>
      </header>

      {showCreateForm && (
        <Card className="border-2 border-strong-border">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg">New event</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateEvent} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="cal-event-title">Title *</Label>
                  <Input
                    id="cal-event-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Monthly Consent Circle"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cal-event-type">Type</Label>
                  <Select value={eventType} onValueChange={setEventType}>
                    <SelectTrigger id="cal-event-type">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {EVENT_TYPE_OPTIONS.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="cal-event-start">Starts</Label>
                  <Input
                    id="cal-event-start"
                    type="datetime-local"
                    value={startLocal}
                    onChange={(e) => {
                      setStartLocal(e.target.value);
                      if (timeError) setTimeError(validateEventTimeRange(e.target.value, endLocal));
                    }}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cal-event-end">Ends</Label>
                  <Input
                    id="cal-event-end"
                    type="datetime-local"
                    value={endLocal}
                    min={startLocal}
                    aria-invalid={Boolean(timeError || liveRangeError)}
                    aria-describedby={timeError || liveRangeError ? 'cal-event-time-error' : undefined}
                    onChange={(e) => {
                      setEndLocal(e.target.value);
                      setTimeError(validateEventTimeRange(startLocal, e.target.value));
                    }}
                    required
                  />
                </div>
              </div>

              {(timeError || liveRangeError) && (
                <p id="cal-event-time-error" role="alert" className="text-sm font-medium text-destructive">
                  {timeError ?? liveRangeError}
                </p>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="cal-event-location">Location</Label>
                  <Input
                    id="cal-event-location"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Commons Hall or Online"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cal-event-url">Meeting URL</Label>
                  <Input
                    id="cal-event-url"
                    type="url"
                    value={meetingUrl}
                    onChange={(e) => setMeetingUrl(e.target.value)}
                    placeholder="https://meet.jit.si/..."
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cal-event-description">Notes</Label>
                <Textarea
                  id="cal-event-description"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Agenda or preparation notes"
                />
              </div>

              {isSteward && (
                <div className="space-y-3 border border-border bg-muted/30 p-3">
                  <label className="flex min-h-10 cursor-pointer items-center gap-3 text-sm font-medium">
                    <input
                      type="checkbox"
                      checked={isJoinEvent}
                      onChange={(e) => setIsJoinEvent(e.target.checked)}
                      className="h-4 w-4 rounded-[2px] border-2 border-control-border"
                      data-testid="checkbox-join-event"
                    />
                    Feature as an onboarding event
                  </label>
                  {isJoinEvent && (
                    <div className="max-w-xs space-y-1">
                      <Label htmlFor="cal-join-stage">Stage</Label>
                      <Select value={joinStage} onValueChange={(v) => setJoinStage(v as typeof joinStage)}>
                        <SelectTrigger id="cal-join-stage">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="before_join">Before joining</SelectItem>
                          <SelectItem value="after_join">After joining</SelectItem>
                          <SelectItem value="optional">Optional drop-in</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                </div>
              )}

              {createEvent.error && (
                <p role="alert" className="text-sm font-medium text-destructive">
                  {apiErrorMessage(createEvent.error)}
                </p>
              )}

              <div className="flex gap-2">
                <Button
                  type="submit"
                  disabled={createEvent.isPending || !title.trim() || Boolean(liveRangeError)}
                  data-testid="button-submit-event"
                >
                  {createEvent.isPending ? 'Saving…' : 'Save event'}
                </Button>
                <Button type="button" variant="outline" onClick={() => setShowCreateForm(false)}>
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-8 lg:grid-cols-12">
        <section className="space-y-4 lg:col-span-8" aria-label="Upcoming schedule">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter schedule">
            {(
              [
                ['all', 'All'],
                ['event', 'Events'],
                ['proposal', 'Proposals'],
                ['agreement', 'Agreements'],
                ['quiz_assignment', 'Quizzes'],
                ['audit', 'Audits'],
              ] as Array<[KindFilter, string]>
            ).map(([value, label]) => (
              <Button
                key={value}
                type="button"
                size="sm"
                variant={filterKind === value ? 'default' : 'outline'}
                aria-pressed={filterKind === value}
                onClick={() => setFilterKind(value)}
              >
                {label}
              </Button>
            ))}
          </div>

          <QueryState
            query={calendarQuery}
            errorTitle="Could not load governance calendar"
            isEmpty={(data) => {
              const list = filterKind === 'all' ? data.items : data.items.filter((i) => i.kind === filterKind);
              return list.length === 0;
            }}
            empty={
              <div className="border-2 border-dashed border-border p-8 text-center space-y-2">
                <CalendarIcon className="mx-auto h-6 w-6 text-muted-foreground" aria-hidden="true" />
                <p className="font-semibold">Nothing scheduled in this view.</p>
                {activeEcoId && (
                  <Button type="button" size="sm" variant="outline" onClick={() => setShowCreateForm(true)}>
                    Schedule event
                  </Button>
                )}
              </div>
            }
          >
            {() => (
              <div className="space-y-6">
                {grouped.map(({ dateKey, items: dayItems }) => (
                  <div key={dateKey} className="space-y-2.5">
                    <h2 className="border-b border-border pb-1 text-xs font-black uppercase tracking-[0.16em] text-muted-foreground">
                      {dateKey}
                    </h2>
                    <ul className="space-y-2.5">
                      {dayItems.map((item) => (
                        <li
                          key={`${item.kind}-${item.id}`}
                          className="border-2 border-strong-border bg-card p-4"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <Badge variant={item.kind === 'event' ? 'default' : 'secondary'}>
                                  {kindBadgeLabel(item.kind)}
                                </Badge>
                                {item.is_join_event && <Badge variant="success">Join event</Badge>}
                                {item.ecosystem_name && (
                                  <span className="text-xs text-muted-foreground">{item.ecosystem_name}</span>
                                )}
                                {item.rsvp_counts && item.rsvp_counts.going > 0 && (
                                  <span className="text-xs text-muted-foreground">
                                    · {item.rsvp_counts.going} going
                                  </span>
                                )}
                                {item.reminder_minutes.length > 0 && (
                                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                                    <Bell className="h-3 w-3" aria-hidden="true" />
                                    {item.reminder_minutes.map(formatReminderMinutes).join(', ')}
                                  </span>
                                )}
                              </div>
                              <h3 className="text-base font-bold leading-snug">{item.title}</h3>
                              {item.description && (
                                <p className="text-sm text-muted-foreground">{item.description}</p>
                              )}
                              <p className="text-xs text-muted-foreground">
                                {item.all_day
                                  ? `All day · ${item.start_at.slice(0, 10)}`
                                  : `${new Date(item.start_at).toLocaleString()} – ${new Date(item.end_at).toLocaleTimeString()}`}
                                {item.location ? ` · ${item.location}` : ''}
                              </p>
                            </div>

                            {/* Single primary action + clean secondary overflow menu */}
                            <div className="flex shrink-0 items-center gap-1.5">
                              {item.kind === 'event' ? (
                                <>
                                  <Button asChild size="sm" variant="default" data-testid="join-meeting-btn">
                                    <Link href={`/meetings/${item.id}`}>
                                      <Video className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                                      Join Meeting
                                    </Link>
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant={item.my_rsvp === 'going' ? 'secondary' : 'outline'}
                                    disabled={rsvpEvent.isPending}
                                    onClick={() =>
                                      rsvpEvent.mutate({
                                        eventId: item.id,
                                        status: item.my_rsvp === 'going' ? 'declined' : 'going',
                                        reminder_minutes: item.my_rsvp === 'going' ? undefined : [60],
                                      })
                                    }
                                  >
                                    {item.my_rsvp === 'going' && <Check className="mr-1 h-3.5 w-3.5" aria-hidden="true" />}
                                    {rsvpPrimaryLabel(item.my_rsvp)}
                                  </Button>
                                </>
                              ) : (
                                <Button asChild size="sm" variant="outline">
                                  <Link href={item.link}>Open</Link>
                                </Button>
                              )}

                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button
                                    type="button"
                                    size="icon"
                                    variant="outline"
                                    className="h-9 w-9"
                                    aria-label={`More actions for ${item.title}`}
                                  >
                                    <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-52">
                                  {item.kind === 'event' && (
                                    <>
                                      <DropdownMenuLabel className="text-xs uppercase tracking-wider text-muted-foreground">
                                        RSVP
                                      </DropdownMenuLabel>
                                      {(['going', 'maybe', 'declined'] as const).map((status) => (
                                        <DropdownMenuItem
                                          key={status}
                                          onSelect={() =>
                                            rsvpEvent.mutate({
                                              eventId: item.id,
                                              status,
                                              reminder_minutes: status === 'going' ? [60] : undefined,
                                            })
                                          }
                                        >
                                          {item.my_rsvp === status && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                                          <span>
                                            {status === 'going' ? 'Going' : status === 'maybe' ? 'Maybe' : "Can't go"}
                                          </span>
                                        </DropdownMenuItem>
                                      ))}
                                      <DropdownMenuSeparator />
                                      <DropdownMenuItem asChild>
                                        <a href={`/api/v1/meet/events/${encodeURIComponent(item.id)}/invite.ics`} download>
                                          <Download className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                                          <span>Download .ics Invite</span>
                                        </a>
                                      </DropdownMenuItem>
                                      <DropdownMenuSeparator />
                                    </>
                                  )}

                                  <DropdownMenuLabel className="text-xs uppercase tracking-wider text-muted-foreground">
                                    Remind me
                                  </DropdownMenuLabel>
                                  {REMINDER_PRESETS.slice(0, 3).map((preset) => {
                                    const active = item.reminder_minutes.includes(preset.minutes);
                                    return (
                                      <DropdownMenuItem
                                        key={preset.minutes}
                                        onSelect={() =>
                                          createAlert.mutate({
                                            source_kind: item.kind,
                                            source_id: item.id,
                                            title: item.title,
                                            remind_before_minutes: preset.minutes,
                                            channels: ['in_app', 'email'],
                                            ecosystem_id: item.ecosystem_id,
                                            target_at: item.start_at,
                                          })
                                        }
                                      >
                                        {active && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                                        <span>{preset.label}</span>
                                      </DropdownMenuItem>
                                    );
                                  })}

                                  <DropdownMenuSeparator />
                                  <DropdownMenuLabel className="text-xs uppercase tracking-wider text-muted-foreground">
                                    Export
                                  </DropdownMenuLabel>
                                  <DropdownMenuItem asChild>
                                    <a href={buildGoogleCalendarUrl(item, origin)} target="_blank" rel="noopener noreferrer">
                                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                      <span>Google Calendar</span>
                                    </a>
                                  </DropdownMenuItem>
                                  <DropdownMenuItem asChild>
                                    <a href={buildOutlookCalendarUrl(item)} target="_blank" rel="noopener noreferrer">
                                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                      <span>Outlook</span>
                                    </a>
                                  </DropdownMenuItem>
                                  {item.kind === 'event' && (
                                    <DropdownMenuItem asChild>
                                      <a href={`/api/v1/calendar/events/${encodeURIComponent(item.id)}/ics`}>
                                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                                        <span>Download .ics</span>
                                      </a>
                                    </DropdownMenuItem>
                                  )}
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </QueryState>
        </section>

        <aside className="space-y-6 lg:col-span-4">
          <Card className="border-2 border-strong-border">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Calendar feed (.ics)</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="feed-label">Label</Label>
                <Input
                  id="feed-label"
                  value={feedLabel}
                  onChange={(e) => setFeedLabel(e.target.value)}
                  placeholder="My Calendar Sync"
                />
              </div>
              <div className="space-y-1">
                <label className="flex min-h-9 cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={includeEvents}
                    onChange={(e) => setIncludeEvents(e.target.checked)}
                    className="h-4 w-4 rounded-[2px] border-2 border-control-border"
                  />
                  Events
                </label>
                <label className="flex min-h-9 cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={includeCommitments}
                    onChange={(e) => setIncludeCommitments(e.target.checked)}
                    className="h-4 w-4 rounded-[2px] border-2 border-control-border"
                  />
                  Deadlines &amp; commitments
                </label>
              </div>
              <Button
                type="button"
                className="w-full"
                onClick={() => void handleGenerateFeed()}
                disabled={createFeedToken.isPending}
                data-testid="button-generate-feed"
              >
                {createFeedToken.isPending ? 'Generating…' : 'Create feed link'}
              </Button>
              {createFeedToken.error && (
                <p role="alert" className="text-xs text-destructive">{apiErrorMessage(createFeedToken.error)}</p>
              )}

              {createdFeedUrl && (
                <div className="space-y-2 border-2 border-strong-border bg-muted/40 p-3" data-testid="generated-feed-box">
                  <Label htmlFor="generated-feed-url" className="text-xs">Copy now (shown once)</Label>
                  <Input id="generated-feed-url" readOnly value={createdFeedUrl} className="font-mono text-xs" />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => void handleCopyText(createdFeedUrl, 'new-feed')}
                      data-testid="button-copy-feed-url"
                    >
                      {copiedFeedId === 'new-feed' ? <Check className="mr-1 h-3.5 w-3.5" /> : <Copy className="mr-1 h-3.5 w-3.5" />}
                      {copiedFeedId === 'new-feed' ? 'Copied' : 'Copy link'}
                    </Button>
                    <Button asChild size="sm" variant="outline">
                      <a href={buildWebcalUrl(createdFeedUrl)}>Open in app</a>
                    </Button>
                  </div>
                </div>
              )}

              {tokensQuery.error && (
                <p role="alert" className="text-xs text-destructive">{apiErrorMessage(tokensQuery.error)}</p>
              )}

              {(tokensQuery.data?.tokens.length ?? 0) > 0 && (
                <div className="space-y-2 border-t border-border pt-3">
                  <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Active links</p>
                  <ul className="space-y-2">
                    {tokensQuery.data?.tokens.map((tok) => (
                      <li key={tok.id} className="flex items-center justify-between gap-2 border border-border p-2.5 text-sm">
                        <div className="min-w-0">
                          <p className="truncate font-medium">{tok.label}</p>
                          <p className="text-xs text-muted-foreground">
                            {tok.last_used_at ? `Synced ${new Date(tok.last_used_at).toLocaleDateString()}` : 'Not synced yet'}
                          </p>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          aria-label={`Revoke ${tok.label}`}
                          disabled={revokeFeedToken.isPending}
                          onClick={() => revokeFeedToken.mutate(tok.id)}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="border-2 border-strong-border">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Scheduled alerts</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {alertsQuery.error ? (
                <p role="alert" className="text-sm text-destructive">{apiErrorMessage(alertsQuery.error)}</p>
              ) : (alertsQuery.data?.alerts.length ?? 0) === 0 ? (
                <p className="text-sm text-muted-foreground">No alerts scheduled.</p>
              ) : (
                <ul className="space-y-2">
                  {alertsQuery.data?.alerts.map((alert) => (
                    <li key={alert.id} className="flex items-center justify-between gap-2 border border-border p-2.5 text-sm">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{alert.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatReminderMinutes(alert.remind_before_minutes)} · {alert.status}
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        aria-label={`Remove alert for ${alert.title}`}
                        disabled={deleteAlert.isPending}
                        onClick={() => deleteAlert.mutate(alert.id)}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}
