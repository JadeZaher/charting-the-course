import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearch } from 'wouter';
import { ArrowRight, CheckCircle2, Loader2, MessageSquareShare } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/contexts/AuthContext';
import { useClaimBridgeHandoff, type BridgeHandoffClaimResponse } from '@/hooks/use-bridge';
import { apiErrorMessage } from '@/lib/api-error-message';
import { canonicalBridgeHandoffClaimMessage, signBridgeHandoffClaim } from '@/lib/device-key';
import { loadKeyPair, signChallenge } from '@/lib/did-auth';

export default function WelcomeBridgePage() {
  const search = useSearch();
  const [, navigate] = useLocation();
  const { refreshSession } = useAuth();
  const claim = useClaimBridgeHandoff();

  const params = new URLSearchParams(search);
  const tokenFromUrl = params.get('token') ?? '';
  const pinFromUrl = params.get('pin') ?? '';

  const [token, setToken] = useState(tokenFromUrl);
  const [pin, setPin] = useState(pinFromUrl);
  const [claimed, setClaimed] = useState<BridgeHandoffClaimResponse | null>(null);
  const autoAttempted = useRef(false);

  const submitClaim = async (claimToken: string, claimPin?: string) => {
    const trimmedToken = claimToken.trim();
    if (!trimmedToken) return;
    try {
      let keyProof: { key_did: string; key_proof_signature: string } | null = null;
      try {
        keyProof = await signBridgeHandoffClaim(trimmedToken);
        if (!keyProof) {
          const legacyKey = loadKeyPair();
          if (legacyKey) {
            const sig = await signChallenge(
              legacyKey.privateKey,
              canonicalBridgeHandoffClaimMessage(trimmedToken),
            );
            keyProof = { key_did: legacyKey.did, key_proof_signature: sig };
          }
        }
      } catch {
        // Proceed without key proof (e.g. PIN-only handoff or unavailable WebCrypto)
      }

      const res = await claim.mutateAsync({
        token: trimmedToken,
        ...(claimPin?.trim() ? { pin: claimPin.trim() } : {}),
        ...(keyProof ?? {}),
      });
      await refreshSession();
      setClaimed(res);
    } catch {
      // Shown inline via claim.error
    }
  };

  useEffect(() => {
    if (autoAttempted.current || !tokenFromUrl) return;
    autoAttempted.current = true;
    void submitClaim(tokenFromUrl, pinFromUrl);
  }, [tokenFromUrl, pinFromUrl]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitClaim(token, pin);
  };

  if (claimed) {
    return (
      <section className="mx-auto max-w-xl border-2 border-strong-border bg-card p-8 space-y-5" aria-live="polite">
        <div className="flex items-center gap-3">
          <CheckCircle2 className="h-7 w-7 text-success shrink-0" aria-hidden="true" />
          <h1 className="text-2xl font-black tracking-tight">Welcome to {claimed.ecosystem_name}</h1>
        </div>
        <p className="text-sm text-muted-foreground">
          {claimed.required_agreements.length > 0
            ? `${claimed.required_agreements.length} membership agreement${claimed.required_agreements.length === 1 ? '' : 's'} ready for your review.`
            : 'Your handoff is confirmed. Continue to finish onboarding.'}
        </p>
        <div className="flex flex-wrap gap-3">
          <Button onClick={() => navigate('/welcome/consent')} data-testid="button-continue-to-consent">
            Continue to consent
            <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
          </Button>
          <Button asChild variant="outline">
            <Link href="/dashboard">Go to dashboard</Link>
          </Button>
        </div>
      </section>
    );
  }

  return (
    <div className="mx-auto max-w-xl">
      <Card className="border-2 border-strong-border">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-2xl font-black">
            <MessageSquareShare className="h-5 w-5" aria-hidden="true" />
            Claim room handoff
          </CardTitle>
        </CardHeader>
        <CardContent>
          {claim.isPending && tokenFromUrl ? (
            <div className="flex items-center gap-3 py-4 text-sm text-muted-foreground" role="status">
              <Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
              Confirming your room handoff…
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="handoff-token">Handoff token *</Label>
                <Input
                  id="handoff-token"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="Paste handoff token"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="handoff-pin">PIN (if provided in room)</Label>
                <Input
                  id="handoff-pin"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="Optional PIN"
                />
              </div>

              {claim.error && (
                <p role="alert" className="border border-destructive bg-destructive/10 p-3 text-sm text-destructive">
                  {apiErrorMessage(claim.error)}
                </p>
              )}

              <Button type="submit" disabled={claim.isPending || !token.trim()} data-testid="button-claim-handoff">
                {claim.isPending ? 'Claiming…' : 'Continue'}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
