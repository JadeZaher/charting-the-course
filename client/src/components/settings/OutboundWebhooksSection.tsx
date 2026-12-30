import React, { useState } from 'react';
import { Copy, History, KeyRound, Pause, Play, Send, Trash2 } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { QueryState } from '@/components/QueryState';
import { useToast } from '@/hooks/use-toast';
import {
  useCreateWebhook,
  useDeleteWebhook,
  useOutboundWebhooks,
  useRotateWebhookSecret,
  useTestWebhook,
  useUpdateWebhook,
  useWebhookDeliveries,
  type OutboundWebhookDeliveryItem,
  type OutboundWebhookItem,
} from '@/hooks/use-webhooks';
import { apiErrorMessage } from '@/lib/api-error-message';

const EVENT_LABELS: Record<string, string> = {
  'notification.created': 'Account notifications',
  'automation.triggered': 'Automation rule triggers',
  'proposal.created': 'New governance proposals',
  'proposal.entered_consent': 'Proposals entering Consent',
  'event.starting_soon': 'Upcoming calendar events',
  'meeting.started': 'Live governance meetings started',
  'meeting.ended': 'Live governance meetings ended',
  'meeting.action_executed': 'Meeting governance actions executed',
  'project.created': 'New ecosystem Kanban projects',
  'work_item.created': 'New Kanban work items',
  'work_item.moved': 'Kanban work items moved',
  'work_item.completed': 'Kanban work items completed',
  'newcomer.joined': 'Newcomer joins',
};

const DELIVERY_STATUS_META: Record<
  OutboundWebhookDeliveryItem['status'],
  { label: string; variant: 'success' | 'destructive' | 'secondary' | 'outline' }
> = {
  delivered: { label: 'Delivered', variant: 'success' },
  failed: { label: 'Failed', variant: 'destructive' },
  dead_letter: { label: 'Dead letter', variant: 'destructive' },
  processing: { label: 'Sending', variant: 'outline' },
  pending: { label: 'Queued', variant: 'secondary' },
};

function DeliveryLogPanel({ webhookId }: { webhookId: string }) {
  const deliveriesQuery = useWebhookDeliveries(webhookId);
  return (
    <div className="border-t border-border pt-3 space-y-2">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Recent deliveries
      </p>
      <QueryState
        query={deliveriesQuery}
        errorTitle="Could not load delivery log"
        isEmpty={(data) => data.deliveries.length === 0}
        empty={<p className="text-xs text-muted-foreground">No deliveries recorded yet.</p>}
      >
        {(data) => (
          <ul className="space-y-1.5 text-xs">
            {data.deliveries.map((d) => {
              const statusMeta = DELIVERY_STATUS_META[d.status] ?? {
                label: d.status,
                variant: 'outline' as const,
              };
              return (
                <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 border border-border px-2.5 py-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                    <span className="font-mono">{EVENT_LABELS[d.event_type] ?? d.event_type}</span>
                    <span className="text-muted-foreground">
                      attempt {d.attempt_count}
                      {d.last_http_status !== null ? ` · HTTP ${d.last_http_status}` : ''}
                    </span>
                  </div>
                  <span className="text-muted-foreground">
                    {d.delivered_at ? new Date(d.delivered_at).toLocaleString() : d.created_at ? new Date(d.created_at).toLocaleString() : ''}
                  </span>
                  {d.last_error && <p className="w-full text-destructive">{d.last_error}</p>}
                </li>
              );
            })}
          </ul>
        )}
      </QueryState>
    </div>
  );
}

export interface OutboundWebhooksSectionProps {
  activeEcosystemId: string;
  activeEcosystemName?: string | null;
  isSteward: boolean;
}

export function OutboundWebhooksSection({
  activeEcosystemId,
  activeEcosystemName,
  isSteward,
}: OutboundWebhooksSectionProps) {
  const { toast } = useToast();
  const webhooksQuery = useOutboundWebhooks();
  const createWebhook = useCreateWebhook();
  const updateWebhook = useUpdateWebhook();
  const rotateSecret = useRotateWebhookSecret();
  const testWebhook = useTestWebhook();
  const deleteWebhook = useDeleteWebhook();

  const [name, setName] = useState('');
  const [targetUrl, setTargetUrl] = useState('');
  const [scope, setScope] = useState<'personal' | 'ecosystem'>('personal');
  const [selectedEvents, setSelectedEvents] = useState<string[]>(['automation.triggered']);
  const [revealedSecret, setRevealedSecret] = useState<{ webhookId: string; secret: string } | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    type: 'rotate' | 'delete';
    hook: OutboundWebhookItem;
  } | null>(null);

  const catalog = webhooksQuery.data?.event_catalog ?? Object.keys(EVENT_LABELS);
  const webhooksSupported = webhooksQuery.data?.webhooks_supported ?? true;
  const effectiveScope = scope === 'ecosystem' && isSteward && activeEcosystemId ? 'ecosystem' : 'personal';

  const toggleEvent = (eventType: string) => {
    setSelectedEvents((curr) =>
      curr.includes(eventType) ? curr.filter((e) => e !== eventType) : [...curr, eventType],
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !targetUrl.trim() || selectedEvents.length === 0) return;
    setFormError(null);
    try {
      const res = await createWebhook.mutateAsync({
        name: name.trim(),
        scope: effectiveScope,
        ecosystem_id: effectiveScope === 'ecosystem' ? activeEcosystemId : null,
        target_url: targetUrl.trim(),
        event_types: selectedEvents,
      });
      setName('');
      setTargetUrl('');
      setRevealedSecret({ webhookId: res.webhook.id, secret: res.signing_secret });
    } catch (err) {
      setFormError(apiErrorMessage(err));
    }
  };

  const handleToggleActive = async (hook: OutboundWebhookItem) => {
    setFormError(null);
    try {
      await updateWebhook.mutateAsync({ id: hook.id, active: !hook.active });
    } catch (err) {
      setFormError(apiErrorMessage(err));
    }
  };

  const handleRotate = async (hookId: string) => {
    setFormError(null);
    try {
      const res = await rotateSecret.mutateAsync(hookId);
      setRevealedSecret({ webhookId: res.webhook.id, secret: res.signing_secret });
    } catch (err) {
      setFormError(apiErrorMessage(err));
    }
  };

  const handleTest = async (hookId: string) => {
    setFormError(null);
    try {
      const res = await testWebhook.mutateAsync(hookId);
      setExpandedId(hookId);
      if (res.ok) {
        toast({ title: 'Test ping delivered', description: `Receiver responded HTTP ${res.delivery.last_http_status ?? 200}.` });
      } else {
        toast({ title: 'Test ping failed', description: res.delivery.last_error ?? 'Receiver rejected request.', variant: 'destructive' });
      }
    } catch (err) {
      setFormError(apiErrorMessage(err));
    }
  };

  const handleDelete = async (hookId: string) => {
    setFormError(null);
    setExpandedId((curr) => (curr === hookId ? null : curr));
    try {
      await deleteWebhook.mutateAsync(hookId);
      setRevealedSecret((curr) => (curr?.webhookId === hookId ? null : curr));
    } catch (err) {
      setFormError(apiErrorMessage(err));
    }
  };

  const copySecret = async (text: string) => {
    if (!navigator.clipboard?.writeText) {
      toast({
        title: 'Clipboard unavailable',
        description: 'Select the signing secret above and copy it manually.',
        variant: 'destructive',
      });
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: 'Signing secret copied' });
    } catch {
      toast({
        title: 'Could not copy signing secret',
        description: 'Browser permission was denied; select and copy the value manually.',
        variant: 'destructive',
      });
    }
  };

  return (
    <section id="webhooks" aria-labelledby="outbound-webhooks-heading" className="space-y-4 border-t-2 border-strong-border pt-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="outbound-webhooks-heading" className="text-xl font-black tracking-tight">
          Outbound webhooks
        </h2>
        <Badge variant="outline">HMAC-SHA256</Badge>
      </div>

      {!webhooksSupported && (
        <div role="status" className="border-2 border-warning bg-warning/10 p-3 text-sm">
          Webhook encryption keys are not configured on this node yet.
        </div>
      )}

      {formError && (
        <div role="alert" className="border-2 border-destructive bg-destructive/10 p-3 text-sm font-medium text-destructive">
          {formError}
        </div>
      )}

      {revealedSecret && (
        <div role="status" className="border-2 border-warning bg-warning/10 p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold">Signing secret — shown once, copy now</p>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="min-h-11"
              onClick={() => setRevealedSecret(null)}
            >
              Dismiss
            </Button>
          </div>
          <div className="flex items-center gap-2">
            <code className="flex-1 bg-background border border-strong-border px-3 py-2 text-xs break-all">
              {revealedSecret.secret}
            </code>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-11"
              onClick={() => void copySecret(revealedSecret.secret)}
              aria-label="Copy webhook signing secret"
            >
              <Copy className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Verify requests using header <code>X-NEOS-Signature: t=&lt;unix&gt;,v1=&lt;hmac_sha256_hex&gt;</code>.
          </p>
        </div>
      )}

      <Card className="border-2 border-strong-border">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Add endpoint</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="webhook-name">Name *</Label>
                <Input
                  id="webhook-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Slack or OpenClaw bridge"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="webhook-scope">Scope</Label>
                <Select value={effectiveScope} onValueChange={(v) => setScope(v as 'personal' | 'ecosystem')}>
                  <SelectTrigger id="webhook-scope">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="personal">Personal</SelectItem>
                    {isSteward && activeEcosystemId && (
                      <SelectItem value="ecosystem">
                        {activeEcosystemName ? `Ecosystem (${activeEcosystemName})` : 'Ecosystem'}
                      </SelectItem>
                    )}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="webhook-url">HTTPS URL *</Label>
              <Input
                id="webhook-url"
                type="url"
                value={targetUrl}
                onChange={(e) => setTargetUrl(e.target.value)}
                placeholder="https://example.com/webhooks/neos"
                required
              />
            </div>

            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Subscribed events *</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {catalog.map((ev) => (
                  <label key={ev} className="flex min-h-11 items-center gap-3 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      className="h-5 w-5 accent-primary"
                      checked={selectedEvents.includes(ev)}
                      onChange={() => toggleEvent(ev)}
                    />
                    <span>{EVENT_LABELS[ev] ?? ev}</span>
                  </label>
                ))}
              </div>
              {selectedEvents.length === 0 && (
                <p className="text-xs text-destructive">Select at least one event type.</p>
              )}
            </fieldset>

            <Button
              type="submit"
              disabled={!webhooksSupported || createWebhook.isPending || !name.trim() || !targetUrl.trim() || selectedEvents.length === 0}
              data-testid="button-create-webhook"
            >
              {createWebhook.isPending ? 'Adding…' : 'Register endpoint'}
            </Button>
          </form>
        </CardContent>
      </Card>

      <QueryState
        query={webhooksQuery}
        errorTitle="Could not load webhooks"
        isEmpty={(data) => data.webhooks.length === 0}
        empty={
          <p className="border border-dashed border-border p-6 text-sm text-muted-foreground">
            No outbound webhook endpoints yet.
          </p>
        }
      >
        {(data) => (
          <ul className="space-y-3">
            {data.webhooks.map((hook) => {
              const expanded = expandedId === hook.id;
              return (
                <li key={hook.id} className="border-2 border-strong-border bg-card p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold">{hook.name}</span>
                        <Badge variant={hook.active ? 'success' : 'secondary'}>
                          {hook.active ? 'Active' : 'Paused'}
                        </Badge>
                        <Badge variant="outline">{hook.scope}</Badge>
                      </div>
                      <p className="truncate font-mono text-xs text-muted-foreground">{hook.target_url}</p>
                      <p className="text-xs text-muted-foreground">
                        Prefix <code className="font-mono">{hook.secret_prefix}…</code> ·{' '}
                        {hook.event_types.map((ev) => EVENT_LABELS[ev] ?? ev).join(', ')}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={testWebhook.isPending}
                        onClick={() => void handleTest(hook.id)}
                      >
                        <Send className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                        Test
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        aria-expanded={expanded}
                        onClick={() => setExpandedId(expanded ? null : hook.id)}
                      >
                        <History className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                        {expanded ? 'Hide log' : 'Deliveries'}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={rotateSecret.isPending}
                        onClick={() => setConfirmAction({ type: 'rotate', hook })}
                      >
                        <KeyRound className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                        Rotate
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={updateWebhook.isPending}
                        onClick={() => void handleToggleActive(hook)}
                      >
                        {hook.active ? (
                          <>
                            <Pause className="mr-1 h-3.5 w-3.5" aria-hidden="true" /> Pause
                          </>
                        ) : (
                          <>
                            <Play className="mr-1 h-3.5 w-3.5" aria-hidden="true" /> Resume
                          </>
                        )}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        aria-label={`Delete webhook ${hook.name}`}
                        disabled={deleteWebhook.isPending}
                        onClick={() => setConfirmAction({ type: 'delete', hook })}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                  {expanded && <DeliveryLogPanel webhookId={hook.id} />}
                </li>
              );
            })}
          </ul>
        )}
      </QueryState>

      <AlertDialog open={confirmAction !== null} onOpenChange={(open) => { if (!open) setConfirmAction(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmAction?.type === 'rotate'
                ? `Rotate signing secret for ${confirmAction.hook.name}?`
                : `Delete webhook ${confirmAction?.hook.name ?? ''}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmAction?.type === 'rotate'
                ? 'This immediately invalidates the current HMAC signing secret. Update your receiver as soon as the new secret appears.'
                : 'This permanently deletes the endpoint and stops any automation rules targeting it.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-11">Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="min-h-11"
              onClick={() => {
                if (!confirmAction) return;
                const action = confirmAction;
                setConfirmAction(null);
                if (action.type === 'rotate') {
                  void handleRotate(action.hook.id);
                } else {
                  void handleDelete(action.hook.id);
                }
              }}
            >
              {confirmAction?.type === 'rotate' ? 'Rotate secret' : 'Delete endpoint'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
