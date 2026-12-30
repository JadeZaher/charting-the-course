import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api-client';
import { useToast } from '@/hooks/use-toast';
import { apiErrorMessage } from '@/lib/api-error-message';

export interface MeetingSessionItem {
  id: string;
  event_id: string;
  ecosystem_id: string;
  livekit_room_name: string;
  status: 'live' | 'ended';
  transcript_enabled: boolean;
  execution_mode: string;
  started_by_user_id: string | null;
  started_at: string | null;
  ended_at: string | null;
}

export interface MeetingEventSummary {
  id: string;
  title: string;
  description: string | null;
  ecosystem_id: string;
  event_type: string;
  is_join_event?: boolean;
  is_onboarding_guest?: boolean;
  start_at: string | null;
  end_at: string | null;
  linked_record_kind: string | null;
  linked_record_id: string | null;
}

export interface MeetingJoinResponse {
  livekit_url: string;
  token: string | null;
  media_mode: 'livekit' | 'workspace_only';
  event: MeetingEventSummary;
  session: MeetingSessionItem;
}

export interface MeetingTranscriptSegmentItem {
  id: string;
  meeting_session_id: string;
  sequence_num: number;
  user_id: string | null;
  member_id: string | null;
  speaker_name: string;
  text: string;
  started_ms: number | null;
  ended_ms: number | null;
  created_at: string | null;
}

export interface MeetingActionDraftItem {
  id: string;
  meeting_session_id: string;
  ecosystem_id: string;
  target_user_id: string;
  target_member_id: string | null;
  tier: 'auto_log' | 'confirm_required';
  mcp_tool_name: string;
  mcp_arguments: Record<string, unknown>;
  summary: string;
  source_segment_ids: string[];
  status: 'pending' | 'executed' | 'dismissed' | 'failed';
  result_payload: Record<string, unknown> | null;
  error_message: string | null;
  confirmed_by_user_id: string | null;
  executed_at: string | null;
  created_at: string | null;
}

export interface MeetingSessionDetailResponse {
  session: MeetingSessionItem;
  segments: MeetingTranscriptSegmentItem[];
  drafts: MeetingActionDraftItem[];
}

export function useJoinMeeting(eventId: string) {
  return useMutation({
    mutationFn: (payload: { transcript_enabled?: boolean } = {}) =>
      apiFetch<MeetingJoinResponse>(`/api/v1/meet/events/${encodeURIComponent(eventId)}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }),
  });
}

export function useMeetingSession(sessionId: string | null) {
  return useQuery({
    queryKey: ['meet', 'session', sessionId],
    queryFn: () =>
      apiFetch<MeetingSessionDetailResponse>(
        `/api/v1/meet/sessions/${encodeURIComponent(sessionId!)}`,
      ),
    enabled: !!sessionId,
    refetchInterval: 4000,
  });
}

export function useUpdateMeetingSession(sessionId: string | null) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: (payload: { transcript_enabled?: boolean; status?: 'ended' }) =>
      apiFetch<{ session: MeetingSessionItem; recap_email?: { status: string; recipient_count: number; action_count?: number; segment_count?: number } | null }>(
        `/api/v1/meet/sessions/${encodeURIComponent(sessionId!)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
      ),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['meet', 'session', sessionId] });
      queryClient.invalidateQueries({ queryKey: ['meet', 'live-config'] });
      if (res.recap_email) {
        toast({
          title: 'Meeting ended & recap prepared',
          description: `Transcript (${res.recap_email.segment_count ?? 0}) & governance actions (${res.recap_email.action_count ?? 0}) recap: ${res.recap_email.status}.`,
        });
      }
    },
    onError: (err) => {
      toast({
        title: 'Could not update meeting',
        description: apiErrorMessage(err),
        variant: 'destructive',
      });
    },
  });
}

export function useAddMeetingSegment(sessionId: string | null) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: (payload: { text: string }) =>
      apiFetch<{ persisted: boolean; segment?: MeetingTranscriptSegmentItem }>(
        `/api/v1/meet/sessions/${encodeURIComponent(sessionId!)}/segments`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['meet', 'session', sessionId] });
    },
    onError: (err) => {
      toast({
        title: 'Could not record transcript entry',
        description: apiErrorMessage(err),
        variant: 'destructive',
      });
    },
  });
}

export function useStageMeetingDraft(sessionId: string | null) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: (payload: {
      mcp_tool_name: string;
      mcp_arguments: Record<string, unknown>;
      summary: string;
      source_segment_ids?: string[];
    }) =>
      apiFetch<{ draft: MeetingActionDraftItem }>(
        `/api/v1/meet/sessions/${encodeURIComponent(sessionId!)}/drafts`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
      ),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['meet', 'session', sessionId] });
      toast({
        title: res.draft.status === 'executed' ? 'Action auto-logged via MCP' : 'Governance draft staged',
        description: res.draft.summary,
      });
    },
    onError: (err) => {
      toast({
        title: 'Could not stage governance action',
        description: apiErrorMessage(err),
        variant: 'destructive',
      });
    },
  });
}

export function useConfirmMeetingDraft(sessionId: string | null) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: (draftId: string) =>
      apiFetch<{ draft: MeetingActionDraftItem }>(
        `/api/v1/meet/drafts/${encodeURIComponent(draftId)}/confirm`,
        { method: 'POST' },
      ),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['meet', 'session', sessionId] });
      toast({
        title: 'Governance action executed',
        description: `${res.draft.mcp_tool_name} audited and committed via A2A/MCP.`,
      });
    },
    onError: (err) => {
      queryClient.invalidateQueries({ queryKey: ['meet', 'session', sessionId] });
      toast({
        title: 'Action execution failed',
        description: apiErrorMessage(err),
        variant: 'destructive',
      });
    },
  });
}

export function useDismissMeetingDraft(sessionId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (draftId: string) =>
      apiFetch<{ draft: MeetingActionDraftItem }>(
        `/api/v1/meet/drafts/${encodeURIComponent(draftId)}/dismiss`,
        { method: 'POST' },
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['meet', 'session', sessionId] });
    },
  });
}

export function useVoiceCommand(sessionId: string | null) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: (payload: { text: string }) =>
      apiFetch<{
        segment: MeetingTranscriptSegmentItem | null;
        drafts: MeetingActionDraftItem[];
        agent_reply: string;
      }>(`/api/v1/meet/sessions/${encodeURIComponent(sessionId!)}/voice-command`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['meet', 'session', sessionId] });
    },
    onError: (err) => {
      toast({
        title: 'Voice command failed',
        description: apiErrorMessage(err),
        variant: 'destructive',
      });
    },
  });
}
