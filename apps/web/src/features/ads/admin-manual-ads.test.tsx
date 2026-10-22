import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { supportRequest } from '../support/support-api';
import { AdminAdsPage } from './admin-manual-ads';
import { AdminRoleProvider } from '../admin/admin-role';
import { listProvinces } from '../auth/api';

vi.mock('../support/support-api', () => ({ supportRequest: vi.fn() }));
vi.mock('../auth/api', () => ({ listProvinces: vi.fn(), listDistricts: vi.fn() }));
const businessId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const adId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ad = {
  publicId: adId,
  organizationProfilePublicId: businessId,
  organizationName: 'Local cafe',
  title: 'Coffee offer',
  body: 'Visit our local cafe',
  active: true,
  targetScope: 'district',
  imageUrl: null,
};

describe('manual ad management', () => {
  beforeEach(() => {
    vi.mocked(listProvinces).mockResolvedValue({ provinces: [] });
    vi.mocked(supportRequest).mockReset();
    vi.mocked(supportRequest).mockImplementation(async (path, body) => {
      if (body) return { publicId: adId };
      if (path.endsWith('/businesses'))
        return {
          businesses: [
            { publicId: businessId, name: 'Local cafe', location: 'Antalya / Muratpaşa' },
          ],
        };
      return { ads: [ad] };
    });
  });

  it('edits content and publication status without purchase or price fields', async () => {
    render(
      <AdminRoleProvider role="super_admin">
        <AdminAdsPage locale="tr" />
      </AdminRoleProvider>,
    );
    const actor = userEvent.setup();
    await actor.click(await screen.findByRole('button', { name: 'Düzenle' }));
    expect(screen.getByLabelText('Reklam başlığı')).toHaveValue('Coffee offer');
    await actor.clear(screen.getByLabelText('Reklam başlığı'));
    await actor.type(screen.getByLabelText('Reklam başlığı'), 'Updated coffee offer');
    await actor.click(screen.getByRole('checkbox', { name: 'Yayında' }));
    await actor.click(screen.getByRole('button', { name: 'Kaydet' }));
    await waitFor(() =>
      expect(supportRequest).toHaveBeenCalledWith(
        `manual-ads/admin/${adId}`,
        {
          organizationProfilePublicId: businessId,
          title: 'Updated coffee offer',
          body: ad.body,
          active: false,
          targetScope: 'district',
          targetProvinces: [],
          targetUrl: null,
        },
        'PATCH',
      ),
    );
    expect(await screen.findByRole('status')).toHaveTextContent('Kaydedildi.');
    expect(screen.queryByText(/Satın al/)).not.toBeInTheDocument();
  });

  it('preserves edits and does not report success when saving fails', async () => {
    render(
      <AdminRoleProvider role="super_admin">
        <AdminAdsPage locale="tr" />
      </AdminRoleProvider>,
    );
    const actor = userEvent.setup();
    await actor.click(await screen.findByRole('button', { name: 'Düzenle' }));
    vi.mocked(supportRequest).mockRejectedValueOnce(new Error('Save failed'));
    await actor.click(screen.getByRole('button', { name: 'Kaydet' }));
    expect(await screen.findByText(/İşlem tamamlanamadı/)).toBeInTheDocument();
    expect(screen.getByLabelText('Reklam başlığı')).toHaveValue('Coffee offer');
    expect(screen.queryByText('Kaydedildi.')).not.toBeInTheDocument();
  });

  it.each([null, { businesses: null }, { businesses: [{ name: {} }] }])(
    'handles malformed business responses without enabling a partial form: %j',
    async (payload) => {
      vi.mocked(supportRequest).mockImplementation(async (path) =>
        path.endsWith('/businesses') ? payload : { ads: [ad] },
      );
      render(
        <AdminRoleProvider role="super_admin">
          <AdminAdsPage locale="tr" />
        </AdminRoleProvider>,
      );
      const actor = userEvent.setup();
      await screen.findByText(/Reklam listesi yüklenemedi/);
      expect(screen.getByRole('button', { name: 'Yeni reklam' })).toBeDisabled();
      expect(screen.queryByText('Yükleniyor…')).not.toBeInTheDocument();
      vi.mocked(supportRequest).mockImplementation(async (path) =>
        path.endsWith('/businesses') ? { businesses: [] } : { ads: [] },
      );
      await actor.click(screen.getByRole('button', { name: 'Tekrar dene' }));
      expect(await screen.findByText('Henüz kayıt yok.')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Yeni reklam' })).toBeEnabled();
      expect(screen.queryByText(/Reklam listesi yüklenemedi/)).not.toBeInTheDocument();
    },
  );

  it.each(['province_admin', 'district_admin'] as const)(
    'keeps %s ads read only without loading advertiser controls',
    async (role) => {
      render(
        <AdminRoleProvider role={role}>
          <AdminAdsPage locale="tr" />
        </AdminRoleProvider>,
      );
      await screen.findByRole('heading', { name: ad.title });
      expect(screen.queryByRole('button', { name: 'Yeni reklam' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Düzenle' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Reklamı sil' })).not.toBeInTheDocument();
      expect(supportRequest).toHaveBeenCalledTimes(1);
      expect(supportRequest).toHaveBeenCalledWith('manual-ads/admin');
    },
  );
});
