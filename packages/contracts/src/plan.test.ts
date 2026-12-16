import { describe, it, expect } from 'vitest';
import { calendarFile, planInvitation } from './plan.js';
import { planUpdateSchema } from './discover.js';
import { invitationSchema } from './auth.js';

describe('local plans', () => {
  it('limits registration continuations to public detail routes', () => {
    expect(invitationSchema.safeParse('/gruplar/ilce-kitap').success).toBe(true);
    for (const path of [
      '//host',
      '/etkinlikler/abc?token=a',
      '/gruplar/../yonetim',
      '/biletlerim/abc',
    ])
      expect(invitationSchema.safeParse(path).success).toBe(false);
  });
  it('allows one to three distinct links and never copies ticket data', () => {
    const body = planInvitation('https://example.org', ['a', 'a', 'b', 'c', 'd']);
    expect(body.split('\n')).toHaveLength(4);
    expect(body).not.toContain('/d');
  });
  it('escapes calendar field boundaries and keeps UTC instants', () => {
    const data = calendarFile({
      title: 'Çay, kahve\r\nSUMMARY:yanlış',
      publicId: 'a',
      startsAt: '2026-10-11T00:30:00+03:00',
      endsAt: '2026-10-11T01:30:00+03:00',
      venueName: 'Giriş; 1',
    });
    const unfolded = data.replace(/\r\n /g, '');
    expect(unfolded).toContain('DTSTART:20261010T213000Z');
    expect(unfolded).toContain('LOCATION:Giriş\\; 1');
    expect(unfolded.match(/\r\nSUMMARY:/g)).toHaveLength(1);
  });
  it('does not accept extra recipient or location identifiers', () => {
    const prefs = { weekday: 1, period: 'evening', topic: 'Koşu', notify: true };
    expect(planUpdateSchema.safeParse(prefs).success).toBe(true);
    expect(planUpdateSchema.safeParse({ ...prefs, userId: 'b' }).success).toBe(false);
    expect(planUpdateSchema.safeParse({ ...prefs, weekday: 8 }).success).toBe(false);
  });
});
