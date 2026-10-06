import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// Yalnız tip konumunda kullanılır (`ReturnType`); çalışma zamanı importu gerekmez.
import type { fetchReports } from './admin-api';
import { ReportsView } from './admin-moderation';
import { nextId, now, publicId, response } from './admin-test-fixtures';

type ModerationReport = Awaited<ReturnType<typeof fetchReports>>['reports'][number];

const network = vi.fn<typeof fetch>();
beforeEach(() => {
  network.mockReset();
  vi.stubGlobal('fetch', network);
});
afterEach(() => vi.unstubAllGlobals());

function report(overrides: Partial<ModerationReport> = {}): ModerationReport {
  return {
    publicId,
    targetType: 'dm_message',
    targetPublicId: nextId,
    reasonCode: 'harassment',
    description: 'Repeated insults',
    status: 'open',
    assignedAdminUserId: null,
    resolutionCode: null,
    resolutionNote: null,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    resolvedAt: null,
    targetSummary: 'Message by @ada',
    reporterSummary: '@deniz',
    evidence: {
      type: 'dm_message',
      messageText: 'Offending text',
      messageAuthorId: nextId,
      conversationId: publicId,
      messageCreatedAt: now.toISOString(),
    },
    ...overrides,
  };
}

async function openReport(item: ModerationReport) {
  network.mockImplementation(async (path) => {
    const url = String(path);
    if (url.endsWith(`/reports/${publicId}`)) return response({ report: item });
    if (url.includes('/users/')) return response({ user: { displayName: 'Ada' } });
    return response({ reports: [item], nextCursor: null });
  });
  render(<ReportsView locale="tr" />);
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: /Ayrıntıları aç/ }));
  await screen.findByRole('dialog');
  return user;
}

describe('moderation report actions', () => {
  it('keeps the report and draft decision open after taking responsibility', async () => {
    const user = await openReport(report());
    const dialog = within(screen.getByRole('dialog'));
    await user.type(dialog.getByLabelText('Gerekçe'), 'İnceleme notu korunmalı');
    await user.selectOptions(dialog.getByLabelText('Uygulanacak karar'), 'remove_message');
    network.mockResolvedValueOnce(
      response({ report: report({ status: 'reviewing', assignedAdminUserId: nextId }) }),
    );

    await user.click(dialog.getByRole('button', { name: 'Üstlen' }));
    await waitFor(() => expect(dialog.getByRole('button', { name: 'Üstlen' })).toBeEnabled());
    expect(screen.getByRole('dialog')).toBeVisible();
    expect(dialog.getByLabelText('Gerekçe')).toHaveValue('İnceleme notu korunmalı');
    expect(dialog.getByLabelText('Uygulanacak karar')).toHaveValue('remove_message');
    expect(dialog.getByText('İnceleniyor', { exact: true })).toBeVisible();
  });

  it('applies a selected removal decision with its explanation', async () => {
    const user = await openReport(report());
    const dialog = within(screen.getByRole('dialog'));
    const remove = dialog.getByRole('button', { name: 'İşlem yapıldı' });
    await user.selectOptions(dialog.getByLabelText('Uygulanacak karar'), 'remove_message');
    expect(dialog.getByText('Bu şikâyet için henüz karar verilmedi.')).toBeInTheDocument();
    expect(dialog.queryByText('Bu şikâyet kapatıldı; yeniden işlenemez.')).not.toBeInTheDocument();
    // Gerekçe notu arka uçta zorunlu; not girilmeden istek gönderilmemeli.
    expect(remove).toBeDisabled();
    await user.type(dialog.getByLabelText('Gerekçe'), 'Hakaret içeriyor');
    expect(remove).toBeEnabled();

    network.mockResolvedValueOnce(
      response({ report: report({ status: 'resolved', resolutionNote: 'Hakaret içeriyor' }) }),
    );
    // İşlem sonrası liste tazelenir; kayıt artık sonuçlanmış hâliyle döner.
    network.mockResolvedValueOnce(
      response({
        reports: [report({ status: 'resolved', resolutionNote: 'Hakaret içeriyor' })],
        nextCursor: null,
      }),
    );
    await user.click(remove);
    await waitFor(() =>
      expect(network.mock.calls.some(([path]) => String(path).endsWith('/resolve'))).toBe(true),
    );
    const [path, init] = network.mock.calls.find(([path]) => String(path).endsWith('/resolve'))!;
    expect(String(path)).toBe(`/api/v1/admin/moderation/reports/${publicId}/resolve`);
    expect(init).toMatchObject({ method: 'POST', credentials: 'include' });
    expect(JSON.parse(String(init?.body))).toEqual({
      action: 'remove_message',
      resolutionNote: 'Hakaret içeriyor',
    });
  });

  it('offers message removal only when the report targets a message', async () => {
    await openReport(report({ targetType: 'post', evidence: null }));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.queryByRole('option', { name: 'Mesajı kaldır' })).not.toBeInTheDocument();
    // Diğer kararlar etkilenmez.
    expect(dialog.getByRole('button', { name: 'İşlem yapıldı' })).toBeInTheDocument();
  });

  it('hides every decision on a closed report', async () => {
    await openReport(report({ status: 'resolved', resolutionCode: 'action_taken' }));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.queryByRole('option', { name: 'Mesajı kaldır' })).not.toBeInTheDocument();
    expect(dialog.queryByRole('button', { name: 'İşlem yapıldı' })).not.toBeInTheDocument();
  });
});
