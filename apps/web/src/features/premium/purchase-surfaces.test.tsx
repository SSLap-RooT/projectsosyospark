import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getMessages } from '../locale';
import { ShowcaseItemFormModal } from '../showcase/showcase-item-form-modal';
import * as showcaseApi from '../showcase/showcase-api';
import { PremiumPage } from './premium-pages';

vi.mock('./premium-api', () => ({
  fetchPremiumPlans: async () => [
    {
      publicId: '00000000-0000-4000-8000-000000000001',
      code: 'monthly',
      active: true,
      priceKurus: '20000',
      durationDays: 30,
    },
  ],
  fetchPremiumStatus: async () => ({
    isPremium: false,
    premiumExpiresAt: null,
    groupCreationLimit: 1,
    postMediaLimit: 3,
    standardGroupCreationLimit: 1,
    premiumGroupCreationLimit: 3,
    standardPostMediaLimit: 3,
    premiumPostMediaLimit: 5,
    activeSubscriptionPublicId: null,
    showcaseEnabled: true,
    dailyStoryLimit: 2,
    adFree: false,
  }),
  fetchPremiumHistory: async () => [],
}));
vi.mock('../uploads/upload-guidance', () => ({ UploadGuidance: () => null }));
vi.mock('../showcase/showcase-api', async (original) => ({
  ...(await original<typeof showcaseApi>()),
  createShowcaseItem: vi.fn(async () => ({ publicId: '00000000-0000-4000-8000-000000000002' })),
}));
beforeEach(() => vi.clearAllMocks());
afterEach(() => vi.unstubAllGlobals());

describe('purchase and showcase dialog surfaces', () => {
  it('opens the selected premium plan in a labelled dialog and restores focus on dismissal', async () => {
    render(<PremiumPage locale="tr" />);
    const user = userEvent.setup();
    const buy = await screen.findByRole('button', { name: 'iyzico ile satın al' });
    await user.click(buy);
    const dialog = await screen.findByRole('dialog', { name: 'Premium · Aylık' });
    expect(within(dialog).getByLabelText('T.C. Kimlik Numarası')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Fatura adresi')).toBeInTheDocument();
    expect(within(dialog).getByText('30 gün')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(buy).toHaveFocus();
  });

  it('submits the accessible showcase form with an exact decimal price', async () => {
    const saved = vi.fn();
    render(
      <ShowcaseItemFormModal
        locale="tr"
        messages={getMessages('tr')}
        onClose={vi.fn()}
        onSaved={saved}
      />,
    );
    const user = userEvent.setup();
    const t = getMessages('tr').showcase;
    expect(screen.getByRole('dialog', { name: t.createTitle })).toBeInTheDocument();
    await user.type(screen.getByLabelText(t.formTitleLabel), 'El yapımı kupa');
    await user.type(screen.getByLabelText(t.formPriceLabel), '19,95');
    await user.type(
      screen.getByLabelText(t.formDescriptionLabel),
      'El yapımı seramik kupa, yeni ve kullanılmamış.',
    );
    await user.click(screen.getByRole('button', { name: 'Kaydet' }));
    await waitFor(() => expect(saved).toHaveBeenCalledOnce());
    expect(showcaseApi.createShowcaseItem).toHaveBeenCalledWith(
      expect.objectContaining({ priceKurus: '1995', title: 'El yapımı kupa' }),
    );
  });
});
