import { badgeRequirementTypeSchema, type BadgeDefinition } from '@sosyospark/contracts';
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
  vi.stubGlobal('fetch', network);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function openPage(badges: BadgeDefinition[] = [tenEventsBadge, fiveEventsBadge]) {
  network.mockResolvedValueOnce(response({ badges }));
  render(<AdminBadgesPage locale="tr" />);
  await waitFor(() => expect(network).toHaveBeenCalledOnce());
  if (badges.length)
    await screen.findByRole('region', { name: badgeDisplayText(badges[0]!, 'tr', 'name') });
  else await screen.findByText(badgeFormCopy.tr.empty);
  return within(screen.getByRole('region', { name: 'Rozet oluştur' }));
}

describe('badge management labels and existing API contracts', () => {
  it('replaces technical names with readable labels without rendering keys as text or input values', async () => {
    const create = await openPage();
    expect(screen.getByRole('heading', { name: '10 Etkinliğe Katıl' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '5 Etkinliğe Katıl' })).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent('ten_events');
    expect(document.body).not.toHaveTextContent('five_events');
    for (const type of badgeRequirementTypeSchema.options)
      expect(document.body).not.toHaveTextContent(type);
    expect(document.querySelector('[name="slug"]')).toBeNull();
    expect(create.queryByRole('textbox', { name: /Sistem/ })).not.toBeInTheDocument();
    const edit = within(screen.getByRole('region', { name: '10 Etkinliğe Katıl' }));
    expect(edit.getByRole('textbox', { name: 'Rozet adı' })).toHaveValue('10 Etkinliğe Katıl');
    expect(edit.getByRole('textbox', { name: 'Rozet açıklaması' })).toHaveValue(
      badgeRequirementCopy.tr.event_attendance_count.help,
    );
    expect(network).toHaveBeenCalledWith(
      '/api/v1/admin/badges',
      expect.objectContaining({ cache: 'no-store', credentials: 'include' }),
    );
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
      fireEvent.change(create.getByRole('spinbutton', { name: 'Gereken sayı' }), {
        target: { value: '5' },
      });
      expect(select).toHaveAccessibleDescription(badgeRequirementCopy.tr[type].help);
      expect(create.getByText(badgeGoal('tr', type, 5))).toBeInTheDocument();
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
        requirementThreshold: 5,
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
    const edit = within(screen.getByRole('region', { name: '10 Etkinliğe Katıl' }));
    fireEvent.click(edit.getByRole('checkbox', { name: 'Rozet aktif olsun' }));
    const updated = { ...tenEventsBadge, active: false, updatedAt: '2026-09-21T12:00:00.000Z' };
    network
      .mockResolvedValueOnce(response({ badge: updated }))
      .mockResolvedValueOnce(response({ badges: [updated, fiveEventsBadge] }));
    fireEvent.click(edit.getByRole('button', { name: 'Değişiklikleri kaydet' }));
    await screen.findByRole('status');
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
    const edit = within(screen.getByRole('region', { name: '10 Etkinliğe Katıl' }));
    fireEvent.change(edit.getByRole('textbox', { name: 'Rozet adı' }), {
      target: { value: 'Dost Canlısı' },
    });
    fireEvent.change(edit.getByRole('textbox', { name: 'Rozet açıklaması' }), {
      target: { value: 'Yeni arkadaşlıklar kur.' },
    });
    fireEvent.change(edit.getByRole('combobox'), { target: { value: 'friendship_count' } });
    fireEvent.change(edit.getByRole('spinbutton'), { target: { value: '3' } });
    network
      .mockResolvedValueOnce(response({ badge: tenEventsBadge }))
      .mockResolvedValueOnce(response({ badges: [tenEventsBadge] }));
    fireEvent.click(edit.getByRole('button', { name: 'Değişiklikleri kaydet' }));
    await screen.findByRole('status');
    expect(JSON.parse(String(network.mock.calls[1]![1]?.body))).toEqual({
      name: { ...tenEventsBadge.name, tr: 'Dost Canlısı' },
      description: { ...tenEventsBadge.description, tr: 'Yeni arkadaşlıklar kur.' },
      requirementType: 'friendship_count',
      requirementThreshold: 3,
      active: true,
    });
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
      const edit = within(screen.getByRole('region', { name: '10 Etkinliğe Katıl' }));
      fireEvent.change(edit.getByRole('spinbutton'), { target: { value } });
      fireEvent.click(edit.getByRole('button', { name: 'Değişiklikleri kaydet' }));
      expect(edit.getByRole('alert')).toHaveTextContent(badgeFormCopy.tr.invalidThreshold);
      expect(edit.getByRole('spinbutton')).toHaveFocus();
      expect(edit.getByRole('spinbutton')).toHaveAttribute('aria-invalid', 'true');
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

  it('uses the existing binary image upload endpoint and refreshes the badge', async () => {
    await openPage();
    const edit = within(screen.getByRole('region', { name: '10 Etkinliğe Katıl' }));
    const image = new File(['image'], 'badge.png', { type: 'image/png' });
    expect(edit.getByText('Henüz görsel seçilmedi.')).toBeInTheDocument();
    await userEvent.upload(edit.getByLabelText('Rozet görseli'), image);
    expect(edit.getByText('badge.png')).toBeInTheDocument();
    expect(edit.queryByText('Henüz görsel seçilmedi.')).not.toBeInTheDocument();
    network
      .mockResolvedValueOnce(response({ badge: tenEventsBadge }))
      .mockResolvedValueOnce(response({ badges: [tenEventsBadge] }));
    fireEvent.click(edit.getByRole('button', { name: 'Görseli yükle' }));
    expect(await screen.findByRole('status')).toHaveTextContent(badgeFormCopy.tr.uploaded);
    expect(network.mock.calls[1]).toEqual([
      `/api/v1/admin/badges/${tenEventsBadge.publicId}/icon`,
      {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'image/png' },
        body: image,
      },
    ]);
  });

  it('provides image selection and size guidance without making invalid requests', async () => {
    await openPage();
    const edit = within(screen.getByRole('region', { name: '10 Etkinliğe Katıl' }));
    fireEvent.click(edit.getByRole('button', { name: 'Görseli yükle' }));
    expect(edit.getByRole('alert')).toHaveTextContent(badgeFormCopy.tr.chooseImage);
    const image = new File([new Uint8Array(512 * 1024 + 1)], 'large.png', { type: 'image/png' });
    await userEvent.upload(edit.getByLabelText('Rozet görseli'), image);
    fireEvent.click(edit.getByRole('button', { name: 'Görseli yükle' }));
    expect(edit.getByRole('alert')).toHaveTextContent(badgeFormCopy.tr.largeImage);
    expect(network).toHaveBeenCalledOnce();
  });

  it('opens the native file picker from a Turkish keyboard-accessible button without submitting', async () => {
    await openPage();
    const edit = within(screen.getByRole('region', { name: '10 Etkinliğe Katıl' }));
    const input = edit.getByLabelText('Rozet görseli');
    expect(input).toHaveAttribute('hidden');
    const click = vi.spyOn(input, 'click');
    const button = edit.getByRole('button', { name: 'Görsel seç' });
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
    expect(document.body).not.toHaveTextContent('ADMIN_FORBIDDEN');
  });

  it('preserves an already readable custom badge name', () => {
    const badge = { ...tenEventsBadge, name: { ...tenEventsBadge.name, tr: 'Topluluğun Yıldızı' } };
    expect(badgeDisplayText(badge, 'tr', 'name')).toBe('Topluluğun Yıldızı');
  });
});
