import { useId, useState } from 'react';
import { Link } from 'wouter';
import { Check, Copy, ArrowRight } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  buildCommunityPreviewUrl,
  buildEcosystemInviteUrl,
  type FounderLaunchStep,
} from '@/lib/ecosystem-invite';

interface InviteFunnelCardProps {
  ecosystemId: string;
  ecosystemName: string;
  isSteward?: boolean;
  justCreated?: boolean;
  steps?: FounderLaunchStep[];
  compact?: boolean;
}

async function copyTextToClipboard(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback in restricted contexts.
  }
  try {
    const area = document.createElement('textarea');
    area.value = value;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export function InviteFunnelCard({
  ecosystemId,
  ecosystemName,
  isSteward = false,
  justCreated = false,
  steps,
  compact = false,
}: InviteFunnelCardProps) {
  const headingId = useId();
  const checklistHeadingId = useId();
  const inviteInputId = useId();
  const previewInputId = useId();
  const [statusNotice, setStatusNotice] = useState<{ text: string; ok: boolean } | null>(null);
  const [copiedKind, setCopiedKind] = useState<'invite' | 'preview' | null>(null);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const inviteUrl = buildEcosystemInviteUrl(origin, ecosystemId);
  const previewUrl = buildCommunityPreviewUrl(origin, ecosystemId);

  const handleCopy = async (kind: 'invite' | 'preview', url: string) => {
    const ok = await copyTextToClipboard(url);
    if (ok) {
      setCopiedKind(kind);
      setStatusNotice({ text: kind === 'invite' ? 'Invite link copied' : 'Preview link copied', ok: true });
    } else {
      setCopiedKind(null);
      setStatusNotice({ text: 'Copy failed — select and copy the link manually.', ok: false });
    }
  };

  const completedCount = steps ? steps.filter((step) => step.complete).length : 0;
  const firstIncompleteIndex = steps ? steps.findIndex((step) => !step.complete) : -1;

  return (
    <section
      aria-labelledby={headingId}
      className="border-2 border-strong-border bg-card text-card-foreground"
    >
      <div className={`flex flex-wrap items-center justify-between gap-3 border-b-2 border-strong-border ${compact ? 'p-4 sm:p-5' : 'p-5 sm:p-6'}`}>
        <div className="space-y-1">
          <h2 id={headingId} className={compact ? 'text-lg font-extrabold tracking-tight' : 'text-xl font-extrabold tracking-tight'}>
            Invite &amp; Launch
          </h2>
          <p className="text-sm text-muted-foreground">
            Share {ecosystemName} directly or open its public preview.
          </p>
        </div>
        {justCreated && <Badge variant="success">Just created</Badge>}
      </div>

      <div className={`space-y-4 ${compact ? 'p-4 sm:p-5' : 'p-5 sm:p-6'}`}>
        <div className="space-y-2">
          <Label htmlFor={inviteInputId}>Direct invite link</Label>
          <div className={`flex flex-col gap-2 ${compact ? '' : 'sm:flex-row sm:items-center'}`}>
            <Input
              id={inviteInputId}
              readOnly
              value={inviteUrl}
              aria-label="Direct invite link"
              onFocus={(event) => event.currentTarget.select()}
              className="font-mono text-xs sm:text-sm"
            />
            <Button
              type="button"
              variant="default"
              data-testid="copy-invite-link"
              className={`min-h-11 shrink-0 ${compact ? 'w-full' : ''}`}
              onClick={() => void handleCopy('invite', inviteUrl)}
            >
              {copiedKind === 'invite' ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
              Copy invite link
            </Button>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor={previewInputId}>Public preview link</Label>
          <div className={`flex flex-col gap-2 ${compact ? '' : 'sm:flex-row sm:items-center'}`}>
            <Input
              id={previewInputId}
              readOnly
              value={previewUrl}
              aria-label="Public preview link"
              onFocus={(event) => event.currentTarget.select()}
              className="font-mono text-xs sm:text-sm"
            />
            <Button
              type="button"
              variant="outline"
              data-testid="copy-preview-link"
              className={`min-h-11 shrink-0 ${compact ? 'w-full' : ''}`}
              onClick={() => void handleCopy('preview', previewUrl)}
            >
              {copiedKind === 'preview' ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
              Copy preview link
            </Button>
          </div>
        </div>

        <p
          role="status"
          aria-live="polite"
          className={statusNotice ? (statusNotice.ok ? 'text-sm font-semibold text-success' : 'text-sm font-semibold text-destructive') : 'sr-only'}
        >
          {statusNotice?.text ?? ''}
        </p>
      </div>

      {isSteward && steps && steps.length > 0 && (
        <div
          aria-labelledby={checklistHeadingId}
          className={`border-t-2 border-strong-border ${compact ? 'p-4 sm:p-5' : 'p-5 sm:p-6'}`}
        >
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h3 id={checklistHeadingId} className="text-xs font-extrabold uppercase tracking-[0.16em] text-muted-foreground">
              Founder Launch Checklist
            </h3>
            <span className="text-xs font-bold tabular-nums text-muted-foreground">
              {completedCount} of {steps.length} complete
            </span>
          </div>
          <ol className="divide-y divide-border border-t border-border">
            {steps.map((step, index) => {
              const isNext = !step.complete && index === firstIncompleteIndex;
              return (
                <li
                  key={step.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="w-5 shrink-0 text-xs font-black tabular-nums text-muted-foreground">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <Badge variant={step.complete ? 'success' : isNext ? 'default' : 'outline'}>
                      {step.complete && <Check className="mr-1 h-3 w-3" aria-hidden="true" />}
                      {step.complete ? 'Done' : 'Next'}
                    </Badge>
                    <span className={step.complete ? 'text-sm text-muted-foreground' : 'text-sm font-semibold'}>
                      {step.title}
                    </span>
                  </div>
                  {step.id === 'invite-members' ? (
                    <Button
                      type="button"
                      variant={isNext ? 'default' : 'outline'}
                      size="sm"
                      onClick={() => void handleCopy('invite', inviteUrl)}
                    >
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      {step.actionLabel}
                    </Button>
                  ) : (
                    <Button asChild variant={isNext ? 'default' : 'outline'} size="sm">
                      <Link href={step.href}>
                        {step.actionLabel}
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </Button>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </section>
  );
}
