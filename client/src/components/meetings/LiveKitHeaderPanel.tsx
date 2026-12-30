import { useEffect, useState } from 'react';
import { Link } from 'wouter';
import { Calendar, Check, ExternalLink, KeyRound, Radio, Video } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { apiFetch } from '@/lib/api-client';
import { useToast } from '@/hooks/use-toast';
import { apiErrorMessage } from '@/lib/api-error-message';

interface LiveConfigResponse {
  livekit_url: string;
  has_livekit_keys: boolean;
  api_key_preview?: string;
  can_configure?: boolean;
  media_mode: 'livekit' | 'workspace_only';
  provider: 'livekit';
  active_sessions: Array<{
    session_id: string;
    event_id: string;
    title: string;
    ecosystem_id: string;
    livekit_room_name: string;
    started_at: string | null;
  }>;
}

export function LiveKitHeaderPanel() {
  const [open, setOpen] = useState(false);
  const [showEnvForm, setShowEnvForm] = useState(false);
  const [urlInput, setUrlInput] = useState('wss://neos-25pkcq7u.livekit.cloud');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [apiSecretInput, setApiSecretInput] = useState('');
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const liveConfig = useQuery({
    queryKey: ['meet', 'live-config'],
    queryFn: () => apiFetch<LiveConfigResponse>('/api/v1/meet/live-config'),
    refetchInterval: 15_000,
  });

  const data = liveConfig.data;
  const activeCount = data?.active_sessions?.length ?? 0;
  const livekitUrl = data?.livekit_url || 'wss://neos-25pkcq7u.livekit.cloud';

  useEffect(() => {
    if (data?.livekit_url) {
      setUrlInput(data.livekit_url);
    }
  }, [data?.livekit_url]);

  const saveConfig = useMutation({
    mutationFn: (payload: { livekit_url: string; api_key: string; api_secret: string }) =>
      apiFetch('/api/v1/meet/live-config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setApiKeyInput('');
      setApiSecretInput('');
      queryClient.invalidateQueries({ queryKey: ['meet', 'live-config'] });
      toast({
        title: 'LiveKit credentials saved',
        description: 'LiveKit rooms will now mint live audio/video tokens.',
      });
    },
    onError: (err) => {
      toast({
        title: 'Could not save LiveKit config',
        description: apiErrorMessage(err),
        variant: 'destructive',
      });
    },
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    saveConfig.mutate({
      livekit_url: urlInput.trim(),
      api_key: apiKeyInput.trim(),
      api_secret: apiSecretInput.trim(),
    });
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-9 gap-1.5"
          data-testid="header-livekit-trigger"
        >
          <Video className="h-4 w-4" aria-hidden="true" />
          <span className="hidden md:inline">LiveKit</span>
          {activeCount > 0 && (
            <Badge variant="success" className="h-5 px-1.5 text-[11px]">
              {activeCount}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-80 border-2 border-strong-border bg-background p-4 shadow-2xl"
        data-testid="header-livekit-panel"
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-border pb-2">
            <div className="flex items-center gap-1.5">
              <Radio className="h-4 w-4 text-primary" aria-hidden="true" />
              <span className="text-sm font-bold">LiveKit</span>
            </div>
            <Badge variant={data?.has_livekit_keys ? 'success' : 'outline'} className="text-[11px]">
              {data?.has_livekit_keys ? 'Connected' : 'Setup Needed'}
            </Badge>
          </div>

          <div className="flex items-center justify-between gap-2 rounded border border-border bg-muted/40 px-2.5 py-2 text-xs">
            <div className="min-w-0">
              <p className="truncate font-mono text-[11px] text-foreground" data-testid="header-livekit-url">
                {livekitUrl}
              </p>
              {data?.api_key_preview && (
                <p className="font-mono text-[10px] text-muted-foreground">Key: {data.api_key_preview}</p>
              )}
            </div>
            {data?.can_configure && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 shrink-0 px-2 text-[11px]"
                onClick={() => setShowEnvForm((v) => !v)}
                data-testid="toggle-livekit-env-btn"
              >
                <KeyRound className="mr-1 h-3 w-3" aria-hidden="true" />
                {showEnvForm || !data.has_livekit_keys ? 'Hide Env' : 'Env'}
              </Button>
            )}
          </div>

          {data?.can_configure && (showEnvForm || !data.has_livekit_keys) && (
            <form onSubmit={handleSave} className="space-y-2 rounded border border-border bg-background p-2.5">
              <p className="flex items-center gap-1.5 text-xs font-semibold">
                <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                LiveKit Env Credentials
              </p>
              <div className="space-y-1">
                <Label htmlFor="lk-env-url" className="text-[11px]">LIVEKIT_URL</Label>
                <Input
                  id="lk-env-url"
                  className="h-8 font-mono text-xs"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="wss://neos-25pkcq7u.livekit.cloud"
                  data-testid="livekit-url-input"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="lk-env-key" className="text-[11px]">LIVEKIT_API_KEY</Label>
                <Input
                  id="lk-env-key"
                  className="h-8 font-mono text-xs"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder={data.api_key_preview ? `Current: ${data.api_key_preview}` : 'APIxxxxxxxx'}
                  data-testid="livekit-api-key-input"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="lk-env-secret" className="text-[11px]">LIVEKIT_API_SECRET</Label>
                <Input
                  id="lk-env-secret"
                  type="password"
                  className="h-8 font-mono text-xs"
                  value={apiSecretInput}
                  onChange={(e) => setApiSecretInput(e.target.value)}
                  placeholder={data.has_livekit_keys ? '•••••••• (saved)' : 'Enter LiveKit secret'}
                  data-testid="livekit-api-secret-input"
                />
              </div>
              <Button
                type="submit"
                size="sm"
                className="h-8 w-full text-xs"
                disabled={saveConfig.isPending}
                data-testid="save-livekit-config-btn"
              >
                <Check className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                {saveConfig.isPending ? 'Saving…' : 'Save LiveKit Env'}
              </Button>
            </form>
          )}

          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Active Governance Rooms ({activeCount})
            </p>
            {activeCount === 0 ? (
              <p className="text-xs text-muted-foreground">
                No live governance rooms right now. Start one from any Calendar event.
              </p>
            ) : (
              <ul className="space-y-2">
                {data!.active_sessions.map((s) => (
                  <li
                    key={s.session_id}
                    className="flex items-center justify-between gap-2 rounded border border-border p-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{s.title}</p>
                      <p className="truncate font-mono text-[11px] text-muted-foreground">
                        {s.livekit_room_name}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button asChild size="sm" className="h-7 px-2 text-xs" onClick={() => setOpen(false)}>
                        <Link href={`/meetings/${s.event_id}`}>Join</Link>
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="outline"
                        className="h-7 w-7"
                        aria-label={`Pop out ${s.title}`}
                        onClick={() => {
                          window.open(
                            `/meetings/${encodeURIComponent(s.event_id)}/media`,
                            `neos-livekit-${s.event_id}`,
                            'width=1024,height=680,noopener,noreferrer',
                          );
                          setOpen(false);
                        }}
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex items-center justify-between border-t border-border pt-2">
            <Button asChild variant="outline" size="sm" className="w-full text-xs" onClick={() => setOpen(false)}>
              <Link href="/calendar">
                <Calendar className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                Open Governance Calendar
              </Link>
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
