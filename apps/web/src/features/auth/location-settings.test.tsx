import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserLocation } from '@sosyospark/contracts';
import type * as AuthApi from './api';
import { getMessages } from '../locale';
import {
  changeLocation,
  getPendingLocationChangeRequest,
  listDistricts,
  listProvinces,
} from './api';
import { LocationSettings } from './location-settings';
import { LocationCombobox } from './location-combobox';

vi.mock('./api', async (importOriginal) => ({
  ...(await importOriginal<typeof AuthApi>()),
  changeLocation: vi.fn(),
  getPendingLocationChangeRequest: vi.fn(),
  listProvinces: vi.fn(),
  listDistricts: vi.fn(),
}));

const provinceId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const districtId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const location: UserLocation = {
  userId: provinceId,
  provinceId,
  districtId,
  provinceName: 'Antalya',
  provinceSlug: 'antalya',
  districtName: 'Muratpaşa',
  districtSlug: 'muratpasa',
  locationChangedAt: new Date(Date.now() - 25 * 86_400_000).toISOString(),
  nextLocationChangeAt: new Date(Date.now() + 5 * 86_400_000).toISOString(),
  canChangeLocation: false,
  remainingWaitSeconds: 5 * 86_400,
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getPendingLocationChangeRequest).mockResolvedValue({ request: null });
  vi.mocked(listProvinces).mockResolvedValue({
    provinces: [{ id: provinceId, code: 7, name: 'Antalya', slug: 'antalya' }],
  });
  vi.mocked(listDistricts).mockResolvedValue({
    districts: [{ id: districtId, provinceId, code: 1, name: 'Kepez', slug: 'kepez' }],
  });
});

describe('location settings', () => {
  it('shows the remaining wait and prevents an early request', async () => {
    render(
      <LocationSettings locale="tr" messages={getMessages('tr')} initialLocation={location} />,
    );
    expect(screen.getByRole('status')).toHaveTextContent(
      'Konum değişikliği için 30 günlük bekleme kuralı vardır. Kalan gün: 5.',
    );
    await waitFor(() => expect(getPendingLocationChangeRequest).toHaveBeenCalled());
    expect(screen.getByRole('combobox', { name: 'Yeni İl' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Konum Değişikliği Talebi Gönder' })).toBeDisabled();
    expect(changeLocation).not.toHaveBeenCalled();
  });

  it('opens a searchable list outside a clipping container and supports keyboard selection', async () => {
    const onValueChange = vi.fn();
    const actor = userEvent.setup();
    const { container } = render(
      <div style={{ overflow: 'hidden', height: 80 }}>
        <LocationCombobox
          label="Yeni İl"
          value=""
          onValueChange={onValueChange}
          options={[
            { value: provinceId, label: 'Antalya' },
            { value: districtId, label: 'İzmir' },
          ]}
        />
      </div>,
    );
    const input = screen.getByRole('combobox');
    await actor.click(input);
    const list = screen.getByRole('listbox');
    expect(container).not.toContainElement(list);
    expect(document.body).toContainElement(list);
    await actor.type(input, 'izmi');
    expect(screen.queryByRole('option', { name: 'Antalya' })).not.toBeInTheDocument();
    await actor.keyboard('{ArrowDown}{Enter}');
    expect(onValueChange).toHaveBeenCalledWith(districtId);
    expect(input).toHaveAttribute('aria-expanded', 'false');
    await actor.click(input);
    await actor.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });
});
