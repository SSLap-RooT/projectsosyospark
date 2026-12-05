import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listDistricts, listProvinces } from '../auth/api';
import { resolveDiscoveryLocation } from '../auth/auth-discovery-api';
import {
  readDiscoveryLocation,
  rememberDiscoveryLocation,
} from '../auth/discovery-location-preference';
import { LocationLaunch } from './location-launch';

const router = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('../auth/api', () => ({ listProvinces: vi.fn(), listDistricts: vi.fn() }));
vi.mock('../auth/auth-discovery-api', () => ({ resolveDiscoveryLocation: vi.fn() }));

const province = {
  id: 'd024a4f4-3af1-4d91-8278-55651b4280e3',
  code: 5,
  name: 'Amasya',
  slug: 'amasya',
};
const district = {
  id: 'd024a4f4-3af1-4d91-8278-55651b4280e4',
  provinceId: province.id,
  code: 1,
  name: 'Merkez',
  slug: 'merkez',
};
const saved = { provinceId: province.id, districtId: district.id };
const getPosition = vi.fn();

describe('installed app launch', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null)),
    );
    vi.stubGlobal('navigator', { geolocation: { getCurrentPosition: getPosition } });
    vi.mocked(listProvinces).mockResolvedValue({ provinces: [province] });
    vi.mocked(listDistricts).mockResolvedValue({ districts: [district] });
    getPosition.mockImplementation((_success, failure) => failure({ code: 1 }));
  });

  afterEach(() => vi.unstubAllGlobals());

  it('uses the detected district and remembers its IDs for future launches', async () => {
    getPosition.mockImplementation((success) =>
      success({ coords: { latitude: 40.65, longitude: 35.83 } }),
    );
    vi.mocked(resolveDiscoveryLocation).mockResolvedValue({ province, district });
    render(<LocationLaunch accountArea={null} accountPath="/" />);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/sehir/amasya/merkez'));
    expect(readDiscoveryLocation()).toEqual(saved);
  });

  it('uses the last district if location access is denied', async () => {
    rememberDiscoveryLocation(saved);
    render(<LocationLaunch accountArea={null} accountPath="/" />);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/sehir/amasya/merkez'));
    expect(resolveDiscoveryLocation).not.toHaveBeenCalled();
  });

  it('shows the chosen region if neither hub exists', async () => {
    rememberDiscoveryLocation(saved);
    vi.mocked(fetch).mockResolvedValue(new Response(null, { status: 404 }));
    render(<LocationLaunch accountArea={null} accountPath="/" />);
    expect(await screen.findByRole('heading', { name: 'Amasya / Merkez' })).toBeVisible();
    expect(router.replace).not.toHaveBeenCalled();
  });
});
