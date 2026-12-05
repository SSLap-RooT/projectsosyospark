import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PublicOrganizationPreviewPage } from './public-preview';

const id = '00000000-0000-4000-8000-000000000001';

describe('public business profile', () => {
  it('lets visitors inspect the catalog and asks for login when following', () => {
    render(
      <PublicOrganizationPreviewPage
        locale="tr"
        preview={{
          publicId: id,
          organizationPublicId: id,
          slug: 'merkez-lokantasi',
          type: 'business',
          displayName: 'Merkez Lokantası',
          description: 'Ev yemekleri',
          addressText: 'Merkez sokak',
          publicPhone: null,
          publicEmail: null,
          websiteUrl: null,
          logoUrl: null,
          coverUrl: null,
          verified: true,
          provinceName: 'Amasya',
          provinceSlug: 'amasya',
          districtName: 'Merkez',
          districtSlug: 'merkez',
          followerCount: 0,
        }}
        catalog={{
          menu: [
            {
              publicId: id,
              name: 'Yemekler',
              active: true,
              position: 0,
              items: [
                {
                  publicId: id,
                  name: 'Mercimek çorbası',
                  description: null,
                  imageUrl: null,
                  priceKurus: 6500,
                  active: true,
                  position: 0,
                },
              ],
            },
          ],
          gallery: [{ publicId: id, altText: 'Bahçe', imageUrl: '/gallery.webp', position: 0 }],
          campaigns: [
            {
              publicId: id,
              title: 'Öğle menüsü indirimi',
              benefitText: 'Yüzde 10 indirim',
              endsAt: '2026-12-31T12:00:00.000Z',
            },
          ],
        }}
      />,
    );

    expect(screen.getByRole('link', { name: 'Menü' })).toHaveAttribute('href', '#menu');
    expect(screen.getByRole('link', { name: 'Galeri' })).toHaveAttribute('href', '#gallery');
    expect(screen.getByRole('link', { name: 'Kampanyalar' })).toHaveAttribute('href', '#campaigns');
    expect(screen.getByText('Mercimek çorbası')).toBeVisible();
    expect(screen.getByText('65,00 ₺')).toBeVisible();
    expect(screen.getByRole('img', { name: 'Bahçe' })).toHaveAttribute('src', '/gallery.webp');
    expect(screen.getByRole('link', { name: 'Öğle menüsü indirimi' })).toHaveAttribute(
      'href',
      `/kampanyalar/${id}`,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Takip et' }));
    expect(screen.getByRole('dialog')).toBeVisible();
  });
});
