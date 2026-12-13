import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as adminApi from './admin-api';
import { AdminPage } from './admin-pages';
import {
  fetchAdminPremiumPlans,
  fetchPremiumSettings,
  updateAdminPremiumPlan,
  updatePremiumSettings,
} from './admin-api';

vi.mock('./admin-api', async (original) => ({
  ...(await original<typeof adminApi>()),
  fetchAdminPremiumPlans: vi.fn(),
  fetchPremiumSettings: vi.fn(),
  updateAdminPremiumPlan: vi.fn(),
  updatePremiumSettings: vi.fn(),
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
    standardDailyStoryLimit: 2,
    premiumDailyStoryLimit: 5,
    premiumAdFree: true,
    premiumBadgeEnabled: true,
    standardInterestPostDailyLimit: 3,
    premiumInterestPostDailyLimit: 6,
  });
});

describe('AdminPage premium fiyat düzenleme', () => {
  it('standart ve premium günlük serbest paylaşım haklarını düzenler', async () => {
    vi.mocked(fetchAdminPremiumPlans).mockResolvedValue([plan]);
    vi.mocked(updatePremiumSettings).mockResolvedValue({
      ...(await fetchPremiumSettings()),
      standardInterestPostDailyLimit: 4,
      premiumInterestPostDailyLimit: 8,
    });
    const user = userEvent.setup();
    render(<AdminPage locale="tr" view="premium" />);
    const standard = await screen.findByLabelText('Standart günlük serbest paylaşım hakkı');
    const premium = screen.getByLabelText('Premium günlük serbest paylaşım hakkı');
    expect(standard).toHaveValue(3);
    expect(premium).toHaveValue(6);
    await user.clear(standard);
    await user.type(standard, '4');
    await user.clear(premium);
    await user.type(premium, '8');
    await user.click(within(standard.closest('form')!).getByRole('button', { name: 'Kaydet' }));
    expect(updatePremiumSettings).toHaveBeenCalledWith(
      expect.objectContaining({
        standardInterestPostDailyLimit: 4,
        premiumInterestPostDailyLimit: 8,
      }),
    );
    expect(await screen.findByText('Kaydedildi.')).toBeInTheDocument();
  });
  it('saves benefits including unchecked toggles and rejects inconsistent limits', async () => {
    vi.mocked(fetchAdminPremiumPlans).mockResolvedValue([plan]);
    vi.mocked(updatePremiumSettings).mockResolvedValue({
      ...(await fetchPremiumSettings()),
      premiumAdFree: false,
      showcaseEnabled: false,
      premiumBadgeEnabled: false,
      premiumDailyStoryLimit: 9,
    });
    const user = userEvent.setup();
    render(<AdminPage locale="tr" view="premium" />);
    const ads = await screen.findByLabelText('Reklamsız kullanım');
    expect(ads).toBeChecked();
    await user.click(ads);
    await user.click(screen.getByLabelText('Kişisel Vitrin'));
    await user.click(screen.getByLabelText('Premium üye rozeti'));
    const stories = screen.getByLabelText('Premium günlük hikâye limiti');
    const save = within(ads.closest('form')!).getByRole('button', { name: 'Kaydet' });
    await user.clear(stories);
    await user.type(stories, '1');
    await user.click(save);
    expect(updatePremiumSettings).not.toHaveBeenCalled();
    await user.clear(stories);
    await user.type(stories, '9');
    await user.click(save);
    expect(updatePremiumSettings).toHaveBeenCalledWith(
      expect.objectContaining({
        premiumAdFree: false,
        showcaseEnabled: false,
        premiumBadgeEnabled: false,
        premiumDailyStoryLimit: 9,
      }),
    );
    expect(await screen.findByText('Kaydedildi.')).toBeInTheDocument();
  });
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
