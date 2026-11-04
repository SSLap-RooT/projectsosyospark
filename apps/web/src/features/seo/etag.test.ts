import { describe, expect, it } from 'vitest';

import { ifNoneMatchSatisfied, weakEtag } from './etag';

describe('weakEtag', () => {
  it('is stable for identical bodies and differs when they change', () => {
    expect(weakEtag('<urlset/>')).toBe(weakEtag('<urlset/>'));
    expect(weakEtag('<urlset/>')).not.toBe(weakEtag('<urlset><url/></urlset>'));
  });

  it('is marked weak and quoted, as the header requires', () => {
    expect(weakEtag('x')).toMatch(/^W\/"[^"]+"$/);
  });
});

describe('ifNoneMatchSatisfied', () => {
  const etag = weakEtag('body');

  it('matches an absent or unrelated header', () => {
    expect(ifNoneMatchSatisfied(null, etag)).toBe(false);
    expect(ifNoneMatchSatisfied('', etag)).toBe(false);
    expect(ifNoneMatchSatisfied('W/"other"', etag)).toBe(false);
  });

  it('matches the same tag, with or without the weak prefix', () => {
    expect(ifNoneMatchSatisfied(etag, etag)).toBe(true);
    expect(ifNoneMatchSatisfied(etag.replace('W/', ''), etag)).toBe(true);
    expect(ifNoneMatchSatisfied(etag.replace('W/', '').replace('"', 'W/"'), etag)).toBe(true);
  });

  it('finds the tag inside a list, and honours the wildcard', () => {
    expect(ifNoneMatchSatisfied(`"a", ${etag}, "b"`, etag)).toBe(true);
    expect(ifNoneMatchSatisfied('*', etag)).toBe(true);
  });
});
