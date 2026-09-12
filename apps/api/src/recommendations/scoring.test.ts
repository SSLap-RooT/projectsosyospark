import { describe, expect, it } from 'vitest';
import {
  aggregateInterestScores,
  behaviorSignal,
  combineRecommendationScore,
  freshnessSignal,
  geographySignal,
  interestOverlap,
  isSensitiveSlug,
  socialSignal,
} from './scoring.js';

describe('recommendation scoring', () => {
  it('aggregates positive and negative option weights', () => {
    const scores = aggregateInterestScores([
      { interestId: 'tech', weightMillis: 900 },
      { interestId: 'tech', weightMillis: 200 },
      { interestId: 'football', weightMillis: -800 },
    ]);
    expect(scores.get('tech')).toBe(1000);
    expect(scores.get('football')).toBe(-800);
  });

  it('raises score for matching interests and lowers it for dislikes', () => {
    const user = new Map([
      ['technology', 920],
      ['football', -400],
    ]);
    expect(interestOverlap(user, ['technology'])).toBeGreaterThan(0.8);
    expect(interestOverlap(user, ['football'])).toBeLessThan(0);
  });

  it('treats verified attendance as stronger than self-present, and self-present stronger than join', () => {
    expect(behaviorSignal(1, 0, 0)).toBeGreaterThan(behaviorSignal(0, 1, 0));
    expect(behaviorSignal(0, 1, 0)).toBeGreaterThan(behaviorSignal(0, 0, 1));
  });

  it('prefers same-district geography over province-only', () => {
    expect(geographySignal(true, true)).toBeGreaterThan(geographySignal(false, true));
  });

  it('scores fresher events higher', () => {
    expect(freshnessSignal(12)).toBeGreaterThan(freshnessSignal(24 * 10));
  });

  it('combines signals with fixed weights', () => {
    const high = combineRecommendationScore({
      interest: 0.9,
      geography: 1,
      social: 1,
      freshness: 1,
      behavior: 1,
    });
    const low = combineRecommendationScore({
      interest: -0.4,
      geography: 0.55,
      social: 0,
      freshness: 0.15,
      behavior: 0,
    });
    expect(high).toBeGreaterThan(low);
  });

  it('rejects sensitive taxonomy slugs', () => {
    expect(isSensitiveSlug('religion')).toBe(true);
    expect(isSensitiveSlug('technology')).toBe(false);
  });

  it('scores social proof from friend participation', () => {
    expect(socialSignal(3)).toBe(1);
    expect(socialSignal(0)).toBe(0);
  });
});
