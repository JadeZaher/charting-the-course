import { useEffect, useState } from 'react';
import { Link } from 'wouter';
import { ArrowLeft, Play, Plus, Sparkles, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { QueryState } from '@/components/QueryState';
import { useAuth } from '@/contexts/AuthContext';
import { useEcosystem } from '@/contexts/EcosystemContext';
import { apiErrorMessage } from '@/lib/api-error-message';
import { isStewardIn } from '@/lib/ecosystem-join';
import { AUTOMATION_PRESETS, describeAutomationRule, type AutomationRuleItem } from '@/lib/calendar';
import {
  useAutomationRules,
  useCreateAutomationRule,
  useDeleteAutomationRule,
  useTestAutomationRule,
  useUpdateAutomationRule,
} from '@/hooks/use-calendar';
import { useOutboundWebhooks } from '@/hooks/use-webhooks';
import { OutboundWebhooksSection } from '@/components/settings/OutboundWebhooksSection';

export default function AutomationRules() {
  const { ecosystems } = useAuth();
  const { selected } = useEcosystem();
  const activeEcoId = selected?.id ?? ecosystems.find((e) => e.membership_status === 'active')?.id ?? '';
  const isSteward = activeEcoId ? isStewardIn(activeEcoId, ecosystems) : false;

  const rulesQuery = useAutomationRules();
  const webhooksQuery = useOutboundWebhooks();
  const createRule = useCreateAutomationRule();
  const updateRule = useUpdateAutomationRule();
  const deleteRule = useDeleteAutomationRule();
  const testRule = useTestAutomationRule();

  const [name, setName] = useState('');
  const [scope, setScope] = useState<'personal' | 'ecosystem'>('personal');
  const [triggerType, setTriggerType] = useState<AutomationRuleItem['trigger_type']>('commitment_due_soon');
  const [leadMinutes, setLeadMinutes] = useState('1440');
  const [actionType, setActionType] = useState<AutomationRuleItem['action_type']>('send_notification');
  const [selectedWebhookId, setSelectedWebhookId] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [previewResult, setPreviewResult] = useState<{
    rule_id: string;
    rule_name: string;
    match_count: number;
    matches: Array<{ source_kind: string; source_id: string; title: string; when: string }>;
  } | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || window.location.hash !== '#webhooks') return;
    document.getElementById('webhooks')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const resolvedScope = isSteward ? scope : 'personal';
  const eligibleWebhooks = (webhooksQuery.data?.webhooks ?? []).filter(
    (hook) =>
      hook.active &&
      hook.event_types.includes('automation.triggered') &&
      hook.scope === resolvedScope &&
      (resolvedScope === 'personal' || hook.ecosystem_id === activeEcoId),
  );
  const effectiveWebhookId = eligibleWebhooks.some((h) => h.id === selectedWebhookId)
    ? selectedWebhookId
    : (eligibleWebhooks[0]?.id ?? '');

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (actionType === 'outbound_webhook' && !effectiveWebhookId) {
      setActionError('Select or register a matching outbound webhook endpoint first.');
      return;
    }
    setActionError(null);
    try {
      await createRule.mutateAsync({
        name: name.trim(),
        scope: resolvedScope,
        ecosystem_id: activeEcoId || null,
        trigger_type: triggerType,
        trigger_config: { lead_minutes: Math.max(15, parseInt(leadMinutes, 10) || 1440) },
        action_type: actionType,
        action_config:
          actionType === 'outbound_webhook'
            ? { webhook_id: effectiveWebhookId }
            : { channels: ['in_app', 'email'] },
        enabled: true,
      });
      setName('');
    } catch (err) {
      setActionError(apiErrorMessage(err));
    }
  };

  const handleInstallPreset = async (preset: (typeof AUTOMATION_PRESETS)[number]) => {
    setActionError(null);
    const resolvedScope = preset.scope === 'ecosystem' && isSteward ? 'ecosystem' : 'personal';
    try {
      await createRule.mutateAsync({
        name: preset.name,
        description: preset.description,
        scope: resolvedScope,
        ecosystem_id: activeEcoId || null,
        trigger_type: preset.trigger_type,
        trigger_config: preset.trigger_config,
        action_type: preset.action_type,
        action_config: preset.action_config,
        enabled: true,
      });
    } catch (err) {
      setActionError(apiErrorMessage(err));
    }
  };

  const handleDryRun = async (ruleId: string) => {
    setActionError(null);
    try {
      const res = await testRule.mutateAsync(ruleId);
      setPreviewResult(res);
    } catch (err) {
      setActionError(apiErrorMessage(err));
    }
  };

  const handleToggle = async (rule: AutomationRuleItem) => {
    setActionError(null);
    try {
      await updateRule.mutateAsync({ id: rule.id, enabled: !rule.enabled });
    } catch (err) {
      setActionError(apiErrorMessage(err));
    }
  };

  const handleDelete = async (ruleId: string) => {
    setActionError(null);
    try {
      await deleteRule.mutateAsync(ruleId);
    } catch (err) {
      setActionError(apiErrorMessage(err));
    }
  };

  const mutationError =
    actionError ??
    (createRule.error
      ? apiErrorMessage(createRule.error)
      : updateRule.error
        ? apiErrorMessage(updateRule.error)
        : deleteRule.error
          ? apiErrorMessage(deleteRule.error)
          : testRule.error
            ? apiErrorMessage(testRule.error)
            : null);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link href="/calendar">
            <ArrowLeft className="mr-1 h-4 w-4" aria-hidden="true" />
            Calendar
          </Link>
        </Button>
        <Button asChild variant="outline" size="sm">
          <Link href="/settings/notifications">Notification channels</Link>
        </Button>
      </div>

      <header className="border-b-2 border-strong-border pb-4">
        <h1 className="text-3xl font-black tracking-[-0.035em]">Automation Rules</h1>
      </header>

      {mutationError && (
        <div role="alert" className="border-2 border-destructive bg-destructive/10 p-3 text-sm font-medium text-destructive">
          {mutationError}
        </div>
      )}

      <section aria-labelledby="presets-heading" className="space-y-3">
        <h2 id="presets-heading" className="text-xs font-black uppercase tracking-[0.16em] text-muted-foreground">
          Starter rules
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {AUTOMATION_PRESETS.filter((p) => p.scope === 'personal' || isSteward).map((preset) => (
            <div key={preset.id} className="flex flex-col justify-between gap-3 border-2 border-strong-border bg-card p-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <h3 className="font-bold text-sm">{preset.name}</h3>
                </div>
                <p className="text-xs text-muted-foreground">{preset.description}</p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="w-fit"
                disabled={createRule.isPending}
                onClick={() => void handleInstallPreset(preset)}
              >
                <Plus className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                Add
              </Button>
            </div>
          ))}
        </div>
      </section>

      <Card className="border-2 border-strong-border">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Custom rule</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="auto-name">Name *</Label>
                <Input
                  id="auto-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Warn me 48h before consent closes"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="auto-scope">Scope</Label>
                <Select value={resolvedScope} onValueChange={(v) => setScope(v as 'personal' | 'ecosystem')}>
                  <SelectTrigger id="auto-scope">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="personal">Personal</SelectItem>
                    {isSteward && (
                      <SelectItem value="ecosystem">
                        {selected?.name ? `Ecosystem (${selected.name})` : 'Ecosystem'}
                      </SelectItem>
                    )}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="auto-trigger">Trigger</Label>
                <Select value={triggerType} onValueChange={(v) => setTriggerType(v as AutomationRuleItem['trigger_type'])}>
                  <SelectTrigger id="auto-trigger">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="commitment_due_soon">Commitment due soon</SelectItem>
                    <SelectItem value="event_starting_soon">Event starting soon</SelectItem>
                    <SelectItem value="proposal_entered_consent">Proposal entered Consent</SelectItem>
                    <SelectItem value="newcomer_joined">Newcomer joined</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="auto-lead">Lead time (min)</Label>
                <Input
                  id="auto-lead"
                  type="number"
                  min={15}
                  max={43200}
                  value={leadMinutes}
                  onChange={(e) => setLeadMinutes(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="auto-action">Action</Label>
                <Select value={actionType} onValueChange={(v) => setActionType(v as AutomationRuleItem['action_type'])}>
                  <SelectTrigger id="auto-action">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="send_notification">Send notification</SelectItem>
                    <SelectItem value="create_event_alert">Create event alert</SelectItem>
                    <SelectItem value="digest_highlight">Highlight in digest</SelectItem>
                    <SelectItem value="outbound_webhook">Trigger outbound webhook</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {actionType === 'outbound_webhook' && (
              <div className="space-y-1.5">
                <Label htmlFor="auto-webhook">Webhook endpoint *</Label>
                {eligibleWebhooks.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Register an active {resolvedScope} webhook subscribed to automation triggers below before creating this rule.
                  </p>
                ) : (
                  <Select value={effectiveWebhookId} onValueChange={setSelectedWebhookId}>
                    <SelectTrigger id="auto-webhook">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {eligibleWebhooks.map((hook) => (
                        <SelectItem key={hook.id} value={hook.id}>
                          {hook.name} ({hook.target_url})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
            )}

            <Button
              type="submit"
              disabled={createRule.isPending || !name.trim() || (actionType === 'outbound_webhook' && !effectiveWebhookId)}
              data-testid="button-save-automation"
            >
              {createRule.isPending ? 'Saving…' : 'Save rule'}
            </Button>
          </form>
        </CardContent>
      </Card>

      <section aria-labelledby="active-rules-heading" className="space-y-3">
        <h2 id="active-rules-heading" className="text-xs font-black uppercase tracking-[0.16em] text-muted-foreground">
          Active rules ({rulesQuery.data?.rules.length ?? 0})
        </h2>
        <QueryState
          query={rulesQuery}
          errorTitle="Could not load automation rules"
          isEmpty={(data) => data.rules.length === 0}
          empty={
            <p className="border border-dashed border-border p-6 text-sm text-muted-foreground">
              No automation rules yet.
            </p>
          }
        >
          {(data) => (
            <ul className="space-y-3">
              {data.rules.map((rule) => (
                <li key={rule.id} className="border-2 border-strong-border bg-card p-4 space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold">{rule.name}</span>
                        <Badge variant={rule.enabled ? 'success' : 'secondary'}>
                          {rule.enabled ? 'Enabled' : 'Paused'}
                        </Badge>
                        <Badge variant="outline">{rule.scope}</Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">{describeAutomationRule(rule)}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={testRule.isPending}
                        onClick={() => void handleDryRun(rule.id)}
                        data-testid={`button-test-rule-${rule.id}`}
                      >
                        <Play className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                        Test
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={updateRule.isPending}
                        onClick={() => void handleToggle(rule)}
                      >
                        {rule.enabled ? 'Pause' : 'Enable'}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        aria-label={`Delete ${rule.name}`}
                        disabled={deleteRule.isPending}
                        onClick={() => void handleDelete(rule.id)}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </QueryState>

        {previewResult && (
          <div role="status" className="border-2 border-strong-border bg-muted/40 p-4 space-y-2" data-testid="automation-dry-run-result">
            <p className="text-sm font-bold">
              Dry run for "{previewResult.rule_name}": {previewResult.match_count} match{previewResult.match_count === 1 ? '' : 'es'}.
            </p>
            {previewResult.matches.length > 0 && (
              <ul className="list-disc pl-5 text-xs text-muted-foreground space-y-1">
                {previewResult.matches.map((m) => (
                  <li key={`${m.source_kind}-${m.source_id}`}>
                    {m.title} ({m.when})
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      <OutboundWebhooksSection
        activeEcosystemId={activeEcoId}
        activeEcosystemName={selected?.name ?? null}
        isSteward={isSteward}
      />
    </div>
  );
}
