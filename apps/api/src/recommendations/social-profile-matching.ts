import type { SocialCompatibility, SocialCompatibilityLevel } from '@sosyospark/contracts';

export const SOCIAL_COMPATIBILITY_THRESHOLDS = {
  minimumPositiveInterests: 2,
  minimumSimilarity: 0.2,
  compatible: 0.5,
  veryCompatible: 0.75,
  commonInterestLimit: 3,
} as const;

export type SocialProfileInterest = {
  interestId: string;
  name: string;
  scoreMillis: number;
};

export type SocialProfileMatch = {
  similarity: number;
  compatibility: SocialCompatibility | null;
};

export function matchSocialProfiles(
  viewer: readonly SocialProfileInterest[],
  candidate: readonly SocialProfileInterest[],
): SocialProfileMatch {
  const viewerPositive = viewer.filter((item) => item.scoreMillis > 0);
  const candidatePositive = candidate.filter((item) => item.scoreMillis > 0);
  if (
    viewerPositive.length < SOCIAL_COMPATIBILITY_THRESHOLDS.minimumPositiveInterests ||
    candidatePositive.length < SOCIAL_COMPATIBILITY_THRESHOLDS.minimumPositiveInterests
  ) {
    return { similarity: 0, compatibility: null };
  }

  const candidateByInterest = new Map(
    candidatePositive.map((item) => [item.interestId, item] as const),
  );
  const viewerMagnitude = Math.sqrt(
    viewerPositive.reduce((total, item) => total + item.scoreMillis ** 2, 0),
  );
  const candidateMagnitude = Math.sqrt(
    candidatePositive.reduce((total, item) => total + item.scoreMillis ** 2, 0),
  );
  if (viewerMagnitude === 0 || candidateMagnitude === 0) {
    return { similarity: 0, compatibility: null };
  }

  let dotProduct = 0;
  const overlap: { name: string; strength: number }[] = [];
  for (const item of viewerPositive) {
    const other = candidateByInterest.get(item.interestId);
    if (!other) continue;
    const strength = item.scoreMillis * other.scoreMillis;
    dotProduct += strength;
    overlap.push({ name: item.name, strength });
  }
  const similarity = dotProduct / (viewerMagnitude * candidateMagnitude);
  if (
    similarity < SOCIAL_COMPATIBILITY_THRESHOLDS.minimumSimilarity ||
    overlap.length === 0
  ) {
    return { similarity, compatibility: null };
  }

  const level: SocialCompatibilityLevel =
    similarity >= SOCIAL_COMPATIBILITY_THRESHOLDS.veryCompatible
      ? 'very_compatible'
      : similarity >= SOCIAL_COMPATIBILITY_THRESHOLDS.compatible
        ? 'compatible'
        : 'some_common_points';

  return {
    similarity,
    compatibility: {
      level,
      commonInterests: overlap
        .sort(
          (left, right) =>
            right.strength - left.strength ||
            (left.name < right.name ? -1 : left.name > right.name ? 1 : 0),
        )
        .slice(0, SOCIAL_COMPATIBILITY_THRESHOLDS.commonInterestLimit)
        .map((item) => item.name),
    },
  };
}
