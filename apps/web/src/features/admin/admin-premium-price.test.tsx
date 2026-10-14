import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as adminApi from './admin-api';
import { AdminPage } from './admin-pages';
import { fetchAdminPremiumPlans, fetchPremiumSettings, updateAdminPremiumPlan } from './admin-api';

vi.mock('./admin-api', async (original) => ({
  ...(await original<typeof adminApi>()),
  fetchAdminPremiumPlans: vi.fn(),
  fetchPremiumSettings: vi.fn(),
  updateAdminPremiumPlan: vi.fn(),
}));

const plan = {
  publicId: '00000000-0000-4000-8000-000000000001',
  code: 'monthly' as const,
  active: true,
  priceKurus: '19999',
  durationDays: 30,
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(fetchPremiumSettings).mockResolvedValue({
    standardGroupCreationLimit: 1,
    premiumGroupCreationLimit: 5,
    standardPostMediaLimit: 2,
    premiumPostMediaLimit: 4,
    showcaseEnabled: true,
    dailyStoryLimit: 2,
    adFree: false,
  });
});

describe('AdminPage premium fiyat düzenleme', () => {
  it('fiyatı lira olarak düzenleyip kuruşa çevirerek kaydeder', async () => {
    vi.mocked(fetchAdminPremiumPlans).mockResolvedValue([plan]);
    vi.mocked(updateAdminPremiumPlan).mockResolvedValue([{ ...plan, priceKurus: '24999' }]);
    const user = userEvent.setup();
    render(<AdminPage locale="tr" view="premium" />);
    await screen.findByText('199,99 ₺');
    await user.click(screen.getByRole('button', { name: 'Fiyatı düzenle' }));
    const input = screen.getByLabelText('Fiyat (₺)');
    await user.clear(input);
    await user.type(input, '249,99');
    const form = input.closest('form')!;
    await user.click(within(form).getByRole('button', { name: 'Kaydet' }));
    expect(updateAdminPremiumPlan).toHaveBeenCalledWith(plan.publicId, { priceKurus: '24999' });
    expect(await screen.findByText('249,99 ₺')).toBeInTheDocument();
  });

  it('geçersiz fiyat girişini sunucuya göndermeden reddeder', async () => {
    vi.mocked(fetchAdminPremiumPlans).mockResolvedValue([plan]);
    const user = userEvent.setup();
    render(<AdminPage locale="tr" view="premium" />);
    await screen.findByText('199,99 ₺');
    await user.click(screen.getByRole('button', { name: 'Fiyatı düzenle' }));
    const input = screen.getByLabelText('Fiyat (₺)');
    await user.clear(input);
    await user.type(input, 'bedava');
    await user.click(within(input.closest('form')!).getByRole('button', { name: 'Kaydet' }));
    expect(await screen.findByText('Geçerli bir fiyat girin (ör. 99,99).')).toBeInTheDocument();
    expect(updateAdminPremiumPlan).not.toHaveBeenCalled();
  });
});
