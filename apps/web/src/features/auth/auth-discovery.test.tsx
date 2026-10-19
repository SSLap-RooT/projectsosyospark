import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthDiscoveryResponse } from '@sosyospark/contracts';
import { listDistricts, listProvinces } from './api';
import { fetchAuthDiscovery, resolveDiscoveryLocation } from './auth-discovery-api';
import { AuthDiscovery, DISCOVERY_LOCATION_KEY } from './auth-discovery';
import { authDiscoveryCopy } from './auth-discovery-copy';

vi.mock('./api', () => ({ listProvinces: vi.fn(), listDistricts: vi.fn() }));
vi.mock('./auth-discovery-api', () => ({
  fetchAuthDiscovery: vi.fn(),
  resolveDiscoveryLocation: vi.fn(),
}));

const city = {
  id: 'd024a4f4-3af1-4d91-8278-55651b4280e3',
  name: 'İstanbul',
  code: 34,
  slug: 'istanbul',
};
const otherCity = {
  ...city,
  id: 'd024a4f4-3af1-4d91-8278-55651b4280e5',
  name: 'Ankara',
  code: 6,
  slug: 'ankara',
};
const district = {
  id: 'd024a4f4-3af1-4d91-8278-55651b4280e4',
  provinceId: city.id,
  name: 'Kadıköy',
  code: 1421,
  slug: 'kadikoy',
};
const event = {
  slug: 'sehir-yuruyusu',
  title: 'Şehir yürüyüşü',
  startsAt: '2030-01-01T10:00:00Z',
  districtName: 'Kadıköy',
  venueName: 'Park',
  coverUrl: null,
};
const t = authDiscoveryCopy.tr;
const getPosition = vi.fn();

describe('AuthDiscovery', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.mocked(listProvinces).mockResolvedValue({ provinces: [city, otherCity] });
    vi.mocked(listDistricts).mockImplementation(async (id) => ({
      districts: id === city.id ? [district] : [],
    }));
    vi.mocked(fetchAuthDiscovery).mockResolvedValue({ events: [event], expandedToProvince: false });
    vi.mocked(resolveDiscoveryLocation).mockResolvedValue({ province: city, district });
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition: getPosition },
    });
  });

  it('does not ask for location permission or fetch events before a city is chosen', async () => {
    render(<AuthDiscovery locale="tr" />);
    expect(screen.getByRole('button', { name: t.choose })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    await userEvent.click(screen.getByRole('button', { name: t.choose }));
    expect(await screen.findByRole('option', { name: city.name })).toBeInTheDocument();
    expect(getPosition).not.toHaveBeenCalled();
    expect(fetchAuthDiscovery).not.toHaveBeenCalled();
    expect(screen.getByText(t.pickTitle)).toBeInTheDocument();
  });

  it('shows real events for the manually selected city and remembers only city/district IDs', async () => {
    const user = userEvent.setup();
    render(<AuthDiscovery locale="tr" />);
    await user.click(screen.getByRole('button', { name: t.choose }));
    await screen.findByRole('option', { name: city.name });
    await user.selectOptions(screen.getByRole('combobox', { name: t.city }), city.id);
    expect(await screen.findByRole('link', { name: `${event.title} · ${t.view}` })).toHaveAttribute(
      'href',
      '/etkinlikler/sehir-yuruyusu',
    );
    await waitFor(() =>
      expect(localStorage.getItem(DISCOVERY_LOCATION_KEY)).toBe(
        JSON.stringify({ provinceId: city.id }),
      ),
    );
    expect(getPosition).not.toHaveBeenCalled();
  });

  it('restores an explicitly chosen city/district and explains same-city fallback', async () => {
    localStorage.setItem(
      DISCOVERY_LOCATION_KEY,
      JSON.stringify({ provinceId: city.id, districtId: district.id }),
    );
    vi.mocked(fetchAuthDiscovery).mockResolvedValue({ events: [event], expandedToProvince: true });
    render(<AuthDiscovery locale="tr" />);
    expect(await screen.findByText(t.expanded)).toBeInTheDocument();
    expect(fetchAuthDiscovery).toHaveBeenCalledWith(
      { provinceId: city.id, districtId: district.id },
      expect.any(AbortSignal),
    );
    expect(await screen.findByRole('button', { name: /İstanbul \/ Kadıköy/ })).toBeInTheDocument();
  });

  it('uses browser location only after the visitor clicks and never stores coordinates', async () => {
    const user = userEvent.setup();
    getPosition.mockImplementation((success: PositionCallback) =>
      success({ coords: { latitude: 40.985, longitude: 29.035 } } as GeolocationPosition),
    );
    render(<AuthDiscovery locale="tr" />);
    await user.click(screen.getByRole('button', { name: t.choose }));
    await screen.findByRole('option', { name: city.name });
    await user.click(screen.getByRole('button', { name: t.useLocation }));
    await waitFor(() =>
      expect(resolveDiscoveryLocation).toHaveBeenCalledWith(
        40.985,
        29.035,
        expect.any(AbortSignal),
      ),
    );
    await waitFor(() =>
      expect(localStorage.getItem(DISCOVERY_LOCATION_KEY)).toBe(
        JSON.stringify({ provinceId: city.id, districtId: district.id }),
      ),
    );
    expect(localStorage.getItem(DISCOVERY_LOCATION_KEY)).not.toContain('latitude');
  });

  it('keeps manual selection usable when location permission is denied', async () => {
    const user = userEvent.setup();
    getPosition.mockImplementation((_success: PositionCallback, failure: PositionErrorCallback) =>
      failure({ code: 1 } as GeolocationPositionError),
    );
    render(<AuthDiscovery locale="tr" />);
    await user.click(screen.getByRole('button', { name: t.choose }));
    await screen.findByRole('option', { name: city.name });
    await user.click(screen.getByRole('button', { name: t.useLocation }));
    expect(await screen.findByText(t.locationDenied)).toBeInTheDocument();
    await user.selectOptions(screen.getByRole('combobox', { name: t.city }), city.id);
    expect(await screen.findByText(event.title)).toBeInTheDocument();
    expect(resolveDiscoveryLocation).not.toHaveBeenCalled();
  });

  it('shows an honest empty state and allows retry after a loading error', async () => {
    const user = userEvent.setup();
    vi.mocked(fetchAuthDiscovery)
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue({ events: [], expandedToProvince: false });
    render(<AuthDiscovery locale="tr" />);
    await user.click(screen.getByRole('button', { name: t.choose }));
    await screen.findByRole('option', { name: city.name });
    await user.selectOptions(screen.getByRole('combobox', { name: t.city }), city.id);
    await user.click(await screen.findByRole('button', { name: t.retry }));
    expect(await screen.findByText(t.emptyBody)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Etkinliği incele/ })).not.toBeInTheDocument();
  });

  it('ignores an older response if the visitor changes city before it finishes', async () => {
    let finishFirst!: (value: AuthDiscoveryResponse) => void;
    vi.mocked(fetchAuthDiscovery)
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finishFirst = resolve;
          }),
      )
      .mockResolvedValue({
        events: [{ ...event, title: 'Ankara planı' }],
        expandedToProvince: false,
      });
    const user = userEvent.setup();
    render(<AuthDiscovery locale="tr" />);
    await user.click(screen.getByRole('button', { name: t.choose }));
    await screen.findByRole('option', { name: city.name });
    await user.selectOptions(screen.getByRole('combobox', { name: t.city }), city.id);
    await waitFor(() => expect(fetchAuthDiscovery).toHaveBeenCalledTimes(1));
    await user.selectOptions(screen.getByRole('combobox', { name: t.city }), otherCity.id);
    expect(await screen.findByText('Ankara planı')).toBeInTheDocument();
    await act(async () => {
      finishFirst({ events: [event], expandedToProvince: false });
    });
    expect(screen.queryByText(event.title)).not.toBeInTheDocument();
    expect(vi.mocked(fetchAuthDiscovery).mock.calls[0]?.[1].aborted).toBe(true);
  });
});
