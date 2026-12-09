import { useState } from 'react';
import { SupportAttribution } from '@/components/NodeAdminBadge';
import { Link, useLocation } from 'wouter';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Pagination, PaginationContent, PaginationItem } from '@/components/ui/pagination';
import { CollectionCard, CollectionGrid } from '@/components/governance/shared/CollectionGrid';
import { QueryState } from '@/components/QueryState';
import { FilterBar } from '@/components/governance/shared/FilterBar';
import { useGovernanceList, type FilterDef } from '@/hooks/use-governance-list';
import { useEcosystemName } from '@/hooks/use-ecosystem-filter';
import { useProposals } from '@/hooks/use-governance';
import { useAcceptBridgeDraft, useBridgeDrafts, useDiscardBridgeDraft } from '@/hooks/use-bridge';
import { PROPOSAL_TYPE_OPTIONS, proposalPhaseLabel } from '@/lib/proposal-vocab';
import { URGENCY_OPTIONS } from '@/lib/urgency';
import { Plus, ChevronLeft, ChevronRight } from 'lucide-react';

const FILTERS: FilterDef[] = [
  {
    key: 'phase',
    label: 'Phase',
    type: 'select',
    options: [
      { value: 'all', label: 'All Phases' },
      { value: 'draft', label: 'Draft' },
      { value: 'advice', label: 'Advice' },
      { value: 'consent', label: 'Consent' },
      { value: 'test', label: 'Test' },
      { value: 'ratified', label: 'Ratified' },
      { value: 'withdrawn', label: 'Withdrawn' },
    ],
  },
  {
    key: 'type',
    label: 'Type',
    type: 'select',
    options: [{ value: 'all', label: 'All Types' }, ...PROPOSAL_TYPE_OPTIONS],
  },
  {
    key: 'urgency',
    label: 'Urgency',
    type: 'select',
    options: [{ value: 'all', label: 'All Urgency' }, ...URGENCY_OPTIONS],
  },
];

const statusVariant = (status: string) => {
  switch (status) {
    case 'ratified': return 'default' as const;
    case 'draft': return 'secondary' as const;
    case 'withdrawn': return 'outline' as const;
    case 'advice': return 'default' as const;
    case 'consent': return 'default' as const;
    case 'test': return 'secondary' as const;
    default: return 'secondary' as const;
  }
};

const urgencyVariant = (urgency: string | null) => {
  switch (urgency) {
    case 'critical': return 'destructive' as const;
    case 'high': return 'destructive' as const;
    case 'medium': return 'default' as const;
    default: return 'secondary' as const;
  }
};

export default function ProposalList() {
  const [, navigate] = useLocation();
  const [viewMode, setViewMode] = useState<'all' | 'from_rooms'>('all');
  const list = useGovernanceList({ entity: 'proposals', filters: FILTERS });
  const getEcosystemName = useEcosystemName();

  const query = useProposals(list.params);
  const bridgeDraftsQuery = useBridgeDrafts();
  const acceptDraft = useAcceptBridgeDraft();
  const discardDraft = useDiscardBridgeDraft();
  const bridgeDrafts = bridgeDraftsQuery.data?.items ?? [];
  const data = query.data;

  const totalPages = data ? Math.ceil(data.total / data.per_page) : 1;
  const showingRooms = viewMode === 'from_rooms' && bridgeDrafts.length > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-3xl font-bold">Proposals</h1>
          {bridgeDrafts.length > 0 && (
            <div className="inline-flex border-2 border-strong-border" role="group" aria-label="Proposal source">
              <button
                type="button"
                aria-pressed={!showingRooms}
                onClick={() => setViewMode('all')}
                className={`px-3 py-1.5 text-xs font-bold uppercase tracking-wider ${
                  !showingRooms ? 'bg-foreground text-background' : 'bg-background text-foreground hover:bg-muted'
                }`}
              >
                All
              </button>
              <button
                type="button"
                aria-pressed={showingRooms}
                onClick={() => setViewMode('from_rooms')}
                data-testid="filter-from-rooms"
                className={`border-l-2 border-strong-border px-3 py-1.5 text-xs font-bold uppercase tracking-wider ${
                  showingRooms ? 'bg-foreground text-background' : 'bg-background text-foreground hover:bg-muted'
                }`}
              >
                From Rooms ({bridgeDrafts.length})
              </button>
            </div>
          )}
        </div>
        <Button asChild>
          <Link href="/proposals/new">
            <Plus className="h-4 w-4 mr-2" />
            New Proposal
          </Link>
        </Button>
      </div>

      {showingRooms ? (
        <ul className="space-y-4" aria-label="Quarantined room drafts">
          {bridgeDrafts.map((draft) => (
            <li key={draft.id} className="border-2 border-strong-border bg-card p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline">From Bridge</Badge>
                    {draft.room_ref && (
                      <span className="text-xs text-muted-foreground">{draft.room_ref}</span>
                    )}
                    <span className="text-xs text-muted-foreground">
                      · {getEcosystemName(draft.ecosystem_id) || 'Ecosystem'}
                    </span>
                  </div>
                  <h2 className="text-lg font-bold">{draft.title}</h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    disabled={acceptDraft.isPending || discardDraft.isPending}
                    data-testid={`button-open-advice-${draft.proposal_id}`}
                    onClick={async () => {
                      await acceptDraft.mutateAsync({ proposalId: draft.proposal_id, open_advice: true });
                      navigate(`/proposals/${draft.proposal_id}`);
                    }}
                  >
                    Open for Advice
                  </Button>
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/proposals/${draft.proposal_id}`}>Review</Link>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={acceptDraft.isPending || discardDraft.isPending}
                    onClick={() => discardDraft.mutate(draft.proposal_id)}
                  >
                    Discard
                  </Button>
                </div>
              </div>
              {draft.proposed_change && (
                <p className="line-clamp-3 whitespace-pre-wrap text-sm text-muted-foreground">{draft.proposed_change}</p>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <>
      <FilterBar
        filters={list.filters}
        filterValues={list.filterValues}
        onFilterChange={list.setFilter}
        search={list.search}
        onSearchChange={list.setSearch}
      />

      <QueryState
        query={query}
        isEmpty={(page) => page.items.length === 0}
        empty={<div className="border-2 border-dashed border-strong-border p-8 text-center text-muted-foreground">No proposals found</div>}
        errorTitle="We couldn't load proposals"
      >
        {(page) => (
          <>
          <CollectionGrid aria-label="Proposals">
            {page.items.map((p) => (
              <CollectionCard key={p.id} asChild>
                <Link href={`/proposals/${p.id}`} aria-label={`View proposal: ${p.title}`}>
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="text-lg font-semibold leading-tight">{p.title}</h2>
                    <Badge variant={statusVariant(p.status)}>{proposalPhaseLabel(p.status)}</Badge>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {p.urgency && <Badge variant={urgencyVariant(p.urgency)}>{p.urgency}</Badge>}
                    <Badge variant="outline">{p.affected_domain || 'No domain'}</Badge>
                  </div>
                  <p className="mt-4 border-t border-border pt-3 text-xs text-muted-foreground">
                    {p.proposer || 'Proposer not recorded'} · {getEcosystemName(p.ecosystem_id) || 'Unknown ecosystem'} · {new Date(p.created_at).toLocaleDateString()}
                  </p>
                  <SupportAttribution provenance={p.support_provenance} showReceipt={false} />
                </Link>
              </CollectionCard>
            ))}
          </CollectionGrid>

          {totalPages > 1 && (
            <Pagination>
              <PaginationContent>
                <PaginationItem>
                  <Button variant="ghost" aria-label="Go to previous page" disabled={list.page <= 1}
                    onClick={() => list.setPage(p => Math.max(1, p - 1))}
                    className="disabled:opacity-100 disabled:text-muted-foreground"
                  ><ChevronLeft className="h-4 w-4" aria-hidden="true" />Previous</Button>
                </PaginationItem>
                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter(p => p === 1 || p === totalPages || Math.abs(p - list.page) <= 2)
                  .map((p) => (
                    <PaginationItem key={p}>
                      <Button size="icon" variant={p === list.page ? 'outline' : 'ghost'}
                        aria-current={p === list.page ? 'page' : undefined} aria-label={`Page ${p}`}
                        onClick={() => list.setPage(p)}
                        className="cursor-pointer"
                      >
                        {p}
                      </Button>
                    </PaginationItem>
                  ))}
                <PaginationItem>
                  <Button variant="ghost" aria-label="Go to next page" disabled={list.page >= totalPages}
                    onClick={() => list.setPage(p => Math.min(totalPages, p + 1))}
                    className="disabled:opacity-100 disabled:text-muted-foreground"
                  >Next<ChevronRight className="h-4 w-4" aria-hidden="true" /></Button>
                </PaginationItem>
              </PaginationContent>
            </Pagination>
          )}
          </>
        )}
      </QueryState>
        </>
      )}
    </div>
  );
}
