import { organizationManageSchema } from '@sosyospark/contracts';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EventQueue, OrganizationQueue } from './admin-approvals';
import { formatDateTime } from '../../components/format';
import { event, nextId, now, publicId, response } from './admin-test-fixtures';

const network = vi.fn<typeof fetch>();
beforeEach(() => {
  network.mockReset();
  vi.stubGlobal('fetch', network);
});
afterEach(() => vi.unstubAllGlobals());

const organization = organizationManageSchema.parse({
  publicId,
  type: 'business',
  legalName: 'Ada Kahve',
  registrationNumber: '1234567890',
  status: 'pending_approval',
  rejectionReason: null,
  submittedAt: now.toISOString(),
  approvedAt: null,
  profiles: [
    {
      publicId: nextId,
      organizationPublicId: publicId,
      slug: 'ada-kahve',
      type: 'business',
      displayName: 'Ada Kahve',
      description: null,
      addressText: 'Kadıköy',
      publicPhone: null,
      publicEmail: null,
      websiteUrl: null,
      status: 'pending_approval',
      rejectionReason: null,
      submittedAt: now.toISOString(),
      approvedAt: null,
      viewerRole: null,
      province: { id: publicId, name: 'İstanbul', slug: 'istanbul' },
      district: { id: nextId, name: 'Kadıköy', slug: 'kadikoy' },
      followerCount: 0,
      followedByViewer: false,
    },
  ],
});

function document(status: 'pending' | 'accepted' | 'rejected') {
  return {
    publicId: nextId,
    profilePublicId: null,
    documentType: 'tax_certificate',
    mimeType: 'application/pdf',
    sizeBytes: 2048,
    sha256: 'a'.repeat(64),
    status,
    reviewedAt: null,
    rejectionReason: null,
    createdAt: now.toISOString(),
  };
}

/** Kuyruğu yükler ve kuruluşun ayrıntı panelini açar. */
async function openOrganization(documents: unknown[], item = organization) {
  network.mockResolvedValueOnce(response({ organizations: [item], nextCursor: null }));
  network.mockResolvedValueOnce(response({ documents }));
  render(<OrganizationQueue locale="tr" />);
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: /Ayrıntıları aç/ }));
  await screen.findByRole('dialog');
  // Belge listesi drawer açıldıktan sonra yüklenir; onay kapısı ancak liste
  // geldikten sonra değerlendirilebilir.
  await screen.findByRole('heading', { name: 'Belgeler' });
  if (documents.length === 0) {
    await screen.findByText('Bu kuruluşa yüklenmiş belge yok.');
  } else {
    await screen.findByRole('button', { name: 'Kabul et' });
  }
  return { user, dialog: within(screen.getByRole('dialog')) };
}

describe('organization approval gate', () => {
  it('shows the recorded submission date and explains that a pending application has no decision yet', async () => {
    const { dialog } = await openOrganization([]);
    expect(dialog.getByText(formatDateTime(organization.submittedAt, 'tr'))).toBeInTheDocument();
    expect(dialog.getByText('Henüz karar verilmedi')).toBeInTheDocument();
  });

  it('shows the actual decision date separately from an earlier approval', async () => {
    const decidedAt = '2026-10-25T10:30:00.000Z';
    const { dialog } = await openOrganization([], {
      ...organization,
      status: 'rejected',
      approvedAt: '2026-09-01T10:00:00.000Z',
      decidedAt,
    });
    expect(dialog.getByText(formatDateTime(decidedAt, 'tr'))).toBeInTheDocument();
    expect(
      dialog.queryByText(formatDateTime('2026-09-01T10:00:00.000Z', 'tr')),
    ).not.toBeInTheDocument();
  });

  it('blocks approval until the required document is accepted', async () => {
    const { user, dialog } = await openOrganization([document('pending')]);
    const approve = dialog.getByRole('button', { name: 'Onayla' });
    await waitFor(() => expect(approve).toBeDisabled());
    await user.click(approve);
    // Onay isteği hiç gönderilmemeli: yalnız liste ve belge istekleri yapıldı.
    expect(network).toHaveBeenCalledTimes(2);
  });

  it('approves once the required document has been accepted', async () => {
    const { user, dialog } = await openOrganization([document('accepted')]);
    const approve = dialog.getByRole('button', { name: 'Onayla' });
    await waitFor(() => expect(approve).toBeEnabled());
    network.mockResolvedValueOnce(
      response({ organization: { ...organization, status: 'active' } }),
    );
    await user.click(approve);
    await waitFor(() => expect(network).toHaveBeenCalledTimes(3));
    expect(String(network.mock.calls[2]![0])).toBe(
      `/api/v1/admin/organizations/${publicId}/approve`,
    );
  });

  it('requires a reason before rejecting a document and reports the outcome in the panel', async () => {
    const { user, dialog } = await openOrganization([document('pending')]);
    // Kuruluş kararı ile belge kararı aynı adı taşır; belge bölümüne daraltılır.
    const section = within(
      dialog.getByRole('heading', { name: 'Belgeler' }).closest('section') as HTMLElement,
    );
    const reject = section.getByRole('button', { name: 'Reddet' });
    await user.click(reject);
    expect(await dialog.findByText('Belgeyi reddetmek için gerekçe gir.')).toBeInTheDocument();
    expect(network).toHaveBeenCalledTimes(2);

    await user.type(dialog.getByLabelText('Gerekçe'), 'Belge okunmuyor');
    network.mockResolvedValueOnce(response({ document: document('rejected') }));
    network.mockResolvedValueOnce(response({ documents: [document('rejected')] }));
    await user.click(section.getByRole('button', { name: 'Reddet' }));
    await waitFor(() => expect(network).toHaveBeenCalledTimes(4));
    expect(String(network.mock.calls[2]![0])).toBe(
      `/api/v1/admin/organization-documents/${nextId}/reject`,
    );
    expect(JSON.parse(String(network.mock.calls[2]![1]?.body))).toEqual({
      reason: 'Belge okunmuyor',
    });
  });

  it('shows an empty state when the organization has no documents', async () => {
    const { dialog } = await openOrganization([]);
    expect(await dialog.findByText('Bu kuruluşa yüklenmiş belge yok.')).toBeInTheDocument();
  });
});

describe('active organization management', () => {
  it.each([
    ['suspend', 'Askıya al', 'suspended'],
    ['close', 'Kuruluşu kapat', 'closed'],
  ])('submits %s with a reason and removes the organization', async (action, label, status) => {
    const active = { ...organization, status: 'active' };
    network.mockResolvedValueOnce(response({ organizations: [], nextCursor: null }));
    render(<OrganizationQueue locale="tr" type="business" />);
    const user = userEvent.setup();
    await waitFor(() => expect(network).toHaveBeenCalledTimes(1));
    network.mockResolvedValueOnce(response({ organizations: [active], nextCursor: null }));
    await user.selectOptions(screen.getByLabelText('Kuruluş durumu'), 'active');
    expect(String(network.mock.calls[1]![0])).toContain('/organizations/active?');
    expect(String(network.mock.calls[1]![0])).toContain('type=business');
    network.mockResolvedValueOnce(response({ documents: [] }));
    await user.click(await screen.findByRole('button', { name: /Ayrıntıları aç/ }));
    const dialog = within(await screen.findByRole('dialog'));
    await dialog.findByText('Bu kuruluşa yüklenmiş belge yok.');
    expect(dialog.queryByRole('button', { name: 'Onayla' })).not.toBeInTheDocument();
    expect(
      dialog.queryByText('Onaydan önce zorunlu belgenin kabul edilmesi gerekir.'),
    ).not.toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: label }));
    expect(await dialog.findByText('Bu işlem için gerekçe gir.')).toBeInTheDocument();
    expect(network).toHaveBeenCalledTimes(3);
    await user.type(dialog.getByLabelText('Gerekçe'), 'İnceleme sonucu');
    network.mockResolvedValueOnce(response({ organization: { ...active, status } }));
    await user.click(dialog.getByRole('button', { name: label }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(String(network.mock.calls[3]![0])).toBe(
      `/api/v1/admin/organizations/${publicId}/${action}`,
    );
    expect(JSON.parse(String(network.mock.calls[3]![1]?.body))).toEqual({
      reason: 'İnceleme sonucu',
    });
    expect(screen.queryByRole('button', { name: /Ayrıntıları aç/ })).not.toBeInTheDocument();
  });
});

it('only offers rejection for an expired pending event', async () => {
  const expired = { ...event, status: 'pending_approval', endsAt: '2000-01-01T12:00:00.000Z' };
  network.mockResolvedValueOnce(response({ events: [expired], nextCursor: null }));
  render(<EventQueue locale="tr" />);
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: /Ayrıntıları aç/ }));
  const dialog = within(await screen.findByRole('dialog'));
  expect(dialog.getByRole('button', { name: 'Onayla' })).toBeDisabled();
  expect(dialog.getByRole('button', { name: 'Düzeltme iste' })).toBeDisabled();
  expect(dialog.getByText(/Bu etkinliğin bitiş tarihi geçti/)).toBeInTheDocument();
  await user.type(dialog.getByLabelText('Gerekçe'), 'Etkinliğin süresi geçti');
  network.mockResolvedValueOnce(response({ event: { ...expired, status: 'rejected' } }));
  await user.click(dialog.getByRole('button', { name: 'Reddet' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(String(network.mock.calls[1]![0])).toBe(`/api/v1/admin/events/${publicId}/reject`);
});

it('shows the submitted public pin and requires an explanation to reject a move', async () => {
  const user = userEvent.setup();
  network.mockResolvedValueOnce(response({ organizations: [], nextCursor: null }));
  render(<OrganizationQueue locale="tr" type="business" />);
  network.mockResolvedValueOnce(
    response([
      {
        id: nextId,
        name: 'Ada Kahve',
        district: 'Kadıköy',
        province: 'İstanbul',
        address: 'Sahil',
        current: { latitude: 40.99, longitude: 29.03, category: 'cafe' },
        proposed: { latitude: 40.98, longitude: 29.04, category: 'cafe' },
        requestedAt: now.toISOString(),
      },
    ]),
  );
  await user.selectOptions(screen.getByLabelText('Kuruluş durumu'), 'locations');
  expect(await screen.findByText(/40.98, 29.04/)).toBeTruthy();
  expect(screen.getByText(/40.99, 29.03/)).toBeTruthy();
  expect((screen.getByRole('button', { name: 'Reddet' }) as HTMLButtonElement).disabled).toBe(true);
  await user.type(screen.getByLabelText(/Ret gerekçesi/), 'Yanlış bina');
  expect((screen.getByRole('button', { name: 'Reddet' }) as HTMLButtonElement).disabled).toBe(
    false,
  );
});
