// TanStack Query hooks for orientation journey via Sanic BFF API

import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { keys } from '@/lib/query-keys';
import {
  fetchEthosJourneyMaps,
  fetchOrientationProgress,
  saveOrientationProgress,
} from '@/lib/api-client';
import type { OrientationPath, JourneyMap, UserJourneyProgress } from '@/types/orientation';

// ── detect path ──────────────────────────────────────────────────────────────

export interface OrientationMembershipSignal {
  id: string;
  role?: string;
  profile?: string | null;
}

export interface DetectedOrientationPath {
  path: OrientationPath['path'] | 'architect' | 'collaborator';
  confidence: number;
  signals: string[];
}

export async function detectPath(
  ethos_id: string,
  memberships: readonly OrientationMembershipSignal[] = [],
  fallbackMember?: { ecosystem_id: string; profile?: string | null } | null,
): Promise<DetectedOrientationPath> {
  const match = memberships.find((e) => e.id === ethos_id);
  const role = match?.role;
  const profile = match
    ? (match.profile ?? (fallbackMember?.ecosystem_id === ethos_id ? fallbackMember.profile : null))
    : null;

  if (profile === 'co_creator' || profile === 'builder' || role === 'owner' || role === 'admin') {
    return { path: 'architect', confidence: 0.85, signals: ['Steward or builder role in ecosystem'] };
  }
  if (profile === 'collaborator' || role === 'mod') {
    return { path: 'collaborator', confidence: 0.75, signals: ['Active collaborator or moderator'] };
  }
  return {
    path: 'explorer',
    confidence: memberships.some((e) => e.id === ethos_id) ? 0.6 : 0.4,
    signals: ['Community orientation'],
  };
}

export function useDetectPath(ethos_id: string) {
  const { ecosystems, member } = useAuth();
  const match = ecosystems.find((e) => e.id === ethos_id);
  const profile = match
    ? ((match as OrientationMembershipSignal).profile ?? (member?.ecosystem_id === ethos_id ? member.profile : null))
    : null;
  const role = match?.role ?? null;
  return useQuery({
    queryKey: keys.orientation.path(ethos_id, role, profile),
    queryFn: () => detectPath(ethos_id, ecosystems as OrientationMembershipSignal[], member),
    enabled: !!ethos_id,
  });
}

// ── recommend journey ─────────────────────────────────────────────────────────

interface RecommendJourneyResponse {
  recommended: JourneyMap;
  alternatives: JourneyMap[];
  misalignment_flags: string[];
  score: number;
}

async function recommendJourney(ethos_id: string): Promise<RecommendJourneyResponse> {
  let maps: unknown[] = [];
  try {
    maps = await fetchEthosJourneyMaps(ethos_id);
  } catch (err) {
    if ((err as { status?: number })?.status !== 404) throw err;
    // API may 404 if no journey maps exist yet
    maps = [];
  }
  if (!Array.isArray(maps) || maps.length === 0) {
    return {
      recommended: {} as JourneyMap,
      alternatives: [],
      misalignment_flags: [],
      score: 0,
    };
  }
  const [recommended, ...alternatives] = maps;
  return {
    recommended: recommended as JourneyMap,
    alternatives: alternatives as JourneyMap[],
    misalignment_flags: [],
    score: 0,
  };
}

export function useRecommendJourney(ethos_id: string) {
  return useQuery({
    queryKey: keys.orientation.recommendation(ethos_id),
    queryFn: () => recommendJourney(ethos_id),
    enabled: !!ethos_id,
  });
}

// ── user progress ─────────────────────────────────────────────────────────────

async function fetchUserProgress(ethos_id: string): Promise<UserJourneyProgress | null> {
  try {
    const result = await fetchOrientationProgress(ethos_id);
    if (!result || Object.keys(result).length === 0) return null;
    return result as UserJourneyProgress;
  } catch (err) {
    if ((err as { status?: number })?.status !== 404) throw err;
    // API may 404 if no progress exists yet
    return null;
  }
}

export function useUserProgress(ethos_id: string) {
  return useQuery({
    queryKey: keys.orientation.progress(ethos_id),
    queryFn: () => fetchUserProgress(ethos_id),
    enabled: !!ethos_id,
  });
}

// ── save progress ─────────────────────────────────────────────────────────────

interface SaveProgressParams {
  ethos_id: string;
  journey_map_id: string;
  current_step: number;
  step_key?: string;
  step_response?: unknown;
  status?: 'not_started' | 'in_progress' | 'complete' | 'opted_out';
  orientation_path?: OrientationPath['path'] | 'architect' | 'collaborator';
  was_recommended?: boolean;
}

async function saveProgress(params: SaveProgressParams): Promise<UserJourneyProgress> {
  const { ethos_id, ...data } = params;
  return saveOrientationProgress(ethos_id, data) as Promise<UserJourneyProgress>;
}

export function useSaveProgress() {
  return useApiMutation({
    mutationFn: saveProgress,
    invalidates: (_data, vars) => [keys.orientation.progress(vars.ethos_id)],
    error: 'Progress not saved',
  });
}
