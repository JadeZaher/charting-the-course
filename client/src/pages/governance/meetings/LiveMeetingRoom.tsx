import { useEffect, useState } from 'react';
import { Link, useRoute } from 'wouter';
import {
  ArrowLeft,
  CalendarPlus,
  CheckCircle2,
  FileText,
  Mic,
  MicOff,
  PhoneOff,
  Send,
  ShieldCheck,
  Sparkles,
  Video,
  XCircle,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import {
  useAddMeetingSegment,
  useConfirmMeetingDraft,
  useDismissMeetingDraft,
  useJoinMeeting,
  useMeetingSession,
  useStageMeetingDraft,
  useUpdateMeetingSession,
  type MeetingJoinResponse,
} from '@/hooks/use-meet';
import { LiveKitMediaPanel } from '@/components/meetings/LiveKitMediaPanel';
import { apiErrorMessage } from '@/lib/api-error-message';

type StageToolOption = 'create_proposal' | 'post_share_need' | 'create_agreement';

export default function LiveMeetingRoom({ standaloneMedia = false }: { standaloneMedia?: boolean }) {
  const [, paramsMain] = useRoute('/meetings/:eventId');
  const [, paramsMedia] = useRoute('/meetings/:eventId/media');
  const eventId = paramsMain?.eventId ?? paramsMedia?.eventId ?? '';

  const [joinData, setJoinData] = useState<MeetingJoinResponse | null>(null);
  const [utteranceText, setUtteranceText] = useState('');

  // Quick governance action staging form
  const [toolName, setToolName] = useState<StageToolOption>('post_share_need');
  const [actionTitle, setActionTitle] = useState('');
  const [actionBody, setActionBody] = useState('');
  const [shareNeedType, setShareNeedType] = useState<'share' | 'need'>('share');
  const [shareNeedDomain, setShareNeedDomain] = useState('general');

  const joinMeeting = useJoinMeeting(eventId);
  const sessionId = joinData?.session.id ?? null;

  const sessionQuery = useMeetingSession(sessionId);
  const updateSession = useUpdateMeetingSession(sessionId);
  const addSegment = useAddMeetingSegment(sessionId);
  const stageDraft = useStageMeetingDraft(sessionId);
  const confirmDraft = useConfirmMeetingDraft(sessionId);
  const dismissDraft = useDismissMeetingDraft(sessionId);

  useEffect(() => {
    if (!eventId) return;
    joinMeeting.mutate(
      {},
      {
        onSuccess: (res) => setJoinData(res),
      },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId]);

  const activeSession = sessionQuery.data?.session ?? joinData?.session ?? null;
  const segments = sessionQuery.data?.segments ?? [];
  const drafts = sessionQuery.data?.drafts ?? [];
  const eventInfo = joinData?.event ?? null;

  const handleSendSegment = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = utteranceText.trim();
    if (!trimmed || !sessionId) return;
    await addSegment.mutateAsync({ text: trimmed });
    setUtteranceText('');
  };

  const handleStageAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionTitle.trim() || !activeSession) return;

    let mcpArguments: Record<string, unknown> = {};
    let summary = actionTitle.trim();

    if (toolName === 'post_share_need') {
      mcpArguments = {
        domain: shareNeedDomain.trim() || 'general',
        type: shareNeedType,
        title: actionTitle.trim(),
        description: actionBody.trim() || actionTitle.trim(),
      };
      summary = `Post ${shareNeedType}: ${actionTitle.trim()}`;
    } else if (toolName === 'create_proposal') {
      mcpArguments = {
        ecosystem_id: activeSession.ecosystem_id,
        title: actionTitle.trim(),
        proposal_type: 'policy',
        body: actionBody.trim() || actionTitle.trim(),
      };
      summary = `Create proposal: ${actionTitle.trim()}`;
    } else if (toolName === 'create_agreement') {
      mcpArguments = {
        ecosystem_id: activeSession.ecosystem_id,
        title: actionTitle.trim(),
        type: 'circle_agreement',
        text: actionBody.trim() || actionTitle.trim(),
      };
      summary = `Create agreement: ${actionTitle.trim()}`;
    }

    await stageDraft.mutateAsync({
      mcp_tool_name: toolName,
      mcp_arguments: mcpArguments,
      summary,
      source_segment_ids: segments.length > 0 ? [segments[segments.length - 1].id] : [],
    });
    setActionTitle('');
    setActionBody('');
  };

  if (joinMeeting.isPending && !joinData) {
    return (
      <div className="mx-auto max-w-6xl p-6">
        <Card className="border-2 border-strong-border">
          <CardContent className="p-8 text-center text-sm text-muted-foreground">
            Connecting to NEOS Governance Meeting…
          </CardContent>
        </Card>
      </div>
    );
  }

  if (joinMeeting.isError && !joinData) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 p-6">
        <Button asChild variant="outline" size="sm">
          <Link href="/calendar">
            <ArrowLeft className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Back to Calendar
          </Link>
        </Button>
        <Card className="border-2 border-destructive">
          <CardHeader>
            <CardTitle className="text-base">Could not join governance meeting</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            {apiErrorMessage(joinMeeting.error)}
          </CardContent>
        </Card>
      </div>
    );
  }

  if (standaloneMedia && activeSession) {
    return (
      <LiveKitMediaPanel
        eventId={eventId}
        sessionId={sessionId}
        roomName={activeSession.livekit_room_name}
        livekitUrl={joinData?.livekit_url ?? ''}
        token={joinData?.token ?? null}
        mediaMode={joinData?.media_mode ?? 'workspace_only'}
        standalone={true}
      />
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 md:p-6">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-2 border-strong-border bg-card p-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="ghost" size="sm" className="-ml-2 h-8 px-2">
              <Link href="/calendar">
                <ArrowLeft className="mr-1 h-4 w-4" aria-hidden="true" />
                Calendar
              </Link>
            </Button>
            <Badge variant={activeSession?.status === 'live' ? 'success' : 'secondary'}>
              {activeSession?.status === 'live' ? 'Live Session' : 'Ended'}
            </Badge>
            <Badge variant="outline" className="gap-1">
              <Video className="h-3 w-3" aria-hidden="true" />
              {joinData?.media_mode === 'livekit' ? 'LiveKit Connected' : 'Governance Workspace Mode'}
            </Badge>
            <Badge variant="outline" className="gap-1">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              A2A Audited MCP
            </Badge>
          </div>
          <h1 className="text-xl font-bold tracking-tight">
            {eventInfo?.title ?? 'Governance Meeting'}
          </h1>
          {eventInfo?.description && (
            <p className="text-sm text-muted-foreground">{eventInfo.description}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm" data-testid="download-ics-btn">
            <a href={`/api/v1/meet/events/${encodeURIComponent(eventId)}/invite.ics`} download>
              <CalendarPlus className="mr-1.5 h-4 w-4" aria-hidden="true" />
              .ics Invite
            </a>
          </Button>
          <Button
            type="button"
            variant={activeSession?.transcript_enabled ? 'default' : 'outline'}
            size="sm"
            disabled={!activeSession || updateSession.isPending}
            onClick={() =>
              activeSession &&
              updateSession.mutate({ transcript_enabled: !activeSession.transcript_enabled })
            }
            data-testid="toggle-transcript-btn"
          >
            {activeSession?.transcript_enabled ? (
              <>
                <Mic className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Transcript: On
              </>
            ) : (
              <>
                <MicOff className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Transcript: Off
              </>
            )}
          </Button>

          {activeSession?.status === 'live' && (
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={updateSession.isPending}
              onClick={() => updateSession.mutate({ status: 'ended' })}
              data-testid="end-meeting-btn"
            >
              <PhoneOff className="mr-1.5 h-4 w-4" aria-hidden="true" />
              End Meeting
            </Button>
          )}
        </div>
      </div>

      {/* LiveKit Pop-out / Docked Video & Audio Panel */}
      {activeSession && (
        <LiveKitMediaPanel
          eventId={eventId}
          sessionId={sessionId}
          roomName={activeSession.livekit_room_name}
          livekitUrl={joinData?.livekit_url ?? ''}
          token={joinData?.token ?? null}
          mediaMode={joinData?.media_mode ?? 'workspace_only'}
        />
      )}

      {/* Main Split Workspace: Live Transcript (Left) + Tiered Governance Action Cards (Right) */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Transcript Panel */}
        <Card className="border-2 border-strong-border lg:col-span-7">
          <CardHeader className="border-b border-border pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <FileText className="h-4 w-4" aria-hidden="true" />
              Speaker-Attributed Transcript
              <span className="ml-auto text-xs font-normal text-muted-foreground">
                {segments.length} {segments.length === 1 ? 'entry' : 'entries'}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 pt-4">
            <div
              className="max-h-96 space-y-2.5 overflow-y-auto pr-1"
              data-testid="transcript-list"
            >
              {segments.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  {activeSession?.transcript_enabled
                    ? 'No transcript segments yet. Spoken turns from LiveKit or notes logged below appear here.'
                    : 'Transcript persistence is paused for this meeting.'}
                </p>
              ) : (
                segments.map((seg) => (
                  <div
                    key={seg.id}
                    className="rounded border border-border bg-muted/30 p-3 text-sm"
                    data-testid="transcript-segment"
                  >
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="font-semibold">{seg.speaker_name}</span>
                      <span className="text-xs text-muted-foreground">#{seg.sequence_num}</span>
                    </div>
                    <p className="text-foreground">{seg.text}</p>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleSendSegment} className="flex gap-2 border-t border-border pt-3">
              <Input
                value={utteranceText}
                onChange={(e) => setUtteranceText(e.target.value)}
                placeholder={
                  activeSession?.transcript_enabled
                    ? 'Log a spoken statement or governance note…'
                    : 'Enable transcript above to record entries'
                }
                disabled={!activeSession?.transcript_enabled || addSegment.isPending}
                data-testid="transcript-input"
              />
              <Button
                type="submit"
                size="sm"
                disabled={
                  !activeSession?.transcript_enabled ||
                  !utteranceText.trim() ||
                  addSegment.isPending
                }
                data-testid="transcript-submit-btn"
              >
                <Send className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Log
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Governance Actions & A2A MCP Drafts Panel */}
        <div className="space-y-6 lg:col-span-5">
          {/* Staged & Executed Action Cards */}
          <Card className="border-2 border-strong-border">
            <CardHeader className="border-b border-border pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Governance Action Queue
                <Badge variant="secondary" className="ml-auto">
                  {drafts.filter((d) => d.status === 'pending').length} pending
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 pt-4" data-testid="draft-list">
              {drafts.length === 0 ? (
                <p className="py-4 text-center text-sm text-muted-foreground">
                  AI-extracted proposals, agreements, consent positions, and shares/needs appear here for 1-tap confirmation.
                </p>
              ) : (
                drafts.map((draft) => (
                  <div
                    key={draft.id}
                    className="space-y-2 rounded border-2 border-border bg-card p-3"
                    data-testid="action-draft-card"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge variant="outline">{draft.mcp_tool_name}</Badge>
                      <Badge
                        variant={
                          draft.status === 'executed'
                            ? 'success'
                            : draft.status === 'failed'
                              ? 'destructive'
                              : draft.status === 'dismissed'
                                ? 'secondary'
                                : 'default'
                        }
                      >
                        {draft.status}
                      </Badge>
                    </div>
                    <p className="text-sm font-medium">{draft.summary}</p>
                    {draft.error_message && (
                      <p className="text-xs text-destructive">{draft.error_message}</p>
                    )}
                    {draft.status === 'pending' && (
                      <div className="flex items-center gap-2 pt-1">
                        <Button
                          type="button"
                          size="sm"
                          disabled={confirmDraft.isPending}
                          onClick={() => confirmDraft.mutate(draft.id)}
                          data-testid="confirm-draft-btn"
                        >
                          <CheckCircle2 className="mr-1.5 h-4 w-4" aria-hidden="true" />
                          Confirm &amp; Execute
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={dismissDraft.isPending}
                          onClick={() => dismissDraft.mutate(draft.id)}
                          data-testid="dismiss-draft-btn"
                        >
                          <XCircle className="mr-1.5 h-4 w-4" aria-hidden="true" />
                          Dismiss
                        </Button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          {/* Stage New Governance Action Form */}
          <Card className="border-2 border-strong-border">
            <CardHeader className="border-b border-border pb-3">
              <CardTitle className="text-base">Stage Governance Action</CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <form onSubmit={handleStageAction} className="space-y-3">
                <div className="space-y-1">
                  <Label htmlFor="meet-action-tool">Action Type</Label>
                  <Select
                    value={toolName}
                    onValueChange={(v) => setToolName(v as StageToolOption)}
                  >
                    <SelectTrigger id="meet-action-tool" data-testid="stage-tool-select">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="post_share_need">Post Share / Need</SelectItem>
                      <SelectItem value="create_proposal">Create Proposal</SelectItem>
                      <SelectItem value="create_agreement">Create Agreement</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {toolName === 'post_share_need' && (
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label htmlFor="meet-sn-type">Kind</Label>
                      <Select
                        value={shareNeedType}
                        onValueChange={(v) => setShareNeedType(v as 'share' | 'need')}
                      >
                        <SelectTrigger id="meet-sn-type">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="share">Share (Offer)</SelectItem>
                          <SelectItem value="need">Need (Request)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="meet-sn-domain">Domain</Label>
                      <Input
                        id="meet-sn-domain"
                        value={shareNeedDomain}
                        onChange={(e) => setShareNeedDomain(e.target.value)}
                        placeholder="general"
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-1">
                  <Label htmlFor="meet-action-title">Title</Label>
                  <Input
                    id="meet-action-title"
                    value={actionTitle}
                    onChange={(e) => setActionTitle(e.target.value)}
                    placeholder="e.g., Shared Treasury Policy or DevOps Support"
                    data-testid="stage-title-input"
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="meet-action-body">Details</Label>
                  <Textarea
                    id="meet-action-body"
                    rows={3}
                    value={actionBody}
                    onChange={(e) => setActionBody(e.target.value)}
                    placeholder="Summary or terms captured from the discussion…"
                    data-testid="stage-body-input"
                  />
                </div>

                <Button
                  type="submit"
                  size="sm"
                  className="w-full"
                  disabled={!actionTitle.trim() || stageDraft.isPending}
                  data-testid="stage-submit-btn"
                >
                  Stage for 1-Tap Confirm
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
