import { useState } from 'react';
import { Link, useLocation, useRoute } from 'wouter';
import { Bookmark, Check, KeyRound } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { OwnerContact } from '@/components/ethos/OwnerContact';
import { useCommunities, useCommunity } from '@/hooks/use-engagement';
import { useDocumentMeta } from '@/hooks/use-document-meta';
import { communityEntryPath, engagementPath } from '@/lib/engagement';
import { createEcosystemEntryHref } from '@/lib/ecosystem-invite';
import { membershipStanding } from '@/lib/ecosystem-join';
import { resolveMediaUrl } from '@/lib/media';
import { apiErrorMessage } from '@/lib/api-error-message';
import {
  claimDeviceJourney,
  getSavedJourneyTargets,
  recordDeviceTouch,
} from '@/lib/device-key';
import { communityOwnerContact, communitySignInHref, ownerContactLine, showsCommunityUpdates, spaceViewer } from '@/lib/space-home';
import { InlineText } from '@/components/InlineText';
import { INTRO, communitiesShellMeta, plainParagraph } from '@/lib/public-documents';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { QueryFeedback } from '@/components/engagement/QueryFeedback';

function CommunityHeader() {
  const { isAuthenticated } = useAuth();
  return <nav aria-label="Community navigation" className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-b border-border pb-4">
    <Link href="/communities" className="inline-flex min-h-11 items-center font-black">NEOS / Communities</Link>
    <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
      <Link href="/practices" className="inline-flex min-h-11 items-center underline">Practices</Link>
      <Link href="/blog" className="inline-flex min-h-11 items-center underline">Blog</Link>
      <Link href="/about" className="inline-flex min-h-11 items-center underline">About NEOS</Link>
      <Link href={isAuthenticated ? '/dashboard' : '/login'} className="inline-flex min-h-11 items-center underline">{isAuthenticated ? 'Your home' : 'Sign in'}</Link>
    </div>
  </nav>;
}
export default function Communities() {
  const [location, navigate] = useLocation();
  const meta = communitiesShellMeta(location);
  useDocumentMeta(meta.title, meta.description, meta.path);
  const { isAuthenticated, refreshSession } = useAuth();
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [savedTargets, setSavedTargets] = useState<string[]>(() => getSavedJourneyTargets());
  const [savingId, setSavingId] = useState<string | null>(null);
  const [claiming, setClaiming] = useState(false);
  const [journeyError, setJourneyError] = useState<string | null>(null);
  const query = useCommunities(appliedSearch);
  const items = query.data?.pages.flatMap(page => page.items) ?? [];

  const handleSaveToJourney = async (ecosystemId: string) => {
    setJourneyError(null);
    setSavingId(ecosystemId);
    try {
      await recordDeviceTouch({
        action_kind: 'thumbs_up',
        target_id: ecosystemId,
        ecosystem_id: ecosystemId,
      });
      setSavedTargets(getSavedJourneyTargets());
    } catch (err) {
      setJourneyError(apiErrorMessage(err));
    } finally {
      setSavingId(null);
    }
  };

  const handleClaimJourney = async () => {
    setJourneyError(null);
    setClaiming(true);
    try {
      await claimDeviceJourney();
      await refreshSession();
      setSavedTargets([]);
      navigate('/dashboard');
    } catch (err) {
      setJourneyError(apiErrorMessage(err));
    } finally {
      setClaiming(false);
    }
  };
  return <div className="mx-auto w-full max-w-6xl space-y-8 p-5 sm:p-8">
    <CommunityHeader />
    <header>
      <p className="max-w-3xl text-lg leading-relaxed"><InlineText value={INTRO.paragraphs[0]} /></p>
      <h1 className="mt-8 text-4xl font-black tracking-tight sm:text-6xl">{INTRO.heading}</h1>
      {INTRO.paragraphs.slice(1).map((paragraph) => (
        <p key={plainParagraph(paragraph)} className="mt-4 max-w-2xl text-lg text-muted-foreground"><InlineText value={paragraph} /></p>
      ))}
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Link
          href={isAuthenticated ? '/dashboard' : '/login'}
          className="inline-flex min-h-11 items-center justify-center rounded-[2px] bg-foreground px-5 py-2.5 text-sm font-semibold text-background transition-opacity hover:opacity-90"
        >
          {isAuthenticated ? 'Open your home' : 'Start or join a group'}
        </Link>
        <Link
          href="/practices"
          className="inline-flex min-h-11 items-center justify-center rounded-[2px] border border-border px-5 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-muted"
        >
          How group decisions work
        </Link>
        <Button asChild variant="outline">
          <Link href={createEcosystemEntryHref(isAuthenticated)} data-testid="cta-create-ecosystem">
            Create your ecosystem
          </Link>
        </Button>
      </div>
    </header>
    <form onSubmit={event => { event.preventDefault(); setAppliedSearch(search.trim()); }} className="flex flex-wrap items-end gap-3">
      <div className="min-w-0 flex-1"><label htmlFor="community-search" className="mb-2 block font-semibold">Search communities</label><Input id="community-search" value={search} onChange={event => setSearch(event.target.value)} placeholder="A name, interest or purpose" maxLength={160} className="min-h-11" /></div>
      <Button type="submit">Search</Button>{appliedSearch && <Button variant="outline" type="button" onClick={() => { setSearch(''); setAppliedSearch(''); }}>Clear search</Button>}
    </form>
    <QueryFeedback pending={query.isPending} error={query.error} retry={query.refetch} />
    {journeyError && (
      <p role="alert" className="border border-destructive bg-destructive/10 p-3 text-sm text-destructive">
        {journeyError}
      </p>
    )}
    {!isAuthenticated && savedTargets.length > 0 && (
      <div
        className="flex flex-wrap items-center justify-between gap-3 border-2 border-strong-border bg-muted/40 p-4"
        data-testid="claim-journey-banner"
      >
        <p className="text-sm font-medium">
          {savedTargets.length} saved {savedTargets.length === 1 ? 'community' : 'communities'} on this device.
        </p>
        <Button
          type="button"
          size="sm"
          disabled={claiming}
          onClick={() => void handleClaimJourney()}
          data-testid="button-claim-journey"
        >
          <KeyRound className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
          {claiming ? 'Claiming…' : 'Claim your saved journey as a pseudonymous member'}
        </Button>
      </div>
    )}
    {!query.isPending && !query.isError && !items.length && <p className="border border-dashed border-border p-8">No public communities {appliedSearch ? 'match this search' : 'are available yet'}.</p>}
    <div className="grid gap-5 md:grid-cols-2">{items.map(community => {
      const image = resolveMediaUrl(community.logo_url);
      const isSaved = savedTargets.includes(community.id);
      const ownerLine = ownerContactLine(community);
      return <article key={community.id} className="flex flex-col border-2 border-strong-border bg-card p-5">
        {image && <img src={image} alt="" loading="lazy" className="mb-4 h-40 w-full object-cover" />}
        <h2 className="text-2xl font-black">{community.name}</h2>{community.location && <p className="mt-1 text-sm text-muted-foreground">{community.location}</p>}
        {ownerLine && <p className="mt-2 text-sm">{ownerLine}</p>}
        <p className="my-4 whitespace-pre-line break-words">{community.description || 'Visit this community to learn more about participating.'}</p>
        {!!community.tags?.length && <p className="mb-4 text-sm text-muted-foreground">{community.tags.join(' · ')}</p>}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2">
          <Link href={`/communities/${encodeURIComponent(community.id)}`} className="inline-flex min-h-11 items-center font-semibold text-link underline">View {community.name}</Link>
          {!isAuthenticated && (
            <Button
              type="button"
              size="sm"
              variant={isSaved ? 'secondary' : 'outline'}
              disabled={savingId === community.id}
              aria-pressed={isSaved}
              data-testid={`button-save-journey-${community.id}`}
              onClick={() => void handleSaveToJourney(community.id)}
            >
              {isSaved ? <Check className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" /> : <Bookmark className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />}
              {savingId === community.id ? 'Saving…' : isSaved ? 'Saved' : 'Save to My Journey'}
            </Button>
          )}
        </div>
      </article>;
    })}</div>
    {query.hasNextPage && <Button variant="outline" disabled={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>{query.isFetchingNextPage ? 'Loading…' : 'Load more communities'}</Button>}
    <section aria-labelledby="start-ecosystem-title" className="border-2 border-strong-border bg-card p-6 sm:p-8">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl space-y-2">
          <h2 id="start-ecosystem-title" className="text-2xl font-black tracking-tight sm:text-3xl">Start your own ecosystem</h2>
          <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
            Launch a community space with shared agreements, proposals, and a direct member invite link.
          </p>
        </div>
        <Button asChild className="shrink-0">
          <Link href={createEcosystemEntryHref(isAuthenticated)} data-testid="banner-create-ecosystem">
            Create your ecosystem
          </Link>
        </Button>
      </div>
    </section>
  </div>;
}
export function CommunityPreviewPage() {
  const [, route] = useRoute('/communities/:id');
  const id = route?.id ?? '';
  const query = useCommunity(id);
  const { isAuthenticated, ecosystems, pendingConsents, member, user } = useAuth();
  const community = query.data;
  const membership = ecosystems.find(item => item.id === id);
  const owner = community ? communityOwnerContact({
    viewer: spaceViewer(isAuthenticated, membershipStanding(id, ecosystems)),
    owner: community,
    signInHref: communitySignInHref(community.id),
    communityName: community.name,
    viewerIdentity: member || user ? { id: member?.id, display_name: member?.display_name || user?.display_name } : null,
  }) : null;
  const showUpdates = showsCommunityUpdates(isAuthenticated, membership?.membership_status);
  const pending = pendingConsents.some(item => item.ecosystem_id === id) || membership?.membership_status === 'pending_consent';
  const active = membership?.membership_status === 'active';
  return <div className="mx-auto w-full max-w-4xl space-y-8 p-5 sm:p-8">
    <CommunityHeader /><QueryFeedback pending={query.isPending} error={query.error} retry={query.refetch} />
    {community && !query.isError && <>
      <header><p className="text-sm font-semibold text-muted-foreground">Community preview</p><h1 className="mt-2 text-4xl font-black">{community.name}</h1>{community.location && <p className="mt-2 text-muted-foreground">{community.location}</p>}<p className="mt-5 whitespace-pre-line break-words leading-7">{community.description || 'Learn about this community and its expectations before participating.'}</p></header>
      {owner && <section className="border-2 border-strong-border bg-card p-5" aria-label={owner.label}><OwnerContact owner={owner} /></section>}
      <section className="space-y-4 border-2 border-strong-border bg-card p-5" aria-labelledby="community-join-title"><h2 id="community-join-title" className="text-2xl font-bold">Make your next connection</h2><p>Read the community’s expectations, then complete any configured agreements and onboarding questions. Following updates is separate from joining.</p><Link href={communityEntryPath(id, isAuthenticated)} className="inline-flex min-h-11 items-center bg-primary px-5 py-3 font-bold text-primary-foreground">{pending ? 'Continue joining' : active ? 'Open community' : 'Join this community'}</Link>{showUpdates && <Link className="ml-0 inline-flex min-h-11 items-center px-4 text-link underline" href={`/settings/notifications?scope=ecosystem&id=${encodeURIComponent(id)}`}>Manage community updates</Link>}</section>
      <section aria-labelledby="public-opportunities-title"><h2 id="public-opportunities-title" className="text-2xl font-bold">Community opportunities</h2>{community.opportunities_require_sign_in ? <Link href={communityEntryPath(id, false)} className="mt-3 inline-flex min-h-11 items-center text-link underline">Sign in to see community opportunities</Link> : community.opportunities?.length ? <ul className="mt-4 divide-y divide-border">{community.opportunities.map(item => <li key={item.id}><Link href={engagementPath(item.url, '/discover')} className="inline-flex min-h-11 items-center py-3 text-link underline">{item.title}</Link></li>)}</ul> : <p className="mt-3 text-muted-foreground">No opportunities are listed right now. Joining opens the participation paths available to members.</p>}</section>
      <footer className="border-t border-border pt-6">
        <Link href={createEcosystemEntryHref(isAuthenticated)} className="inline-flex min-h-11 items-center text-sm font-medium text-muted-foreground underline underline-offset-4 hover:text-foreground">
          Create your own ecosystem
        </Link>
      </footer>
    </>}
  </div>;
}
