export const RECOMMENDATION_WEIGHTS = {
  survey: 0.35,
  geography: 0.2,
  social: 0.15,
  freshness: 0.1,
  behavior: 0.2,
} as const;

export const SENSITIVE_INTEREST_SLUGS = [
  'health',
  'religion',
  'politics',
  'sexuality',
  'sexual',
  'sex',
  'medical',
  'faith',
] as const;

export function isSensitiveSlug(slug: string): boolean {
  const normalized = slug.trim().toLowerCase();
  return SENSITIVE_INTEREST_SLUGS.some(
    (blocked) => normalized === blocked || normalized.includes(blocked),
  );
}

export function clampMillis(value: number): number {
  return Math.max(-1000, Math.min(1000, Math.round(value)));
}

export function millisToScore(value: number): number {
  return clampMillis(value) / 1000;
}

export function scoreToMillis(value: number): number {
  return clampMillis(value * 1000);
}

export function aggregateInterestScores(
  weights: { interestId: string; weightMillis: number }[],
): Map<string, number> {
  const totals = new Map<string, number>();
  for (const item of weights) {
    totals.set(
      item.interestId,
      clampMillis((totals.get(item.interestId) ?? 0) + item.weightMillis),
    );
  }
  return totals;
}

export interface ScoredSignals {
  interest: number;
  geography: number;
  social: number;
  freshness: number;
  behavior: number;
}

export function combineRecommendationScore(signals: ScoredSignals): number {
  return (
    signals.interest * RECOMMENDATION_WEIGHTS.survey +
    signals.geography * RECOMMENDATION_WEIGHTS.geography +
    signals.social * RECOMMENDATION_WEIGHTS.social +
    signals.freshness * RECOMMENDATION_WEIGHTS.freshness +
    signals.behavior * RECOMMENDATION_WEIGHTS.behavior
  );
}

export function geographySignal(sameDistrict: boolean, sameProvince: boolean): number {
  if (sameDistrict) return 1;
  if (sameProvince) return 0.55;
  return 0;
}

export function socialSignal(friendCount: number): number {
  if (friendCount <= 0) return 0;
  return Math.min(1, friendCount / 3);
}

export function freshnessSignal(hoursUntilStart: number | null): number {
  if (hoursUntilStart == null) return 0.4;
  if (hoursUntilStart < 0) return 0;
  if (hoursUntilStart <= 48) return 1;
  if (hoursUntilStart <= 24 * 7) return 0.7;
  if (hoursUntilStart <= 24 * 21) return 0.4;
  return 0.15;
}

export const BEHAVIOR_SIGNAL_WEIGHTS = {
  join: 0.18,
  selfPresent: 0.4,
  verified: 0.55,
} as const;

export function behaviorSignal(verified: number, selfPresent = 0, joins = 0): number {
  return Math.min(
    1,
    verified * BEHAVIOR_SIGNAL_WEIGHTS.verified +
      selfPresent * BEHAVIOR_SIGNAL_WEIGHTS.selfPresent +
      joins * BEHAVIOR_SIGNAL_WEIGHTS.join,
  );
}

export function interestOverlap(userScores: Map<string, number>, candidateSlugs: string[]): number {
  if (candidateSlugs.length === 0 || userScores.size === 0) return 0;
  let best = 0;
  for (const slug of candidateSlugs) {
    const value = userScores.get(slug) ?? 0;
    if (Math.abs(value) > Math.abs(best)) best = value;
  }
  return Math.max(-1, Math.min(1, best / 1000));
}

export const EVENT_CATEGORY_INTERESTS: Record<string, string[]> = {
  community: ['community', 'local-events', 'meeting-people'],
  sports: ['outdoor-sports', 'football'],
  culture: ['cinema', 'arts', 'concerts', 'live-music'],
  education: ['technology'],
  volunteering: ['community'],
  'children-and-family': ['local-events'],
};

export const GROUP_CATEGORY_INTERESTS: Record<string, string[]> = {
  'local-life': ['local-events', 'community'],
  sports: ['outdoor-sports', 'football'],
  culture: ['cinema', 'arts'],
  music: ['live-music', 'concerts'],
  food: ['food', 'coffee'],
  technology: ['technology'],
  nature: ['nature', 'hiking'],
  games: ['games'],
  arts: ['arts'],
};
