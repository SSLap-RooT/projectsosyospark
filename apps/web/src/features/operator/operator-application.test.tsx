import { organizationManageSchema, type OrganizationDocument } from '@sosyospark/contracts';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from '../organizations/organizations-api';
import { OperatorApplicationPage } from './operator-application';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('../auth/client-session', () => ({ clearClientSession: vi.fn() }));
vi.mock('../organizations/organizations-api', async (original) => ({
  ...(await original<typeof api>()),
  fetchManage: vi.fn(),
  fetchOrganizationDocuments: vi.fn(),
  submitOrganization: vi.fn(),
  updateOrganization: vi.fn(),
  updateOrganizationProfile: vi.fn(),
  uploadOrganizationLogo: vi.fn(),
  uploadOrganizationDocument: vi.fn(),
}));

const orgId = '00000000-0000-4000-8000-000000000001';
const profileId = '00000000-0000-4000-8000-000000000002';
const organization = organizationManageSchema.parse({
  publicId: orgId,
  type: 'business',
  legalName: 'Ada Kahve',
  registrationNumber: null,
  status: 'draft',
  rejectionReason: null,
  submittedAt: null,
  approvedAt: null,
  profiles: [
    {
      publicId: profileId,
      organizationPublicId: orgId,
      type: 'business',
      slug: 'ada-kahve',
      displayName: 'Ada Kahve',
      description: null,
      addressText: 'Test Caddesi 12',
      publicPhone: null,
      publicEmail: null,
      websiteUrl: null,
      logoUrl: '/api/v1/organizations/ada-kahve/media/logo',
      status: 'draft',
      rejectionReason: null,
      submittedAt: null,
      approvedAt: null,
      viewerRole: 'owner',
      province: { id: orgId, name: 'İstanbul', slug: 'istanbul' },
      district: { id: profileId, name: 'Kadıköy', slug: 'kadikoy' },
      followerCount: 0,
      followedByViewer: false,
    },
  ],
});
const document: OrganizationDocument = {
  publicId: profileId,
  profilePublicId: null,
  documentType: 'tax_certificate',
  mimeType: 'application/pdf',
  sizeBytes: 1024,
  sha256: 'a'.repeat(64),
  status: 'pending',
  reviewedAt: null,
  rejectionReason: null,
  createdAt: '2026-10-01T12:00:00.000Z',
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(api.fetchManage).mockResolvedValue(organization);
  vi.mocked(api.fetchOrganizationDocuments).mockResolvedValue([document]);
  vi.mocked(api.updateOrganization).mockResolvedValue(organization);
  vi.mocked(api.updateOrganizationProfile).mockResolvedValue(organization);
});

describe('operator application recovery and submission', () => {
  it.each(['missing', 'rejected'] as const)(
    'blocks submission with a %s required document',
    async (state) => {
      vi.mocked(api.fetchOrganizationDocuments).mockResolvedValue(
        state === 'missing' ? [] : [{ ...document, status: 'rejected' }],
      );
      render(<OperatorApplicationPage locale="tr" publicId={orgId} />);
      expect(await screen.findByRole('button', { name: 'Başvuruyu onaya gönder' })).toBeDisabled();
      expect(api.submitOrganization).not.toHaveBeenCalled();
    },
  );

  it('requires identity changes to be saved before submitting and retains the block on save failure', async () => {
    const user = userEvent.setup();
    render(<OperatorApplicationPage locale="tr" publicId={orgId} />);
    const submit = await screen.findByRole('button', { name: 'Başvuruyu onaya gönder' });
    expect(submit).toBeEnabled();
    await user.type(screen.getByLabelText('Görünen ad'), ' Merkez');
    expect(submit).toBeDisabled();
    vi.mocked(api.updateOrganizationProfile).mockRejectedValueOnce(new Error('unavailable'));
    await user.click(screen.getByRole('button', { name: 'Bilgileri kaydet' }));
    expect(
      await screen.findByText('İşlem tamamlanamadı. Lütfen tekrar deneyin.'),
    ).toBeInTheDocument();
    expect(submit).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Bilgileri kaydet' }));
    await waitFor(() => expect(submit).toBeEnabled());
    expect(api.updateOrganizationProfile).toHaveBeenLastCalledWith(
      orgId,
      profileId,
      expect.objectContaining({ displayName: 'Ada Kahve Merkez' }),
    );
  });

  it('lets pending applicants add a required document without resubmitting', async () => {
    vi.mocked(api.fetchManage).mockResolvedValue({ ...organization, status: 'pending_approval' });
    vi.mocked(api.fetchOrganizationDocuments).mockResolvedValue([]);
    vi.mocked(api.uploadOrganizationDocument).mockResolvedValue([document]);
    const user = userEvent.setup();
    render(<OperatorApplicationPage locale="tr" publicId={orgId} />);
    await screen.findByText(/Başvurunuz incelemede/);
    expect(screen.getByLabelText('Görünen ad')).toBeDisabled();
    expect(
      screen.queryByRole('button', { name: 'Başvuruyu onaya gönder' }),
    ).not.toBeInTheDocument();
    const input = screen.getByLabelText('Belge dosyası');
    await user.upload(input, new File(['%PDF-1.7'], 'vergi.pdf', { type: 'application/pdf' }));
    expect((input as HTMLInputElement).files?.[0]?.name).toBe('vergi.pdf');
    // jsdom's native required-file validation does not see userEvent's FileList.
    fireEvent.submit((input as HTMLInputElement).form!);
    expect(await screen.findByText('Belge yüklendi.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Belgeyi aç: Vergi levhası' })).toHaveAttribute(
      'href',
      `/api/v1/organizations/${orgId}/documents/${profileId}`,
    );
    expect(api.uploadOrganizationDocument).toHaveBeenCalledWith(
      expect.objectContaining({ publicId: orgId, documentType: 'tax_certificate' }),
    );
  });

  it('shows a retry after a load failure and recovers', async () => {
    vi.mocked(api.fetchManage).mockRejectedValueOnce(new Error('offline'));
    const user = userEvent.setup();
    render(<OperatorApplicationPage locale="tr" publicId={orgId} />);
    await user.click(await screen.findByRole('button', { name: 'Yeniden dene' }));
    expect(await screen.findByRole('button', { name: 'Başvuruyu onaya gönder' })).toBeEnabled();
    expect(api.fetchManage).toHaveBeenCalledTimes(2);
  });
});
