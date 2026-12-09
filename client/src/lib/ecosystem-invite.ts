export interface EcosystemLaunchTemplate {
  id: string;
  label: string;
  tags: string;
  governanceSummary: string;
  defaultVisibility: 'public';
}

export interface FounderLaunchStep {
  id: string;
  title: string;
  complete: boolean;
  href: string;
  actionLabel: string;
}

export const ECOSYSTEM_LAUNCH_TEMPLATES: readonly EcosystemLaunchTemplate[] = [
  {
    id: 'community-residency',
    label: 'Community / Residency',
    tags: 'housing, residency, stewardship, shared-living',
    governanceSummary:
      'Decisions follow Advice, Consent, and Test across shared living, stewardship roles, and seasonal agreements.',
    defaultVisibility: 'public',
  },
  {
    id: 'cooperative-studio',
    label: 'Cooperative / Studio',
    tags: 'cooperative, studio, creative, shared-space',
    governanceSummary:
      'Members steward studio operations, shared tools, and project commitments through clear domains and consent-based proposals.',
    defaultVisibility: 'public',
  },
  {
    id: 'research-protocol-circle',
    label: 'Research / Protocol Circle',
    tags: 'research, protocol, knowledge, working-group',
    governanceSummary:
      'Working circles review protocols, document findings as decisions, and ratify shared standards by consent.',
    defaultVisibility: 'public',
  },
  {
    id: 'local-mutual-aid',
    label: 'Local Mutual Aid',
    tags: 'mutual-aid, neighborhood, local, care',
    governanceSummary:
      'Neighbors coordinate offers, needs, and local stewardship agreements with transparent roles and open participation.',
    defaultVisibility: 'public',
  },
];

function cleanOrigin(origin: string): string {
  return origin.replace(/\/+$/, '');
}

/** Direct sign-up invite link that attributes registration to the ecosystem and lands on its ethos home. */
export function buildEcosystemInviteUrl(origin: string, ecosystemId: string): string {
  return `${cleanOrigin(origin)}/login?ecosystem=${encodeURIComponent(ecosystemId)}&redirect=${encodeURIComponent(`/ethos/${ecosystemId}`)}`;
}

/** Public preview URL for sharing before sign-in. */
export function buildCommunityPreviewUrl(origin: string, ecosystemId: string): string {
  return `${cleanOrigin(origin)}/communities/${encodeURIComponent(ecosystemId)}`;
}

/** Destination for "Create your ecosystem" CTAs across public and authenticated pages. */
export function createEcosystemEntryHref(isAuthenticated: boolean): string {
  return isAuthenticated ? '/ecosystems/new' : '/login?redirect=%2Fecosystems%2Fnew';
}

/** Founder launch checklist derived from live ecosystem state. */
export function founderLaunchSteps(input: {
  ecosystemId: string;
  hasDescription: boolean;
  hasActiveAgreement: boolean;
  hasJourneyOrQuiz: boolean;
  memberCount: number;
}): FounderLaunchStep[] {
  const encodedId = encodeURIComponent(input.ecosystemId);
  return [
    {
      id: 'define-purpose',
      title: 'Define your ecosystem purpose & governance summary',
      complete: input.hasDescription,
      href: `/ecosystems/${encodedId}/edit`,
      actionLabel: input.hasDescription ? 'Edit summary' : 'Add summary',
    },
    {
      id: 'membership-agreement',
      title: 'Publish a membership agreement',
      complete: input.hasActiveAgreement,
      href: `/agreements/new?ecosystem=${encodedId}`,
      actionLabel: input.hasActiveAgreement ? 'View agreements' : 'Create agreement',
    },
    {
      id: 'onboarding-path',
      title: 'Add an orientation journey or entry quiz',
      complete: input.hasJourneyOrQuiz,
      href: `/quiz/manage?ecosystem=${encodedId}`,
      actionLabel: input.hasJourneyOrQuiz ? 'Manage onboarding' : 'Set up onboarding',
    },
    {
      id: 'invite-members',
      title: 'Share your invite link',
      complete: input.memberCount > 1,
      href: `/ethos/${encodedId}`,
      actionLabel: 'Copy invite link',
    },
  ];
}
