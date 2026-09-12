import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('location controller boundary', () => {
  it('does not contain raw geo column filtering in controllers', () => {
    const controller = readFileSync(new URL('./locations.controller.ts', import.meta.url), 'utf8');

    expect(controller).not.toContain('province_id');
    expect(controller).not.toContain('district_id');
  });
});
