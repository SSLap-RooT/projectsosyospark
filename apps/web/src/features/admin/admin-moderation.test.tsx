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
  it('removes the reported message through the dedicated endpoint', async () => {
    const user = await openReport(report());
    const dialog = within(screen.getByRole('dialog'));
    const remove = dialog.getByRole('button', { name: 'Mesajı kaldır' });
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
      expect(network.mock.calls.some(([path]) => String(path).endsWith('/remove-message'))).toBe(
        true,
      ),
    );
    const [path, init] = network.mock.calls.find(([path]) =>
      String(path).endsWith('/remove-message'),
    )!;
    expect(String(path)).toBe(`/api/v1/admin/moderation/reports/${publicId}/remove-message`);
    expect(init).toMatchObject({ method: 'POST', credentials: 'include' });
    expect(JSON.parse(String(init?.body))).toEqual({ resolutionNote: 'Hakaret içeriyor' });
  });

  it('offers message removal only when the report targets a message', async () => {
    await openReport(report({ targetType: 'post', evidence: null }));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.queryByRole('button', { name: 'Mesajı kaldır' })).not.toBeInTheDocument();
    // Diğer kararlar etkilenmez.
    expect(dialog.getByRole('button', { name: 'İşlem yapıldı' })).toBeInTheDocument();
  });

  it('hides every decision on a closed report', async () => {
    await openReport(report({ status: 'resolved', resolutionCode: 'action_taken' }));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.queryByRole('button', { name: 'Mesajı kaldır' })).not.toBeInTheDocument();
    expect(dialog.queryByRole('button', { name: 'İşlem yapıldı' })).not.toBeInTheDocument();
  });
});
