import { Link } from 'wouter';
import { FolderKanban, Plus } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useByGovernance } from '@/hooks/use-projects';

interface LinkedWorkItemsStripProps {
  targetKind: 'domain' | 'agreement' | 'proposal' | 'share_need' | 'collaboration' | 'meeting_session';
  targetId: string | undefined;
}

/**
 * Tasteful 1-line ruled strip linking governance records to ecosystem Kanban items.
 * Renders zero heavy empty-state box when unlinked ("less is more").
 */
export function LinkedWorkItemsStrip({ targetKind, targetId }: LinkedWorkItemsStripProps) {
  const query = useByGovernance(targetKind, targetId);
  const items = query.data?.items ?? [];
  const projects = query.data?.projects ?? [];

  if (query.isLoading) return null;

  if (items.length === 0 && projects.length === 0) {
    return (
      <div className="flex items-center justify-between border-y border-border py-2 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <FolderKanban className="h-3.5 w-3.5" aria-hidden="true" />
          No linked Kanban work items yet
        </span>
        <Button asChild variant="ghost" size="sm" className="h-7 px-2 text-xs">
          <Link href="/projects">
            <Plus className="mr-1 h-3 w-3" aria-hidden="true" />
            Plan in Projects
          </Link>
        </Button>
      </div>
    );
  }

  const doneCount = items.filter((i) => i.status_category === 'done').length;
  const totalLogged = items.reduce((acc, i) => acc + (i.logged_hours || 0), 0);

  return (
    <div
      className="flex flex-wrap items-center gap-2 border-y border-border bg-muted/20 px-3 py-2 text-xs"
      data-testid="linked-work-items-strip"
    >
      <span className="flex items-center gap-1.5 font-semibold text-foreground">
        <FolderKanban className="h-3.5 w-3.5" aria-hidden="true" />
        {items.length} work {items.length === 1 ? 'item' : 'items'}
      </span>
      <span className="text-muted-foreground">
        · {doneCount} done · {totalLogged.toFixed(1)}h logged
      </span>
      <div className="flex flex-wrap items-center gap-1.5">
        {items.slice(0, 6).map((it) => (
          <Link key={it.id} href={`/projects/${it.project_id}?item=${it.id}`}>
            <Badge variant="outline" className="cursor-pointer font-mono text-[11px] hover:border-foreground">
              {it.business_id}: {it.title.slice(0, 28)}
            </Badge>
          </Link>
        ))}
      </div>
    </div>
  );
}
