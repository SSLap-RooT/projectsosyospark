import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { getMessages } from '../locale';
import { OnboardingLocation } from './onboarding-location';

const replace = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('./api', () => ({
  AuthApiError: class AuthApiError extends Error {
    code: string;
    constructor(code: string) {
      super(code);
      this.code = code;
    }
  },
  listProvinces: vi.fn(async () => ({
    provinces: [{ id: 'province-1', code: 7, name: 'Antalya', slug: 'antalya' }],
  })),
  listDistricts: vi.fn(async () => ({
    districts: [
      {
        id: 'district-1',
        provinceId: 'province-1',
        code: 123,
        name: 'Muratpaşa',
        slug: 'muratpasa',
      },
    ],
  })),
  selectInitialLocation: vi.fn(async () => ({
    ok: true,
    location: {
      userId: '00000000-0000-0000-0000-000000000001',
      provinceId: 'province-1',
      districtId: 'district-1',
      provinceSlug: 'antalya',
      districtSlug: 'muratpasa',
      provinceName: 'Antalya',
      districtName: 'Muratpaşa',
      locationChangedAt: '2026-01-01T00:00:00.000Z',
      nextLocationChangeAt: '2026-01-31T00:00:00.000Z',
      canChangeLocation: false,
      remainingWaitSeconds: 100,
    },
  })),
}));

describe('OnboardingLocation', () => {
  beforeAll(() => {
    Element.prototype.hasPointerCapture ??= () => false;
    Element.prototype.setPointerCapture ??= () => undefined;
    Element.prototype.releasePointerCapture ??= () => undefined;
    Element.prototype.scrollIntoView ??= () => undefined;
  });

  beforeEach(() => {
    replace.mockClear();
  });

  it('submits selected location and redirects to localized district route', async () => {
    const user = userEvent.setup();
    render(<OnboardingLocation locale="en" messages={getMessages('en')} />);

    await user.click(await screen.findByRole('combobox', { name: /province/i }));
    await user.click(await screen.findByRole('option', { name: 'Antalya' }));

    await user.click(await screen.findByRole('combobox', { name: /district/i }));
    await user.click(await screen.findByRole('option', { name: 'Muratpaşa' }));

    await user.click(screen.getByRole('button', { name: /save location/i }));

    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith('/en/antalya/muratpasa');
    });
  });
});
