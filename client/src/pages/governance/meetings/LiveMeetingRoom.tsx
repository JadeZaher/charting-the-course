import { useEffect, useState } from 'react';
import { Link, useRoute } from 'wouter';
import {
  ArrowLeft,
  CalendarPlus,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  Mail,
  Mic,
  MicOff,
  PanelRightClose,
  PanelRightOpen,
  PhoneOff,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Video,
  VideoOff,
  XCircle,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
import { VoiceAgentBar } from '@/components/meetings/VoiceAgentBar';
import { apiFetch } from '@/lib/api-client';
import { apiErrorMessage } from '@/lib/api-error-message';
import { useToast } from '@/hooks/use-toast';

type StageToolOption =
  | 'post_share_need'
  | 'create_proposal'
  | 'transition_proposal'
  | 'create_agreement'
  | 'create_governance_health_audit'
  | 'join_ecosystem';
type DrawerTab = 'transcript' | 'governance';

export default function LiveMeetingRoom({ standaloneMedia = false }: { standaloneMedia?: boolean }) {
  const [, paramsMain] = useRoute('/meetings/:eventId');
  const [, paramsMedia] = useRoute('/meetings/:eventId/media');
  const eventId = paramsMain?.eventId ?? paramsMedia?.eventId ?? '';
  const { toast } = useToast();

  // Pre-join lobby state (standard Google-Meet-style green room)
  const [hasJoined, setHasJoined] = useState(standaloneMedia);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [transcriptOptIn, setTranscriptOptIn] = useState(true);
  const [copiedLink, setCopiedLink] = useState(false);
  const [sendingInvite, setSendingInvite] = useState(false);

  // In-call layout state ("less is more" — collapsible side panel)
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('governance');
  const [showStageForm, setShowStageForm] = useState(false);

  const [joinData, setJoinData] = useState<MeetingJoinResponse | null>(null);
  const [utteranceText, setUtteranceText] = useState('');

  // Quick governance action staging form
  const [toolName, setToolName] = useState<StageToolOption>('post_share_need');
  const [actionTitle, setActionTitle] = useState('');
  const [actionBody, setActionBody] = useState('');
  const [shareNeedType, setShareNeedType] = useState<'share' | 'need'>('share');
  const [shareNeedDomain, setShareNeedDomain] = useState('general');
  const [targetProposalId, setTargetProposalId] = useState('');
  const [actTargetStatus, setActTargetStatus] = useState('consent');

  const joinMeeting = useJoinMeeting(eventId);
  const sessionId = joinData?.session.id ?? null;

  const sessionQuery = useMeetingSession(hasJoined ? sessionId : null);
  const updateSession = useUpdateMeetingSession(sessionId);
  const addSegment = useAddMeetingSegment(sessionId);
  const stageDraft = useStageMeetingDraft(sessionId);
  const confirmDraft = useConfirmMeetingDraft(sessionId);
  const dismissDraft = useDismissMeetingDraft(sessionId);

  // Standalone pop-out media window joins immediately
  useEffect(() => {
    if (!standaloneMedia || !eventId || joinData) return;
    joinMeeting.mutate(
      { transcript_enabled: true },
      { onSuccess: (res) => setJoinData(res) },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [standaloneMedia, eventId]);

  const activeSession = sessionQuery.data?.session ?? joinData?.session ?? null;
  const segments = sessionQuery.data?.segments ?? [];
  const drafts = sessionQuery.data?.drafts ?? [];
  const pendingCount = drafts.filter((d) => d.status === 'pending').length;
  const eventInfo = joinData?.event ?? null;
  const inviteLink =
    typeof window !== 'undefined' ? `${window.location.origin}/meetings/${eventId}` : `/meetings/${eventId}`;

  const handleJoinNow = () => {
    if (!eventId) return;
    joinMeeting.mutate(
      { transcript_enabled: transcriptOptIn },
      {
        onSuccess: (res) => {
          setJoinData(res);
          setHasJoined(true);
        },
      },
    );
  };

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopiedLink(true);
      toast({ title: 'Invite link copied', description: inviteLink });
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      toast({ title: 'Invite link', description: inviteLink });
    }
  };

  const handleEmailInvite = async () => {
    if (!eventId) return;
    setSendingInvite(true);
    try {
      const res = await apiFetch<{ invite: { status: string; recipient_count: number } }>(
        `/api/v1/meet/events/${encodeURIComponent(eventId)}/send-invite`,
        { method: 'POST' },
      );
      toast({
        title: 'Calendar invite processed',
        description: `Status: ${res.invite.status} (${res.invite.recipient_count} verified recipient${res.invite.recipient_count === 1 ? '' : 's'}).`,
      });
    } catch (err) {
      toast({
        title: 'Could not send invite',
        description: apiErrorMessage(err),
        variant: 'destructive',
      });
    } finally {
      setSendingInvite(false);
    }
  };

  const handleSendSegment = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = utteranceText.trim();
    if (!trimmed || !sessionId) return;
    await addSegment.mutateAsync({ text: trimmed });
    setUtteranceText('');
  };

  const handleStageAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSession) return;
    if (toolName !== 'join_ecosystem' && toolName !== 'transition_proposal' && !actionTitle.trim()) return;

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
        type: 'policy',
        proposed_change: actionBody.trim() || actionTitle.trim(),
      };
      summary = `Create proposal: ${actionTitle.trim()}`;
    } else if (toolName === 'transition_proposal') {
      if (!targetProposalId.trim()) return;
      mcpArguments = {
        proposal_id: targetProposalId.trim(),
        status: actTargetStatus,
        note: actionBody.trim() || `Moved to ${actTargetStatus} during live governance meeting`,
      };
      summary = `Move proposal ${targetProposalId.trim()} -> ${actTargetStatus}`;
    } else if (toolName === 'create_agreement') {
      mcpArguments = {
        ecosystem_id: activeSession.ecosystem_id,
        title: actionTitle.trim(),
        type: 'circle_agreement',
        text: actionBody.trim() || actionTitle.trim(),
      };
      summary = `Create agreement: ${actionTitle.trim()}`;
    } else if (toolName === 'create_governance_health_audit') {
      mcpArguments = {
        ecosystem_id: activeSession.ecosystem_id,
        audit_scope: actionTitle.trim(),
        findings: actionBody.trim() || actionTitle.trim(),
        overall_health: 'healthy',
      };
      summary = `Run governance health audit: ${actionTitle.trim()}`;
    } else if (toolName === 'join_ecosystem') {
      mcpArguments = {
        ecosystem_id: activeSession.ecosystem_id,
      };
      summary = 'Join ecosystem via onboarding meeting';
    }

    await stageDraft.mutateAsync({
      mcp_tool_name: toolName,
      mcp_arguments: mcpArguments,
      summary,
      source_segment_ids: segments.length > 0 ? [segments[segments.length - 1].id] : [],
    });
    setActionTitle('');
    setActionBody('');
    setTargetProposalId('');
    setShowStageForm(false);
  };

  // Standalone pop-out media window
  if (standaloneMedia) {
    if (!activeSession) {
      return (
        <div className="flex h-screen items-center justify-center bg-background text-sm text-muted-foreground">
          Connecting to LiveKit…
        </div>
      );
    }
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

  // 1. Pre-Join Lobby ("Ready to join?" — clean, standard GMeet-like flow)
  if (!hasJoined) {
    return (
      <div className="mx-auto flex min-h-[calc(100vh-8rem)] max-w-4xl flex-col justify-center p-4 md:p-8">
        <div className="mb-4">
          <Button asChild variant="ghost" size="sm" className="-ml-2">
            <Link href="/calendar">
              <ArrowLeft className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Back to Calendar
            </Link>
          </Button>
        </div>

        <Card className="border-2 border-strong-border bg-card" data-testid="prejoin-lobby">
          <CardContent className="grid gap-8 p-6 md:grid-cols-12 md:p-8">
            {/* Left: Camera/Audio Preview Tile */}
            <div className="flex flex-col justify-between rounded-sm border-2 border-border bg-muted/40 p-6 md:col-span-7">
              <div className="flex items-center justify-between">
                <Badge variant="outline" className="gap-1">
                  <Video className="h-3 w-3" aria-hidden="true" />
                  LiveKit Room
                </Badge>
                <Badge variant="outline" className="gap-1">
                  <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                  A2A Audited
                </Badge>
              </div>

              <div className="my-10 flex flex-col items-center justify-center text-center">
                <div className="mb-3 flex h-16 w-16 items-center justify-center rounded-full border-2 border-strong-border bg-background">
                  {camOn ? (
                    <Video className="h-7 w-7 text-foreground" aria-hidden="true" />
                  ) : (
                    <VideoOff className="h-7 w-7 text-muted-foreground" aria-hidden="true" />
                  )}
                </div>
                <p className="text-sm font-medium">
                  {camOn ? 'Camera ready' : 'Camera off'} · {micOn ? 'Mic ready' : 'Mic muted'}
                </p>
              </div>

              <div className="flex items-center justify-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={micOn ? 'outline' : 'destructive'}
                  onClick={() => setMicOn((v) => !v)}
                  data-testid="prejoin-mic-btn"
                >
                  {micOn ? <Mic className="mr-1.5 h-4 w-4" /> : <MicOff className="mr-1.5 h-4 w-4" />}
                  {micOn ? 'Mic On' : 'Muted'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={camOn ? 'outline' : 'destructive'}
                  onClick={() => setCamOn((v) => !v)}
                  data-testid="prejoin-cam-btn"
                >
                  {camOn ? <Video className="mr-1.5 h-4 w-4" /> : <VideoOff className="mr-1.5 h-4 w-4" />}
                  {camOn ? 'Cam On' : 'Cam Off'}
                </Button>
              </div>
            </div>

            {/* Right: Ready to Join Controls */}
            <div className="flex flex-col justify-between space-y-6 md:col-span-5">
              <div className="space-y-2">
                <h1 className="text-2xl font-bold tracking-tight">Ready to join?</h1>
                <p className="text-sm text-muted-foreground">
                  Speaker-attributed transcript and governance actions will be emailed to participants when the meeting ends.
                </p>
              </div>

              <div className="space-y-3">
                <label className="flex cursor-pointer items-center justify-between rounded border border-border p-3 text-xs">
                  <span className="font-medium">Record meeting transcript</span>
                  <input
                    type="checkbox"
                    checked={transcriptOptIn}
                    onChange={(e) => setTranscriptOptIn(e.target.checked)}
                    className="h-4 w-4 accent-primary"
                    data-testid="prejoin-transcript-checkbox"
                  />
                </label>

                {joinMeeting.isError && (
                  <p className="text-xs text-destructive">{apiErrorMessage(joinMeeting.error)}</p>
                )}

                <Button
                  type="button"
                  size="lg"
                  className="w-full"
                  disabled={joinMeeting.isPending}
                  onClick={handleJoinNow}
                  data-testid="prejoin-join-now-btn"
                >
                  {joinMeeting.isPending ? 'Joining…' : 'Join now'}
                </Button>
              </div>

              <div className="space-y-2 border-t border-border pt-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Invite others
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="flex-1"
                    onClick={handleCopyInvite}
                    data-testid="copy-invite-link-btn"
                  >
                    {copiedLink ? <Check className="mr-1.5 h-3.5 w-3.5" /> : <Copy className="mr-1.5 h-3.5 w-3.5" />}
                    {copiedLink ? 'Copied' : 'Copy link'}
                  </Button>
                  <Button asChild size="sm" variant="outline" data-testid="download-ics-btn">
                    <a href={`/api/v1/meet/events/${encodeURIComponent(eventId)}/invite.ics`} download>
                      <CalendarPlus className="mr-1.5 h-3.5 w-3.5" />
                      .ics
                    </a>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={sendingInvite}
                    onClick={handleEmailInvite}
                    data-testid="email-invite-btn"
                  >
                    <Mail className="mr-1.5 h-3.5 w-3.5" />
                    Email
                  </Button>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // 2. In-Call View ("less is more" — clean video stage + collapsible right side panel)
  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-4 p-4">
      {/* Slim Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
        <div className="flex min-w-0 items-center gap-2">
          <Button asChild variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label="Back to Calendar">
            <Link href="/calendar">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <h1 className="truncate text-base font-bold">{eventInfo?.title ?? 'Governance Meeting'}</h1>
          <Badge variant={activeSession?.status === 'live' ? 'success' : 'secondary'}>
            {activeSession?.status === 'live' ? 'Live' : 'Ended'}
          </Badge>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button type="button" size="sm" variant="outline" onClick={handleCopyInvite} data-testid="copy-invite-link-btn">
            {copiedLink ? <Check className="mr-1 h-3.5 w-3.5" /> : <Copy className="mr-1 h-3.5 w-3.5" />}
            {copiedLink ? 'Copied' : 'Invite'}
          </Button>

          <Button asChild size="sm" variant="outline" data-testid="download-ics-btn">
            <a href={`/api/v1/meet/events/${encodeURIComponent(eventId)}/invite.ics`} download>
              <CalendarPlus className="mr-1 h-3.5 w-3.5" />
              .ics
            </a>
          </Button>

          <Button
            type="button"
            size="sm"
            variant={activeSession?.transcript_enabled ? 'outline' : 'secondary'}
            disabled={!activeSession || updateSession.isPending}
            onClick={() =>
              activeSession &&
              updateSession.mutate({ transcript_enabled: !activeSession.transcript_enabled })
            }
            data-testid="toggle-transcript-btn"
          >
            {activeSession?.transcript_enabled ? (
              <>
                <Mic className="mr-1 h-3.5 w-3.5" />
                Transcript: On
              </>
            ) : (
              <>
                <MicOff className="mr-1 h-3.5 w-3.5" />
                Transcript: Off
              </>
            )}
          </Button>

          <Button
            type="button"
            size="sm"
            variant={drawerOpen ? 'default' : 'outline'}
            onClick={() => setDrawerOpen((v) => !v)}
            data-testid="toggle-sidepanel-btn"
          >
            {drawerOpen ? (
              <PanelRightClose className="mr-1 h-3.5 w-3.5" />
            ) : (
              <PanelRightOpen className="mr-1 h-3.5 w-3.5" />
            )}
            Governance
            {pendingCount > 0 && (
              <Badge variant="secondary" className="ml-1.5 h-4 px-1 text-[10px]">
                {pendingCount}
              </Badge>
            )}
          </Button>

          {activeSession?.status === 'live' && (
            <Button
              type="button"
              size="sm"
              variant="destructive"
              disabled={updateSession.isPending}
              onClick={() => updateSession.mutate({ status: 'ended' })}
              data-testid="end-meeting-btn"
            >
              <PhoneOff className="mr-1 h-3.5 w-3.5" />
              End
            </Button>
          )}
        </div>
      </div>

      {/* Main Stage + Optional Collapsible Right Side Panel */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className={drawerOpen ? 'space-y-3 lg:col-span-7' : 'space-y-3 lg:col-span-12'}>
          {activeSession && (
            <>
              <LiveKitMediaPanel
                eventId={eventId}
                sessionId={sessionId}
                roomName={activeSession.livekit_room_name}
                livekitUrl={joinData?.livekit_url ?? ''}
                token={joinData?.token ?? null}
                mediaMode={joinData?.media_mode ?? 'workspace_only'}
              />
              <VoiceAgentBar
                sessionId={sessionId}
                disabled={activeSession.status !== 'live'}
                onDraftsCreated={() => {
                  setDrawerOpen(true);
                  setDrawerTab('governance');
                }}
              />
            </>
          )}
        </div>

        {drawerOpen && (
          <Card
            className="flex flex-col border-2 border-strong-border bg-card lg:col-span-5"
            data-testid="meeting-sidepanel"
          >
            {/* Clean 2-tab switcher inside the side panel */}
            <div className="flex items-center border-b border-border p-2 gap-1">
              <Button
                type="button"
                size="sm"
                variant={drawerTab === 'transcript' ? 'default' : 'ghost'}
                className="flex-1 text-xs"
                onClick={() => setDrawerTab('transcript')}
                data-testid="tab-transcript-btn"
              >
                <FileText className="mr-1.5 h-3.5 w-3.5" />
                Transcript ({segments.length})
              </Button>
              <Button
                type="button"
                size="sm"
                variant={drawerTab === 'governance' ? 'default' : 'ghost'}
                className="flex-1 text-xs"
                onClick={() => setDrawerTab('governance')}
                data-testid="tab-governance-btn"
              >
                <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                Actions ({pendingCount})
              </Button>
            </div>

            <CardContent className="flex flex-1 flex-col gap-3 p-3">
              {drawerTab === 'transcript' ? (
                <>
                  <div className="max-h-96 flex-1 space-y-2 overflow-y-auto pr-1" data-testid="transcript-list">
                    {segments.length === 0 ? (
                      <p className="py-10 text-center text-xs text-muted-foreground">
                        {activeSession?.transcript_enabled
                          ? 'No transcript entries yet.'
                          : 'Transcript recording is paused.'}
                      </p>
                    ) : (
                      segments.map((seg) => (
                        <div
                          key={seg.id}
                          className="rounded border border-border bg-muted/30 p-2.5 text-xs"
                          data-testid="transcript-segment"
                        >
                          <div className="mb-0.5 flex items-center justify-between">
                            <span className="font-semibold">{seg.speaker_name}</span>
                            <span className="text-[11px] text-muted-foreground">#{seg.sequence_num}</span>
                          </div>
                          <p className="text-foreground">{seg.text}</p>
                        </div>
                      ))
                    )}
                  </div>

                  <form onSubmit={handleSendSegment} className="flex gap-1.5 border-t border-border pt-2">
                    <Input
                      className="h-8 text-xs"
                      value={utteranceText}
                      onChange={(e) => setUtteranceText(e.target.value)}
                      placeholder={
                        activeSession?.transcript_enabled
                          ? 'Log a note or spoken statement…'
                          : 'Enable transcript to record'
                      }
                      disabled={!activeSession?.transcript_enabled || addSegment.isPending}
                      data-testid="transcript-input"
                    />
                    <Button
                      type="submit"
                      size="sm"
                      className="h-8 px-2.5"
                      disabled={!activeSession?.transcript_enabled || !utteranceText.trim() || addSegment.isPending}
                      data-testid="transcript-submit-btn"
                    >
                      <Send className="h-3.5 w-3.5" />
                    </Button>
                  </form>
                </>
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-muted-foreground">
                      A2A Audited Queue
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 px-2 text-xs"
                      onClick={() => setShowStageForm((v) => !v)}
                      data-testid="toggle-stage-form-btn"
                    >
                      <Plus className="mr-1 h-3.5 w-3.5" />
                      {showStageForm ? 'Close' : 'New Action'}
                    </Button>
                  </div>

                  {showStageForm && (
                    <form
                      onSubmit={handleStageAction}
                      className="space-y-2 rounded border border-border bg-muted/30 p-2.5"
                      data-testid="stage-action-form"
                    >
                      <Select value={toolName} onValueChange={(v) => setToolName(v as StageToolOption)}>
                        <SelectTrigger className="h-8 text-xs" data-testid="stage-tool-select">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="post_share_need">Post Share / Need</SelectItem>
                          <SelectItem value="create_proposal">Create Proposal</SelectItem>
                          <SelectItem value="transition_proposal">Move ACT Decision</SelectItem>
                          <SelectItem value="create_agreement">Draft Agreement</SelectItem>
                          <SelectItem value="create_governance_health_audit">Run Governance Audit</SelectItem>
                          <SelectItem value="join_ecosystem">Join Ecosystem (Onboard)</SelectItem>
                        </SelectContent>
                      </Select>

                      {toolName === 'transition_proposal' && (
                        <div className="grid grid-cols-2 gap-1.5">
                          <Input
                            className="h-8 text-xs"
                            value={targetProposalId}
                            onChange={(e) => setTargetProposalId(e.target.value)}
                            placeholder="Proposal ID (e.g. PROP-1)"
                          />
                          <Select value={actTargetStatus} onValueChange={setActTargetStatus}>
                            <SelectTrigger className="h-8 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="advice">Advice</SelectItem>
                              <SelectItem value="consent">Consent</SelectItem>
                              <SelectItem value="test">Test</SelectItem>
                              <SelectItem value="ratified">Ratified</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      )}

                      {toolName === 'post_share_need' && (
                        <div className="grid grid-cols-2 gap-1.5">
                          <Select value={shareNeedType} onValueChange={(v) => setShareNeedType(v as 'share' | 'need')}>
                            <SelectTrigger className="h-8 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="share">Share</SelectItem>
                              <SelectItem value="need">Need</SelectItem>
                            </SelectContent>
                          </Select>
                          <Input
                            className="h-8 text-xs"
                            value={shareNeedDomain}
                            onChange={(e) => setShareNeedDomain(e.target.value)}
                            placeholder="general"
                          />
                        </div>
                      )}

                      {toolName !== 'join_ecosystem' && toolName !== 'transition_proposal' && (
                        <div className="space-y-1">
                          <Label className="sr-only" htmlFor="meet-action-title">Title</Label>
                          <Input
                            id="meet-action-title"
                            className="h-8 text-xs"
                            value={actionTitle}
                            onChange={(e) => setActionTitle(e.target.value)}
                            placeholder={
                              toolName === 'create_governance_health_audit'
                                ? 'Audit scope (e.g., Q4 Consent & Capture Risk)…'
                                : 'Action title…'
                            }
                            data-testid="stage-title-input"
                          />
                        </div>
                      )}

                      {toolName !== 'join_ecosystem' && (
                        <Textarea
                          rows={2}
                          className="text-xs"
                          value={actionBody}
                          onChange={(e) => setActionBody(e.target.value)}
                          placeholder={
                            toolName === 'create_governance_health_audit'
                              ? 'Audit findings & recommendations…'
                              : toolName === 'transition_proposal'
                                ? 'Rationale for ACT status move…'
                                : 'Brief details…'
                          }
                          data-testid="stage-body-input"
                        />
                      )}

                      <Button
                        type="submit"
                        size="sm"
                        className="h-8 w-full text-xs"
                        disabled={
                          stageDraft.isPending ||
                          (toolName === 'transition_proposal'
                            ? !targetProposalId.trim()
                            : toolName !== 'join_ecosystem' && !actionTitle.trim())
                        }
                        data-testid="stage-submit-btn"
                      >
                        Stage for 1-Tap Confirm
                      </Button>
                    </form>
                  )}

                  <div className="max-h-96 flex-1 space-y-2 overflow-y-auto pr-1" data-testid="draft-list">
                    {drafts.length === 0 ? (
                      <p className="py-10 text-center text-xs text-muted-foreground">
                        No governance actions yet. AI-extracted or staged actions appear here.
                      </p>
                    ) : (
                      drafts.map((draft) => (
                        <div
                          key={draft.id}
                          className="space-y-2 rounded border border-border bg-background p-2.5 text-xs"
                          data-testid="action-draft-card"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <Badge variant="outline" className="text-[10px]">
                              {draft.mcp_tool_name}
                            </Badge>
                            <Badge
                              className="text-[10px]"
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
                          <p className="font-medium">{draft.summary}</p>
                          {draft.error_message && (
                            <p className="text-[11px] text-destructive">{draft.error_message}</p>
                          )}
                          {draft.status === 'pending' && (
                            <div className="flex items-center gap-1.5 pt-0.5">
                              <Button
                                type="button"
                                size="sm"
                                className="h-7 px-2 text-xs"
                                disabled={confirmDraft.isPending}
                                onClick={() => confirmDraft.mutate(draft.id)}
                                data-testid="confirm-draft-btn"
                              >
                                <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                                Confirm
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 text-xs"
                                disabled={dismissDraft.isPending}
                                onClick={() => dismissDraft.mutate(draft.id)}
                                data-testid="dismiss-draft-btn"
                              >
                                <XCircle className="mr-1 h-3.5 w-3.5" />
                                Dismiss
                              </Button>
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
