import { useEffect, useState } from 'react';
import { ExternalLink, Maximize2, Minimize2, PictureInPicture2, Video } from 'lucide-react';
import { LiveKitRoom, VideoConference, useRoomContext } from '@livekit/components-react';
import '@livekit/components-styles';
import { RoomEvent } from 'livekit-client';
import { useQueryClient } from '@tanstack/react-query';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface LiveKitMediaPanelProps {
  eventId: string;
  sessionId: string | null;
  roomName: string;
  livekitUrl: string;
  token: string | null;
  mediaMode: 'livekit' | 'workspace_only';
  standalone?: boolean;
}

function LiveKitDataChannelBridge({ sessionId }: { sessionId: string | null }) {
  const room = useRoomContext();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!room || !sessionId) return;
    const onData = (payload: Uint8Array) => {
      try {
        const msg = JSON.parse(new TextDecoder().decode(payload));
        if (msg?.type === 'transcript_segment' || msg?.type === 'meeting_action_draft') {
          queryClient.invalidateQueries({ queryKey: ['meet', 'session', sessionId] });
        }
      } catch {
        // Ignore non-JSON data channel packets
      }
    };
    room.on(RoomEvent.DataReceived, onData);
    return () => {
      room.off(RoomEvent.DataReceived, onData);
    };
  }, [room, sessionId, queryClient]);

  return null;
}

export function LiveKitMediaPanel({
  eventId,
  sessionId,
  roomName,
  livekitUrl,
  token,
  mediaMode,
  standalone = false,
}: LiveKitMediaPanelProps) {
  const [floating, setFloating] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const effectiveUrl = livekitUrl || 'wss://neos-25pkcq7u.livekit.cloud';
  const isConnectedMedia = mediaMode === 'livekit' && !!token && !!effectiveUrl;

  const handleOpenPopupWindow = () => {
    if (typeof window === 'undefined') return;
    window.open(
      `/meetings/${encodeURIComponent(eventId)}/media`,
      `neos-livekit-${eventId}`,
      'width=1024,height=680,noopener,noreferrer',
    );
  };

  const containerClass = standalone
    ? 'h-screen w-screen bg-background p-3 flex flex-col'
    : floating
      ? 'fixed bottom-4 right-4 z-50 w-[440px] max-w-[calc(100vw-2rem)] shadow-2xl border-2 border-strong-border bg-card'
      : 'border-2 border-strong-border bg-card';

  return (
    <Card
      className={containerClass}
      data-testid={floating ? 'livekit-popout-drawer' : 'livekit-media-panel'}
    >
      <CardHeader className="flex flex-row items-center justify-between space-y-0 border-b border-border py-2.5 px-4">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
          <Video className="h-4 w-4" aria-hidden="true" />
          LiveKit Room
          <Badge variant={isConnectedMedia ? 'success' : 'outline'} className="text-[11px]">
            {isConnectedMedia ? 'Connected' : 'Ready'}
          </Badge>
        </CardTitle>

        {!standalone && (
          <div className="flex items-center gap-1">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 px-2 text-xs"
              onClick={() => {
                setFloating((prev) => !prev);
                setCollapsed(false);
              }}
              data-testid="toggle-float-livekit-btn"
            >
              <PictureInPicture2 className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
              {floating ? 'Dock' : 'Float Panel'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 px-2 text-xs"
              onClick={handleOpenPopupWindow}
              data-testid="popout-livekit-btn"
            >
              <ExternalLink className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
              Pop Out
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-7 w-7"
              onClick={() => setCollapsed((prev) => !prev)}
              aria-label={collapsed ? 'Expand LiveKit panel' : 'Collapse LiveKit panel'}
            >
              {collapsed ? <Maximize2 className="h-3.5 w-3.5" /> : <Minimize2 className="h-3.5 w-3.5" />}
            </Button>
          </div>
        )}
      </CardHeader>

      {!collapsed && (
        <CardContent className={standalone ? 'flex-1 p-0 overflow-hidden' : 'p-0'}>
          {isConnectedMedia ? (
            <div className={standalone ? 'h-full w-full' : floating ? 'h-[320px] w-full' : 'h-[420px] w-full'}>
              <LiveKitRoom
                serverUrl={effectiveUrl}
                token={token!}
                connect={true}
                video={true}
                audio={true}
                data-lk-theme="default"
                className="h-full w-full"
              >
                <LiveKitDataChannelBridge sessionId={sessionId} />
                <VideoConference />
              </LiveKitRoom>
            </div>
          ) : (
            <div className="flex min-h-[340px] flex-col items-center justify-center gap-3 bg-muted/20 p-8 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-strong-border bg-background">
                <Video className="h-6 w-6 text-foreground" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">LiveKit Room Ready</p>
                <p className="font-mono text-xs text-muted-foreground">{roomName}</p>
              </div>
              <p className="max-w-sm text-xs text-muted-foreground">
                Open the <span className="font-semibold text-foreground">LiveKit</span> header panel to add your API key &amp; secret for live audio/video.
              </p>
            </div>
          )}
        </CardContent>
      )}
    </Card>
  );
}
