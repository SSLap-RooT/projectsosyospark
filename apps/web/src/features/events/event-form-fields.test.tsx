import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { searchEventVenues } from './events-api';
import { EventVenueFields, memberSchedule, SimpleEventSchedule } from './event-form-fields';

vi.mock('./events-api', () => ({ searchEventVenues: vi.fn() }));

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-10-07T21:05:00.000Z'));
  vi.mocked(searchEventVenues).mockReset();
});
afterEach(() => vi.useRealTimers());

describe('simple member schedule', () => {
  it('offers exactly today, tomorrow and the day after in Istanbul', () => {
    render(<SimpleEventSchedule locale="tr" />);
    expect(
      screen
        .getAllByRole('option')
        .map((option) => [option.textContent, option.getAttribute('value')]),
    ).toEqual([
      ['Bugün', '2026-10-08'],
      ['Yarın', '2026-10-09'],
      ['Ertesi gün', '2026-10-10'],
    ]);
    expect(screen.getByText(/kayıt etkinlik başladığında kapanır/)).toBeInTheDocument();
  });

  it('calculates the end and registration deadline from day, time and duration', () => {
    const form = new FormData();
    form.set('memberDay', '2026-10-09');
    form.set('memberTime', '23:30');
    form.set('memberDuration', '90');
    expect(memberSchedule(form)).toEqual({
      startsAt: '2026-10-09T20:30:00.000Z',
      endsAt: '2026-10-09T22:00:00.000Z',
      registrationDeadline: '2026-10-09T20:30:00.000Z',
    });
  });
});

describe('registered venue suggestions', () => {
  const venue = {
    publicId: '00000000-0000-4000-8000-000000000001',
    displayName: 'Ada Kafe',
    addressText: 'Atatürk Cad. 10',
    districtName: 'Muratpaşa',
  };

  async function search(value: string) {
    fireEvent.change(screen.getByRole('textbox', { name: 'Mekân' }), { target: { value } });
    await act(async () => vi.advanceTimersByTimeAsync(250));
  }

  it('debounces live matches, fills a selected address and permits manual edits', async () => {
    vi.mocked(searchEventVenues).mockResolvedValue([venue]);
    render(<EventVenueFields locale="tr" />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Mekân' }), { target: { value: 'A' } });
    await act(async () => vi.advanceTimersByTimeAsync(300));
    expect(searchEventVenues).not.toHaveBeenCalled();
    await search('Ada');
    expect(searchEventVenues).toHaveBeenCalledWith('Ada', expect.any(AbortSignal));
    fireEvent.click(screen.getByRole('button', { name: /Ada Kafe/ }));
    expect(screen.getByRole('textbox', { name: 'Mekân' })).toHaveValue('Ada Kafe');
    expect(screen.getByRole('textbox', { name: 'Adres' })).toHaveValue(venue.addressText);
    fireEvent.change(screen.getByRole('textbox', { name: 'Adres' }), {
      target: { value: 'Bahçe girişi' },
    });
    expect(screen.getByRole('textbox', { name: 'Adres' })).toHaveValue('Bahçe girişi');
    vi.mocked(searchEventVenues).mockResolvedValue([]);
    await search('Başka bir mekân');
    expect(screen.getByRole('status')).toHaveTextContent('Yazdığın adla devam edebilirsin');
    expect(screen.getByRole('textbox', { name: 'Mekân' })).toHaveValue('Başka bir mekân');
  });

  it('aborts an outdated search and ignores its late response', async () => {
    let resolveOld!: (value: (typeof venue)[]) => void;
    vi.mocked(searchEventVenues).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveOld = resolve;
        }),
    );
    render(<EventVenueFields locale="tr" />);
    await search('Ada');
    const oldSignal = vi.mocked(searchEventVenues).mock.calls[0]![1]!;
    vi.mocked(searchEventVenues).mockResolvedValue([]);
    await search('Yeni');
    expect(oldSignal.aborted).toBe(true);
    await act(async () => resolveOld([venue]));
    expect(screen.queryByRole('button', { name: /Ada Kafe/ })).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Mekân' })).toHaveValue('Yeni');
  });

  it('keeps manual entry usable when the search service fails', async () => {
    vi.mocked(searchEventVenues).mockRejectedValue(new Error('Unavailable'));
    render(<EventVenueFields locale="tr" />);
    await search('Kendi mekânım');
    expect(screen.getByRole('status')).toHaveTextContent('Mekân ve adresi kendin yazabilirsin');
    expect(screen.getByRole('textbox', { name: 'Mekân' })).toHaveValue('Kendi mekânım');
  });
});
