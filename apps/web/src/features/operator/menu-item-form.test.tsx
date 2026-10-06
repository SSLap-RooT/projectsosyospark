import type { OrganizationMenuCategory } from '@sosyospark/contracts';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createMenuItem,
  updateMenuItem,
  uploadMenuItemImage,
} from '../organizations/organizations-api';
import { MenuItemForm } from './menu-item-form';

vi.mock('../organizations/organizations-api', () => ({
  createMenuItem: vi.fn(),
  updateMenuItem: vi.fn(),
  uploadMenuItemImage: vi.fn(),
}));
const orgId = '00000000-0000-4000-8000-000000000001';
const itemId = '00000000-0000-4000-8000-000000000003';
const category: OrganizationMenuCategory = {
  publicId: '00000000-0000-4000-8000-000000000002',
  name: 'Kahveler',
  position: 0,
  active: true,
  items: [],
};
beforeEach(() => vi.resetAllMocks());

describe('menu product save and image retry', () => {
  it('retries the photo against the saved product instead of creating a second product', async () => {
    const user = userEvent.setup();
    const close = vi.fn();
    const change = vi.fn();
    const categories = [
      {
        ...category,
        items: [
          {
            publicId: itemId,
            name: 'Filtre kahve',
            description: '',
            priceKurus: 12550,
            imageUrl: null,
            position: 0,
            active: true,
          },
        ],
      },
    ];
    vi.mocked(createMenuItem).mockResolvedValue({ categories, itemPublicId: itemId });
    vi.mocked(updateMenuItem).mockResolvedValue(categories);
    vi.mocked(uploadMenuItemImage)
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(categories);
    render(
      <MenuItemForm
        locale="tr"
        publicId={orgId}
        category={category}
        onChange={change}
        onClose={close}
      />,
    );
    await user.type(screen.getByLabelText('Ürün adı'), 'Filtre kahve');
    await user.type(screen.getByLabelText('Fiyat (₺)'), '125,50');
    const photo = new File(['png'], 'kahve.png', { type: 'image/png' });
    await user.upload(screen.getByLabelText(/Ürün görseli/), photo);
    const photoInput = screen.getByLabelText(/Ürün görseli/) as HTMLInputElement;
    expect(photoInput.files?.[0]).toBe(photo);
    await user.click(screen.getByRole('button', { name: 'Ürünü kaydet' }));
    expect(
      await screen.findByText(/Ürün kaydedildi, ancak görsel yüklenemedi/),
    ).toBeInTheDocument();
    expect(close).not.toHaveBeenCalled();
    expect(createMenuItem).toHaveBeenCalledWith(orgId, category.publicId, {
      name: 'Filtre kahve',
      description: '',
      priceKurus: 12550,
    });
    await user.click(screen.getByRole('button', { name: 'Ürünü kaydet' }));
    await waitFor(() => expect(close).toHaveBeenCalledOnce());
    expect(createMenuItem).toHaveBeenCalledOnce();
    expect(updateMenuItem).toHaveBeenCalledWith(
      orgId,
      itemId,
      expect.objectContaining({ priceKurus: 12550 }),
    );
    expect(uploadMenuItemImage).toHaveBeenNthCalledWith(2, orgId, itemId, photo);
  });

  it('rejects an oversized price before creating a product', async () => {
    const user = userEvent.setup();
    render(
      <MenuItemForm
        locale="tr"
        publicId={orgId}
        category={category}
        onChange={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    await user.type(screen.getByLabelText('Ürün adı'), 'Kahve');
    await user.type(screen.getByLabelText('Fiyat (₺)'), '1000000');
    await user.click(screen.getByRole('button', { name: 'Ürünü kaydet' }));
    expect(await screen.findByText(/Geçerli bir fiyat girin/)).toBeInTheDocument();
    expect(createMenuItem).not.toHaveBeenCalled();
  });
});
