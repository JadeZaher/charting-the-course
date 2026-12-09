import { useState } from 'react';
import { Check, Copy, KeyRound, MessageSquareShare, ShieldCheck, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { QueryState } from '@/components/QueryState';
import { useAuth } from '@/contexts/AuthContext';
import { useEcosystem } from '@/contexts/EcosystemContext';
import { apiErrorMessage } from '@/lib/api-error-message';
import {
  useApproveBridgePendingPost,
  useBridgeConsent,
  useBridgePendingPosts,
  useCreateBridgePairCode,
  useUpdateBridgeConsent,
} from '@/hooks/use-bridge';

export default function BridgeRooms() {
  const { ecosystems } = useAuth();
  const { selected } = useEcosystem();
  const activeEcosystems = ecosystems.filter((e) => e.membership_status === 'active');
  const [chosenEcoId, setChosenEcoId] = useState<string>('');
  const activeEcoId = chosenEcoId || selected?.id || activeEcosystems[0]?.id || '';

  const consentQuery = useBridgeConsent(activeEcoId || undefined);
  const pendingPostsQuery = useBridgePendingPosts();
  const updateConsent = useUpdateBridgeConsent();
  const createPairCode = useCreateBridgePairCode();
  const approvePost = useApproveBridgePendingPost();

  const [pairCodeResult, setPairCodeResult] = useState<{
    pair_code: string;
    room_actor_ref: string;
    expires_at: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const currentLink = consentQuery.data?.items.find((i) => i.ecosystem_id === activeEcoId);
  const allowRoomDrafts = currentLink?.allow_room_drafts ?? false;

  const handleToggleConsent = (checked: boolean) => {
    if (!activeEcoId) return;
    updateConsent.mutate({ ecosystem_id: activeEcoId, allow_room_drafts: checked });
  };

  const handleCreatePairCode = async () => {
    if (!activeEcoId) return;
    try {
      const res = await createPairCode.mutateAsync(activeEcoId);
      setPairCodeResult({
        pair_code: res.pair_code,
        room_actor_ref: res.room_actor_ref,
        expires_at: res.expires_at,
      });
    } catch {
      // Surfaced via createPairCode.error
    }
  };

  const handleCopy = async (value: string) => {
    try {
      await navigator.clipboard?.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Read-only input remains selectable
    }
  };

  return (
    <div className="space-y-6">
      {activeEcosystems.length > 1 && (
        <div className="max-w-xs space-y-1.5">
          <Label htmlFor="bridge-eco-select">Ecosystem</Label>
          <Select value={activeEcoId} onValueChange={setChosenEcoId}>
            <SelectTrigger id="bridge-eco-select">
              <SelectValue placeholder="Select ecosystem" />
            </SelectTrigger>
            <SelectContent>
              {activeEcosystems.map((eco) => (
                <SelectItem key={eco.id} value={eco.id}>{eco.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {!activeEcoId ? (
        <p className="border border-dashed border-border p-6 text-sm text-muted-foreground">
          Join an ecosystem to connect Bridge Rooms.
        </p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="border-2 border-strong-border">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <MessageSquareShare className="h-4 w-4" aria-hidden="true" />
                Room drafts &amp; pairing
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <QueryState query={consentQuery} errorTitle="Could not load bridge settings">
                {() => (
                  <div className="flex items-center justify-between gap-4 border border-border p-3">
                    <div className="space-y-0.5">
                      <Label htmlFor="allow-room-drafts" className="text-sm font-semibold">
                        Allow room drafts
                      </Label>
                      <p className="text-xs text-muted-foreground">
                        Drafts from paired rooms land in quarantine until you open them for advice.
                      </p>
                    </div>
                    <Switch
                      id="allow-room-drafts"
                      checked={allowRoomDrafts}
                      disabled={updateConsent.isPending}
                      onCheckedChange={handleToggleConsent}
                    />
                  </div>
                )}
              </QueryState>

              {updateConsent.error && (
                <p role="alert" className="text-xs text-destructive">{apiErrorMessage(updateConsent.error)}</p>
              )}

              <div className="space-y-3 border-t border-border pt-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold">Zero-PII room pairing</span>
                  {currentLink?.room_actor_ref && (
                    <Badge variant="outline" className="font-mono text-xs">
                      {currentLink.room_actor_ref.slice(0, 12)}…
                    </Badge>
                  )}
                </div>
                <Button
                  type="button"
                  onClick={() => void handleCreatePairCode()}
                  disabled={createPairCode.isPending}
                  data-testid="button-generate-pair-code"
                >
                  <KeyRound className="mr-1.5 h-4 w-4" aria-hidden="true" />
                  {createPairCode.isPending ? 'Generating…' : 'Generate pairing code'}
                </Button>

                {createPairCode.error && (
                  <p role="alert" className="text-xs text-destructive">{apiErrorMessage(createPairCode.error)}</p>
                )}

                {pairCodeResult && (
                  <div className="space-y-2 border-2 border-strong-border bg-muted/40 p-3" data-testid="pair-code-box">
                    <Label htmlFor="bridge-pair-code" className="text-xs">
                      One-time code (expires {new Date(pairCodeResult.expires_at).toLocaleTimeString()})
                    </Label>
                    <div className="flex gap-2">
                      <Input
                        id="bridge-pair-code"
                        readOnly
                        value={pairCodeResult.pair_code}
                        className="font-mono text-sm"
                      />
                      <Button type="button" size="sm" variant="outline" onClick={() => void handleCopy(pairCodeResult.pair_code)}>
                        {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
                        <span className="sr-only">{copied ? 'Copied' : 'Copy pairing code'}</span>
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <Card className="border-2 border-strong-border">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                Pending room posts
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {approvePost.error && (
                <p role="alert" className="text-xs text-destructive">{apiErrorMessage(approvePost.error)}</p>
              )}
              <QueryState
                query={pendingPostsQuery}
                errorTitle="Could not load pending posts"
                isEmpty={(data) => data.items.length === 0}
                empty={<p className="text-sm text-muted-foreground">No posts waiting for approval.</p>}
              >
                {(data) => (
                  <ul className="space-y-3">
                    {data.items.map((post) => (
                      <li key={post.id} className="space-y-2 border border-border p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-sm">{post.title}</span>
                          <Badge variant="secondary">{post.action_kind}</Badge>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Room {post.room_id} · Expires {new Date(post.expires_at).toLocaleString()}
                        </p>
                        <div className="flex gap-2 pt-1">
                          <Button
                            type="button"
                            size="sm"
                            disabled={approvePost.isPending}
                            onClick={() => approvePost.mutate({ confirmationId: post.id, reject: false })}
                          >
                            <Check className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                            Approve
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={approvePost.isPending}
                            onClick={() => approvePost.mutate({ confirmationId: post.id, reject: true })}
                          >
                            <X className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                            Reject
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </QueryState>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
