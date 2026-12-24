import { CareerStats } from './types';

const STORAGE_KEY = 'apex_fire_xbay_stats_v1';

const DEFAULT_STATS: CareerStats = {
  matchesPlayed: 0,
  wins: 0,
  totalKills: 0,
  bestPlacement: null,
  highestDamage: 0,
  muted: false,
};

export function loadCareerStats(): CareerStats {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STATS };
    const parsed = JSON.parse(raw) as Partial<CareerStats>;
    return {
      matchesPlayed: typeof parsed.matchesPlayed === 'number' ? parsed.matchesPlayed : 0,
      wins: typeof parsed.wins === 'number' ? parsed.wins : 0,
      totalKills: typeof parsed.totalKills === 'number' ? parsed.totalKills : 0,
      bestPlacement: typeof parsed.bestPlacement === 'number' ? parsed.bestPlacement : null,
      highestDamage: typeof parsed.highestDamage === 'number' ? parsed.highestDamage : 0,
      muted: Boolean(parsed.muted),
    };
  } catch {
    return { ...DEFAULT_STATS };
  }
}

export function saveCareerStats(stats: CareerStats): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota errors
  }
}

export function recordMatchStats(
  current: CareerStats,
  result: { placement: number; kills: number; damageDealt: number; victory: boolean }
): CareerStats {
  const next: CareerStats = {
    ...current,
    matchesPlayed: current.matchesPlayed + 1,
    wins: current.wins + (result.victory ? 1 : 0),
    totalKills: current.totalKills + result.kills,
    highestDamage: Math.max(current.highestDamage, Math.round(result.damageDealt)),
    bestPlacement:
      current.bestPlacement === null
        ? result.placement
        : Math.min(current.bestPlacement, result.placement),
  };
  saveCareerStats(next);
  return next;
}
