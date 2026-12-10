import { useState } from 'react';
import { Link2, RefreshCw, Shield, Trash2, Unlink } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/contexts/AuthContext';
import { useEcosystem } from '@/contexts/EcosystemContext';
import { apiErrorMessage } from '@/lib/api-error-message';
import { isStewardIn } from '@/lib/ecosystem-join';
import { resolveExternalUrl } from '@/lib/media';
import {
  AZOA_BINDING_TYPES,
  useAzoaBindings,
  useAzoaConfig,
  useAzoaPreference,
  useCreateAzoaBinding,
  useDeleteAzoaBinding,
  useLinkAzoaAccount,
  useReplayAzoaPending,
  useUnlinkAzoaAccount,
  useUpdateAzoaPreference,
} from '@/hooks/use-azoa';

export default function AzoaSettings() {
  const { ecosystems, oauthProviders } = useAuth();
  const { selected } = useEcosystem();
  const activeEcoId = selected?.id ?? ecosystems.find((e) => e.membership_status === 'active')?.id ?? '';
  const isSteward = activeEcoId ? isStewardIn(activeEcoId, ecosystems) : false;
  const hasAzoaProvider = oauthProviders.some((p) => p.id === 'azoa');

  const configQuery = useAzoaConfig(activeEcoId, !!activeEcoId);
  const azoaEnabled = configQuery.data?.enabled === true;
  const prefQuery = useAzoaPreference(activeEcoId, !!activeEcoId && (hasAzoaProvider || azoaEnabled));
  const bindingsQuery = useAzoaBindings(activeEcoId, !!activeEcoId && azoaEnabled);

  const linkAzoa = useLinkAzoaAccount();
  const unlinkAzoa = useUnlinkAzoaAccount();
  const updatePref = useUpdateAzoaPreference();
  const replayPending = useReplayAzoaPending();
  const createBinding = useCreateAzoaBinding(activeEcoId);
  const deleteBinding = useDeleteAzoaBinding(activeEcoId);

  const [bindingType, setBindingType] = useState<string>('role_credential');
  const [agreementId, setAgreementId] = useState('');
  const [requireStepup, setRequireStepup] = useState(false);

  const pref = prefQuery.data;

  const handleLink = async () => {
    try {
      const { url } = await linkAzoa.mutateAsync();
      const safe = resolveExternalUrl(url);
      if (safe) window.location.assign(safe);
    } catch {
      // Rendered inline via linkAzoa.error
    }
  };

  if (!hasAzoaProvider && !azoaEnabled) {
    return null;
  }

  return (
    <div className="space-y-6" data-testid="azoa-settings-section">
      {hasAzoaProvider && (
        <Card className="border-2 border-strong-border">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center justify-between gap-2 text-base">
              <span className="flex items-center gap-2">
                <Link2 className="h-4 w-4" aria-hidden="true" />
                AZOA Identity (Pseudonymous)
              </span>
              {pref?.azoa_linked && <Badge variant="success">Linked</Badge>}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Optional pseudonymous link. Your anonymous key or handle sign-in remains active.
            </p>
            <div className="flex flex-wrap gap-2">
              {pref?.azoa_linked ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={unlinkAzoa.isPending}
                  onClick={() => unlinkAzoa.mutate()}
                  data-testid="button-unlink-azoa"
                >
                  <Unlink className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                  {unlinkAzoa.isPending ? 'Unlinking…' : 'Unlink AZOA'}
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={linkAzoa.isPending}
                  onClick={() => void handleLink()}
                  data-testid="button-link-azoa"
                >
                  <Link2 className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                  {linkAzoa.isPending ? 'Connecting…' : 'Link AZOA (Pseudonymous)'}
                </Button>
              )}
            </div>
            {(linkAzoa.error || unlinkAzoa.error) && (
              <p role="alert" className="text-xs text-destructive">
                {apiErrorMessage(linkAzoa.error ?? unlinkAzoa.error)}
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {azoaEnabled && activeEcoId && (
        <Card className="border-2 border-strong-border">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Shield className="h-4 w-4" aria-hidden="true" />
              AZOA Agreement Enforcement
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="flex items-center justify-between gap-4 border border-border p-3">
              <div className="space-y-0.5">
                <Label htmlFor="azoa-opt-in" className="text-sm font-semibold">
                  Opt in to agreement enforcement
                </Label>
                <p className="text-xs text-muted-foreground">
                  Execute bound AZOA credentials and actions when you consent to ecosystem agreements.
                </p>
              </div>
              <Switch
                id="azoa-opt-in"
                checked={pref?.opted_in ?? false}
                disabled={updatePref.isPending}
                onCheckedChange={(checked) => updatePref.mutate({ ecosystem_id: activeEcoId, opt_in: checked })}
              />
            </div>

            {pref?.opted_in && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={replayPending.isPending}
                onClick={() => replayPending.mutate(activeEcoId)}
              >
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                {replayPending.isPending ? 'Replaying…' : 'Replay pending actions'}
              </Button>
            )}

            {/* Active bindings list */}
            <div className="space-y-3 border-t border-border pt-4">
              <p className="text-xs font-black uppercase tracking-[0.14em] text-muted-foreground">
                Active bindings ({bindingsQuery.data?.bindings.length ?? 0})
              </p>
              {(bindingsQuery.data?.bindings.length ?? 0) === 0 ? (
                <p className="text-sm text-muted-foreground">No enforcement bindings configured.</p>
              ) : (
                <ul className="space-y-2">
                  {bindingsQuery.data?.bindings.map((b) => (
                    <li key={b.id} className="flex items-center justify-between gap-2 border border-border p-2.5 text-sm">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <Badge variant="outline">{b.binding_type}</Badge>
                          {b.require_stepup && <Badge variant="secondary">Step-up</Badge>}
                        </div>
                        <p className="mt-1 truncate font-mono text-xs text-muted-foreground">
                          {b.agreement_id ? `Agreement ${b.agreement_id}` : `Proposal ${b.proposal_id}`} · v{b.min_version}+
                        </p>
                      </div>
                      {isSteward && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          aria-label={`Deactivate ${b.binding_type} binding`}
                          disabled={deleteBinding.isPending}
                          onClick={() => deleteBinding.mutate(b.id)}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}

              {isSteward && (
                <form
                  className="space-y-3 border-t border-border pt-4"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!agreementId.trim()) return;
                    try {
                      await createBinding.mutateAsync({
                        binding_type: bindingType,
                        agreement_id: agreementId.trim(),
                        require_stepup: requireStepup,
                      });
                      setAgreementId('');
                    } catch {
                      // Shown via createBinding.error
                    }
                  }}
                >
                  <p className="text-sm font-bold">Add agreement binding</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label htmlFor="azoa-binding-type">Type</Label>
                      <Select value={bindingType} onValueChange={setBindingType}>
                        <SelectTrigger id="azoa-binding-type">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {AZOA_BINDING_TYPES.map((t) => (
                            <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="azoa-agreement-id">Agreement UUID *</Label>
                      <Input
                        id="azoa-agreement-id"
                        value={agreementId}
                        onChange={(e) => setAgreementId(e.target.value)}
                        placeholder="UUID of governing agreement"
                        required
                      />
                    </div>
                  </div>
                  <label className="flex cursor-pointer items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={requireStepup}
                      onChange={(e) => setRequireStepup(e.target.checked)}
                      className="h-4 w-4 rounded-[2px] border-2 border-control-border"
                    />
                    Require steward step-up signature
                  </label>
                  <Button type="submit" size="sm" disabled={createBinding.isPending || !agreementId.trim()}>
                    {createBinding.isPending ? 'Adding…' : 'Add binding'}
                  </Button>
                </form>
              )}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
