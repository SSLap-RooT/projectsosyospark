import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PassportAttendance } from '@sosyospark/contracts';
import { attendancePages, latestBadges, PassportBook } from './passport-book';

const profile = { displayName: 'Ada', avatarUrl: null, memberSince: '2026-01-01T00:00:00.000Z' };
const events = (count: number): PassportAttendance[] =>
  Array.from({ length: count }, (_, i) => ({
    title: `Etkinlik ${i}`,
    startsAt: '2026-09-01T12:00:00.000Z',
    verifiedAt: '2026-09-01T13:00:00.000Z',
    venueName: null,
    province: null,
    district: null,
  }));
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
async function click(name: string) {
  fireEvent.click(screen.getByRole('button', { name }));
  await act(() => vi.runAllTimersAsync());
}
describe('Pasaport nesnesi ve dinamik sayfalar', () => {
  it('replaces outgoing content immediately during forward and backward animation', async () => {
    vi.mocked(window.matchMedia).mockReturnValue({ matches: false } as MediaQueryList);
    render(<PassportBook profile={profile} badges={[]} attendance={events(1)} />);
    await click('SosyoSpark pasaportunu aç');
    fireEvent.click(screen.getByRole('button', { name: 'Sonraki →' }));
    expect(screen.queryByText('Ada')).not.toBeInTheDocument();
    expect(screen.getAllByText('Henüz kazanılmış rozet yok.').length).toBeGreaterThan(0);
    expect(screen.getByRole('status')).toHaveTextContent('Sayfa 2 / 3');
    expect(screen.getByRole('button', { name: 'Sonraki →' })).toBeDisabled();
    await act(() => vi.advanceTimersByTimeAsync(850));
    fireEvent.click(screen.getByRole('button', { name: '← Önceki' }));
    expect(screen.queryByText('Henüz kazanılmış rozet yok.')).not.toBeInTheDocument();
    expect(screen.getAllByText('Ada').length).toBeGreaterThan(0);
    await act(() => vi.advanceTimersByTimeAsync(850));
    expect(screen.getByRole('status')).toHaveTextContent('Sayfa 1 / 3');
  });
  it.each([0, 1, 3, 5, 10, 15, 20, 40, 65])('%i etkinliğin tamamını kayıpsız sayfalar', (count) => {
    const entries = events(count);
    const pages = attendancePages(entries);
    expect(pages.flat()).toEqual(entries);
    expect(pages.length).toBe(Math.max(1, Math.ceil(count / 3)));
    expect(pages.every((page) => page.length <= 3)).toBe(true);
  });
  it.each([0, 5, 11, 12, 25])('%i rozetten yalnız son 12 gerçek kazanım', (count) => {
    const badges = Array.from({ length: count }, (_, i) => ({
      slug: `b${i}`,
      title: `Rozet ${i}`,
      earnedAt: new Date(2026, 0, i + 1).toISOString(),
      iconUrl: null,
    }));
    expect(latestBadges(badges).length).toBe(Math.min(count, 12));
    if (count) expect(latestBadges(badges)[0]?.slug).toBe(`b${count - 1}`);
  });
  it('kapak, tek sayfa, klavye, boş durum, reduced-motion ve kapanış odağı', async () => {
    render(<PassportBook profile={profile} badges={[]} attendance={[]} />);
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
    await click('SosyoSpark pasaportunu aç');
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(screen.queryByText('Doğum Tarihi')).not.toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Sonraki →' }), { key: 'ArrowRight' });
    await act(() => vi.runAllTimersAsync());
    expect(screen.getByText('Henüz kazanılmış rozet yok.')).toBeVisible();
    await click('Sonraki →');
    expect(screen.getByText('Henüz doğrulanmış etkinlik katılımı yok.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Sonraki →' })).toBeDisabled();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Pasaportu kapat' }), { key: 'Escape' });
    await act(() => vi.runAllTimersAsync());
    expect(screen.getByRole('button', { name: 'SosyoSpark pasaportunu aç' })).toHaveFocus();
  });
  it('40+ etkinliğin tüm sayfalarına mobilde ulaşılır', async () => {
    render(<PassportBook profile={profile} badges={[]} attendance={events(43)} />);
    await click('SosyoSpark pasaportunu aç');
    const seen = new Set<string>();
    while (!screen.getByRole('button', { name: 'Sonraki →' }).hasAttribute('disabled')) {
      await click('Sonraki →');
      screen
        .queryAllByRole('heading', { name: /^Etkinlik \d+$/ })
        .forEach((heading) => seen.add(heading.textContent!));
    }
    expect(seen.size).toBe(43);
  });
  it('desktop mevcut içerik genişliğinde çift sayfa, eksik owner alanları', async () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 780,
    } as DOMRect);
    render(
      <PassportBook
        profile={{ ...profile, birthDate: null, province: null, district: null }}
        badges={[]}
        attendance={events(7)}
      />,
    );
    await click('SosyoSpark pasaportunu aç');
    expect(screen.getAllByRole('article')).toHaveLength(2);
    expect(screen.getAllByText('Belirtilmedi')).toHaveLength(2);
    await click('Sonraki →');
    expect(screen.getByRole('status')).toHaveTextContent('Sayfa 3–4 / 5');
    await click('Sonraki →');
    expect(screen.getByText('Etkinlik 6')).toBeVisible();
    vi.restoreAllMocks();
  });
});
