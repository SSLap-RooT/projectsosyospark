import {
  badgeRequirementTypeSchema,
  fixedBadgeRequirementTypes,
  type BadgeDefinition,
} from '@sosyospark/contracts';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminBadgesPage } from './admin-badges-page';
import {
  badgeDisplayText,
  badgeFormCopy,
  badgeGoal,
  badgeRequirementCopy,
} from './admin-badges-copy';
import { fiveEventsBadge, tenEventsBadge } from './admin-badges.test-fixtures';

// Keep the actual API helpers, request validation and response schemas.
const network = vi.fn<typeof fetch>();
const response = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
const failure = (code: string, status = 400) =>
  response({ code, message: `Internal ${code}`, requestId: 'badge-test' }, status);

beforeEach(() => {
  network.mockReset();
  const fetchWithUploadPolicy: typeof fetch = (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    if (new URL(url, 'http://localhost').pathname === '/api/v1/uploads/policy') {
      return Promise.resolve(
        response({ imageMaxBytes: 5 * 1024 * 1024, documentMaxBytes: 10 * 1024 * 1024 }),
      );
    }
    return network(input, init);
  };
  vi.stubGlobal('fetch', fetchWithUploadPolicy);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const nameOf = (badge: BadgeDefinition) => badgeDisplayText(badge, 'tr', 'name');

async function openPage(badges: BadgeDefinition[] = [tenEventsBadge, fiveEventsBadge]) {
  network.mockResolvedValueOnce(response({ badges }));
  render(<AdminBadgesPage locale="tr" />);
  await waitFor(() => expect(network).toHaveBeenCalledOnce());
  if (badges.length)
    await screen.findByRole('button', { name: `Ayrıntıları aç: ${nameOf(badges[0]!)}` });
  else await screen.findByText(badgeFormCopy.tr.empty);
  return within(screen.getByRole('region', { name: 'Rozet oluştur' }));
}

/** Rozet satırına tıklar ve açılan yandan paneli döndürür. */
async function openDrawer(badge: BadgeDefinition = tenEventsBadge) {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: `Ayrıntıları aç: ${nameOf(badge)}` }));
  return within(await screen.findByRole('dialog', { name: nameOf(badge) }));
}

async function openImagesTab() {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: /^Görseller/ }));
  return user;
}

describe('badge management labels and existing API contracts', () => {
  it('lists readable definitions without rendering keys as text or input values', async () => {
    const create = await openPage();
    // Kayıt satırları tanım adını ve kazanma koşulunu gösterir; ham slug görünmez.
    expect(
      screen.getByRole('button', { name: /Ayrıntıları aç: 10 Etkinliğe Katıl/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Ayrıntıları aç: 5 Etkinliğe Katıl/ }),
    ).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent('ten_events');
    expect(document.body).not.toHaveTextContent('five_events');
    for (const type of badgeRequirementTypeSchema.options)
      expect(document.body).not.toHaveTextContent(type);
    expect(document.querySelector('[name="slug"]')).toBeNull();
    expect(create.queryByRole('textbox', { name: /Sistem/ })).not.toBeInTheDocument();
    expect(network).toHaveBeenCalledWith(
      '/api/v1/admin/badges',
      expect.objectContaining({ cache: 'no-store', credentials: 'include' }),
    );
  });

  it('keeps definitions and images on separate tabs instead of stacking two forms per badge', async () => {
    await openPage();
    // Yeni rozet formu görsel seçimini içerir; ayrı yükleme eylemi görseller sekmesindedir.
    expect(screen.queryByRole('button', { name: 'Görseli yükle' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Görsel seç')).toHaveAttribute('type', 'file');
    await openImagesTab();
    // Görseller sekmesinde oluşturma formu yok; her rozet için tek yükleme yüzeyi var.
    expect(screen.queryByRole('region', { name: 'Rozet oluştur' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Rozet görselleri' })).toBeInTheDocument();
    expect(screen.getAllByText(badgeFormCopy.tr.noIcon)).toHaveLength(2);
    expect(
      screen.getByRole('button', { name: /Ayrıntıları aç: 10 Etkinliğe Katıl/ }),
    ).toBeInTheDocument();
  });

  it('shows the current image state in the images tab list', async () => {
    const withIcon = {
      ...tenEventsBadge,
      name: { tr: 'Etkinlik Gezgini', en: 'Event explorer', de: 'Veranstaltungsentdecker' },
      iconUrl: '/api/v1/badges/ten_events/icon',
    };
    await openPage([withIcon, fiveEventsBadge]);
    await openImagesTab();
    // Görseli olan kayıt koşuluyla, olmayan kayıt eksik görsel bilgisiyle listelenir.
    expect(screen.getAllByText(badgeFormCopy.tr.noIcon)).toHaveLength(1);
    expect(screen.getByText(badgeGoal('tr', 'event_attendance_count', 10))).toBeInTheDocument();
    expect(document.querySelector('img[src="/api/v1/badges/ten_events/icon"]')).not.toBeNull();
  });

  it.each(badgeRequirementTypeSchema.options)(
    'creates with the unchanged %s value behind the Turkish option',
    async (type) => {
      const create = await openPage([]);
      fireEvent.change(create.getByRole('textbox', { name: 'Rozet adı' }), {
        target: { value: 'Topluluk Gezgini' },
      });
      fireEvent.change(create.getByRole('textbox', { name: 'Rozet açıklaması' }), {
        target: { value: 'Toplulukla birlikte büyü.' },
      });
      const select = create.getByRole('combobox', { name: 'Kazanma koşulu' });
      expect(
        within(select).getByRole('option', { name: badgeRequirementCopy.tr[type].label }),
      ).toHaveValue(type);
      fireEvent.change(select, { target: { value: type } });
      const fixed = (fixedBadgeRequirementTypes as readonly string[]).includes(type);
      // Koşulsuz rozette de gereken sayı sorulmaz; sunucu eşiği 1'e sabitler.
      const manual = type === 'manual_assignment';
      const threshold = fixed || manual ? 1 : 5;
      if (fixed || manual) {
        expect(create.queryByRole('spinbutton', { name: 'Gereken sayı' })).not.toBeInTheDocument();
      } else {
        fireEvent.change(create.getByRole('spinbutton', { name: 'Gereken sayı' }), {
          target: { value: String(threshold) },
        });
      }
      expect(select).toHaveAccessibleDescription(badgeRequirementCopy.tr[type].help);
      expect(
        create.getByText(badgeGoal('tr', type, threshold), { selector: 'strong' }),
      ).toBeInTheDocument();
      network
        .mockResolvedValueOnce(response({ badge: tenEventsBadge }))
        .mockResolvedValueOnce(response({ badges: [tenEventsBadge] }));
      fireEvent.click(create.getByRole('button', { name: 'Rozet oluştur' }));
      expect(await screen.findByRole('status')).toHaveTextContent('Rozet kaydedildi.');
      const [url, init] = network.mock.calls[1]!;
      expect(url).toBe('/api/v1/admin/badges');
      expect(init?.method).toBe('POST');
      const payload = JSON.parse(String(init?.body));
      expect(payload).toEqual({
        slug: expect.stringMatching(/^badge_[0-9a-f]{32}$/),
        category: 'event',
        name: { tr: 'Topluluk Gezgini', en: 'Topluluk Gezgini', de: 'Topluluk Gezgini' },
        description: {
          tr: 'Toplulukla birlikte büyü.',
          en: 'Toplulukla birlikte büyü.',
          de: 'Toplulukla birlikte büyü.',
        },
        requirementType: type,
        requirementThreshold: threshold,
      });
      await waitFor(() =>
        expect(create.getByRole('button', { name: 'Rozet oluştur' })).toBeEnabled(),
      );
      expect(create.getByRole('textbox', { name: 'Rozet adı' })).toHaveValue('');
      expect(create.getByRole('spinbutton')).toHaveValue(1);
    },
  );

  it('preserves stored technical text and all language values when only deactivating a badge', async () => {
    await openPage();
    const drawer = await openDrawer();
    fireEvent.click(drawer.getByRole('checkbox', { name: 'Rozet aktif olsun' }));
    const updated = { ...tenEventsBadge, active: false, updatedAt: '2026-09-21T12:00:00.000Z' };
    network
      .mockResolvedValueOnce(response({ badge: updated }))
      .mockResolvedValueOnce(response({ badges: [updated, fiveEventsBadge] }));
    // Kaydetme düğmesi çekmece altbilgisinde; formu kimliğiyle gönderir.
    fireEvent.click(drawer.getByRole('button', { name: 'Değişiklikleri kaydet' }));
    await waitFor(() => expect(network).toHaveBeenCalledTimes(3));
    const [url, init] = network.mock.calls[1]!;
    expect(url).toBe(`/api/v1/admin/badges/${tenEventsBadge.publicId}`);
    expect(init?.method).toBe('PATCH');
    expect(JSON.parse(String(init?.body))).toEqual({
      name: tenEventsBadge.name,
      description: tenEventsBadge.description,
      requirementType: 'event_attendance_count',
      requirementThreshold: 10,
      active: false,
    });
    expect(network.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false);
  });

  it('updates the selected condition and Turkish text while leaving other locales and the slug intact', async () => {
    await openPage();
    const drawer = await openDrawer();
    fireEvent.change(drawer.getByRole('textbox', { name: 'Rozet adı' }), {
      target: { value: 'Dost Canlısı' },
    });
    fireEvent.change(drawer.getByRole('textbox', { name: 'Rozet açıklaması' }), {
      target: { value: 'Yeni arkadaşlıklar kur.' },
    });
    fireEvent.change(drawer.getByRole('combobox'), { target: { value: 'friendship_count' } });
    fireEvent.change(drawer.getByRole('spinbutton'), { target: { value: '3' } });
    network
      .mockResolvedValueOnce(response({ badge: tenEventsBadge }))
      .mockResolvedValueOnce(response({ badges: [tenEventsBadge] }));
    fireEvent.click(drawer.getByRole('button', { name: 'Değişiklikleri kaydet' }));
    await waitFor(() => expect(network).toHaveBeenCalledTimes(3));
    expect(JSON.parse(String(network.mock.calls[1]![1]?.body))).toEqual({
      name: { ...tenEventsBadge.name, tr: 'Dost Canlısı' },
      description: { ...tenEventsBadge.description, tr: 'Yeni arkadaşlıklar kur.' },
      requirementType: 'friendship_count',
      requirementThreshold: 3,
      active: true,
    });
  });

  it('reports the outcome inside the open drawer rather than behind the modal', async () => {
    await openPage();
    const drawer = await openDrawer();
    network
      .mockResolvedValueOnce(response({ badge: tenEventsBadge }))
      .mockResolvedValueOnce(response({ badges: [tenEventsBadge] }));
    fireEvent.click(drawer.getByRole('button', { name: 'Değişiklikleri kaydet' }));
    // Modal açıkken sayfa düzeyindeki bildirim erişilebilirlik ağacında görünmez;
    // sonuç panelin kendi içinde duyurulur.
    expect(await screen.findByRole('status')).toHaveTextContent('Rozet kaydedildi.');
    expect(screen.getByRole('dialog', { name: nameOf(tenEventsBadge) })).toContainElement(
      screen.getByRole('status'),
    );
  });

  it('does not carry a previous badge result into another badge panel', async () => {
    await openPage();
    const first = await openDrawer();
    network
      .mockResolvedValueOnce(response({ badge: tenEventsBadge }))
      .mockResolvedValueOnce(response({ badges: [tenEventsBadge, fiveEventsBadge] }));
    fireEvent.click(first.getByRole('button', { name: 'Değişiklikleri kaydet' }));
    await screen.findByRole('status');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await openDrawer(fiveEventsBadge);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('shows Turkish required messages and focuses the first invalid field', async () => {
    const create = await openPage([]);
    fireEvent.click(create.getByRole('button', { name: 'Rozet oluştur' }));
    expect(create.getByText('Lütfen bir rozet adı yazın.')).toBeInTheDocument();
    expect(create.getByText('Lütfen rozet açıklamasını yazın.')).toBeInTheDocument();
    expect(create.getByRole('textbox', { name: 'Rozet adı' })).toHaveFocus();
    expect(network).toHaveBeenCalledOnce();
  });

  it.each(['', '0', '-1', '1.5', '10001'])(
    'rejects invalid count %s with a Turkish field error',
    async (value) => {
      await openPage();
      const drawer = await openDrawer();
      fireEvent.change(drawer.getByRole('spinbutton'), { target: { value } });
      fireEvent.click(drawer.getByRole('button', { name: 'Değişiklikleri kaydet' }));
      expect(drawer.getByRole('alert')).toHaveTextContent(badgeFormCopy.tr.invalidThreshold);
      expect(drawer.getByRole('spinbutton')).toHaveFocus();
      expect(drawer.getByRole('spinbutton')).toHaveAttribute('aria-invalid', 'true');
      expect(network).toHaveBeenCalledOnce();
    },
  );

  it('retains a new identifier on retry and never exposes backend diagnostic text', async () => {
    const create = await openPage([]);
    fireEvent.change(create.getByRole('textbox', { name: 'Rozet adı' }), {
      target: { value: 'Yeni Rozet' },
    });
    fireEvent.change(create.getByRole('textbox', { name: 'Rozet açıklaması' }), {
      target: { value: 'Topluluğa katkı sağla.' },
    });
    network.mockResolvedValueOnce(failure('BADGE_SLUG_TAKEN', 409));
    fireEvent.click(create.getByRole('button', { name: 'Rozet oluştur' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(badgeFormCopy.tr.duplicate);
    expect(document.body).not.toHaveTextContent('BADGE_SLUG_TAKEN');
    const firstPayload = JSON.parse(String(network.mock.calls[1]![1]?.body));
    await waitFor(() =>
      expect(create.getByRole('button', { name: 'Rozet oluştur' })).toBeEnabled(),
    );
    network
      .mockResolvedValueOnce(response({ badge: tenEventsBadge }))
      .mockResolvedValueOnce(response({ badges: [tenEventsBadge] }));
    fireEvent.click(create.getByRole('button', { name: 'Rozet oluştur' }));
    await screen.findByRole('status');
    expect(JSON.parse(String(network.mock.calls[2]![1]?.body)).slug).toBe(firstPayload.slug);
  });

  it('retries a failed creation image upload without creating a second badge', async () => {
    const create = await openPage([]);
    fireEvent.change(create.getByRole('textbox', { name: 'Rozet adı' }), {
      target: { value: 'Yeni Rozet' },
    });
    fireEvent.change(create.getByRole('textbox', { name: 'Rozet açıklaması' }), {
      target: { value: 'Topluluğa katkı sağla.' },
    });
    const image = new File(['image'], 'badge.png', { type: 'image/png' });
    await userEvent.upload(create.getByLabelText('Görsel seç'), image);
    network
      .mockResolvedValueOnce(response({ badge: tenEventsBadge }))
      .mockResolvedValueOnce(failure('UPLOAD_FAILED', 500));
    fireEvent.click(create.getByRole('button', { name: 'Rozet oluştur' }));
    await screen.findByRole('alert');
    await waitFor(() =>
      expect(create.getByRole('button', { name: 'Rozet oluştur' })).toBeEnabled(),
    );
    network
      .mockResolvedValueOnce(response({ badge: tenEventsBadge }))
      .mockResolvedValueOnce(response({ badge: tenEventsBadge }))
      .mockResolvedValueOnce(response({ badges: [tenEventsBadge] }));
    fireEvent.click(create.getByRole('button', { name: 'Rozet oluştur' }));
    await screen.findByRole('status');
    expect(
      network.mock.calls.filter(
        ([url, init]) => url === '/api/v1/admin/badges' && init?.method === 'POST',
      ),
    ).toHaveLength(1);
    expect(network.mock.calls.filter(([url]) => String(url).endsWith('/icon'))).toHaveLength(2);
    expect(create.getByRole('textbox', { name: 'Rozet adı' })).toHaveValue('');
  });

  it('uses the existing binary image upload endpoint from the images tab', async () => {
    await openPage();
    await openImagesTab();
    const drawer = await openDrawer();
    const image = new File(['image'], 'badge.png', { type: 'image/png' });
    expect(drawer.getByText('Henüz görsel seçilmedi.')).toBeInTheDocument();
    await userEvent.upload(drawer.getByLabelText('Rozet görseli'), image);
    expect(drawer.getByText('badge.png')).toBeInTheDocument();
    expect(drawer.queryByText('Henüz görsel seçilmedi.')).not.toBeInTheDocument();
    network
      .mockResolvedValueOnce(response({ badge: tenEventsBadge }))
      .mockResolvedValueOnce(response({ badges: [tenEventsBadge] }));
    fireEvent.click(drawer.getByRole('button', { name: 'Görseli yükle' }));
    expect(await screen.findByRole('status')).toHaveTextContent(badgeFormCopy.tr.uploaded);
    expect(network.mock.calls[1]).toEqual([
      `/api/v1/admin/badges/${tenEventsBadge.publicId}/icon`,
      {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'image/png',
          'X-Upload-Filename': 'badge.png',
        },
        body: image,
      },
    ]);
  });

  it('does not show the removed platform upload rules', async () => {
    await openPage();
    await openImagesTab();
    const drawer = await openDrawer();
    expect(drawer.queryByText('Yükleme kurallarını gör')).not.toBeInTheDocument();
    expect(drawer.getByRole('button', { name: 'Görsel seç' })).toHaveAccessibleDescription(
      /Henüz görsel seçilmedi/,
    );
  });

  it('provides image selection and size guidance without making invalid requests', async () => {
    await openPage();
    await openImagesTab();
    const drawer = await openDrawer();
    fireEvent.click(drawer.getByRole('button', { name: 'Görseli yükle' }));
    expect(drawer.getByRole('alert')).toHaveTextContent(badgeFormCopy.tr.chooseImage);
    const image = new File([new Uint8Array(512 * 1024 + 1)], 'large.png', { type: 'image/png' });
    await userEvent.upload(drawer.getByLabelText('Rozet görseli'), image);
    fireEvent.click(drawer.getByRole('button', { name: 'Görseli yükle' }));
    expect(drawer.getByRole('alert')).toHaveTextContent(badgeFormCopy.tr.largeImage);
    expect(network).toHaveBeenCalledOnce();
  });

  it('opens the native file picker from a Turkish keyboard-accessible button without submitting', async () => {
    await openPage();
    await openImagesTab();
    const drawer = await openDrawer();
    const input = drawer.getByLabelText('Rozet görseli');
    expect(input).toHaveAttribute('hidden');
    const click = vi.spyOn(input, 'click');
    const button = drawer.getByRole('button', { name: 'Görsel seç' });
    expect(button).toHaveAccessibleDescription(/Henüz görsel seçilmedi/);
    button.focus();
    await userEvent.keyboard('{Enter}');
    expect(click).toHaveBeenCalledOnce();
    expect(network).toHaveBeenCalledOnce();
  });

  it('hides management forms when the backend rejects administrator access', async () => {
    network.mockResolvedValueOnce(failure('ADMIN_FORBIDDEN', 403));
    render(<AdminBadgesPage locale="tr" />);
    expect(await screen.findByText(badgeFormCopy.tr.forbidden)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Rozet oluştur' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Tanımlar/ })).not.toBeInTheDocument();
    expect(document.body).not.toHaveTextContent('ADMIN_FORBIDDEN');
  });

  it('preserves an already readable custom badge name', () => {
    const badge = { ...tenEventsBadge, name: { ...tenEventsBadge.name, tr: 'Topluluğun Yıldızı' } };
    expect(badgeDisplayText(badge, 'tr', 'name')).toBe('Topluluğun Yıldızı');
  });
});
