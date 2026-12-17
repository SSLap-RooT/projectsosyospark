import { organizationManageSchema } from '@sosyospark/contracts';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from './organizations-api';
import { OrganizationApplyPage, OrganizationManagePage } from './organizations-pages';

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams('type=business'),
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock('../auth/client-session', () => ({
  fetchClientSession: async () => ({
    authenticated: true,
    user: {
      location: {
        provinceId: '00000000-0000-4000-8000-000000000003',
        districtId: '00000000-0000-4000-8000-000000000004',
        provinceName: 'Antalya',
        districtName: 'Muratpaşa',
      },
    },
  }),
  clearClientSession: vi.fn(),
}));
vi.mock('../uploads/upload-guidance', () => ({ UploadGuidance: () => null }));
vi.mock('./organizations-api', async (original) => ({
  ...(await original<typeof api>()),
  createOrganization: vi.fn(),
  fetchMine: vi.fn(),
  fetchManage: vi.fn(),
  updateOrganization: vi.fn(),
  updateOrganizationProfile: vi.fn(),
  uploadOrganizationLogo: vi.fn(),
  uploadOrganizationDocument: vi.fn(),
  submitOrganization: vi.fn(),
  fetchOrganizationDocuments: vi.fn(),
  fetchOrganizationMembers: vi.fn(),
  fetchManagedAnnouncements: vi.fn(),
  fetchManagedMenu: vi.fn(),
  fetchManagedAmenities: vi.fn(),
  fetchManagedGallery: vi.fn(),
}));

const organization = organizationManageSchema.parse({
  publicId: '00000000-0000-4000-8000-000000000001',
  type: 'business',
  legalName: 'Ada Kahve',
  registrationNumber: null,
  status: 'draft',
  rejectionReason: null,
  submittedAt: null,
  approvedAt: null,
  profiles: [
    {
      publicId: '00000000-0000-4000-8000-000000000002',
      organizationPublicId: '00000000-0000-4000-8000-000000000001',
      type: 'business',
      slug: 'ada-kahve',
      displayName: 'Ada Kahve',
      description: null,
      addressText: 'Test Caddesi 12',
      publicPhone: null,
      publicEmail: null,
      websiteUrl: null,
      status: 'draft',
      rejectionReason: null,
      submittedAt: null,
      approvedAt: null,
      viewerRole: 'owner',
      province: { id: '00000000-0000-4000-8000-000000000003', name: 'Antalya', slug: 'antalya' },
      district: {
        id: '00000000-0000-4000-8000-000000000004',
        name: 'Muratpaşa',
        slug: 'muratpasa',
      },
      followerCount: 0,
      followedByViewer: false,
    },
  ],
});
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.fetchMine).mockResolvedValue({ organizations: [], nextCursor: null });
  vi.mocked(api.createOrganization).mockResolvedValue(organization);
  vi.mocked(api.fetchManage).mockResolvedValue(organization);
  vi.mocked(api.updateOrganization).mockResolvedValue(organization);
  vi.mocked(api.updateOrganizationProfile).mockResolvedValue(organization);
  vi.mocked(api.fetchOrganizationDocuments).mockResolvedValue([]);
  vi.mocked(api.uploadOrganizationDocument).mockResolvedValue([]);
  vi.mocked(api.fetchManagedAnnouncements).mockRejectedValue(
    new api.OrganizationsApiError('ORGANIZATION_NOT_FOUND', 'Active only', 404),
  );
});

async function identity(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Yasal ad'), 'Ada Kahve');
  await user.type(screen.getByLabelText(/İşletme kullanıcı adı/), 'ada-kahve');
  await user.type(screen.getByLabelText('Görünen ad'), 'Ada Kahve');
  const coordinates = screen.getByRole('textbox', { name: 'Google Haritalar koordinatları' });
  const confirm = screen.getByRole('checkbox', { name: /Müşteri girişini doğruluyorum/ });
  expect(confirm).toBeDisabled();
  fireEvent.change(coordinates, { target: { value: '36.883, 30.720' } });
  await user.click(confirm);
  fireEvent.change(coordinates, { target: { value: '36.884, 30.720' } });
  expect(confirm).not.toBeChecked();
  await user.click(screen.getByRole('button', { name: 'Devam' }));
  await screen.findByText('Google Haritalar koordinatlarını girip müşteri girişini doğrulayın.');
  expect(api.createOrganization).not.toHaveBeenCalled();
  await user.click(confirm);
  await user.click(screen.getByRole('button', { name: 'Devam' }));
  await screen.findByRole('heading', { name: 'Adres' });
  expect(api.createOrganization).toHaveBeenCalledWith(
    expect.objectContaining({
      mapLocation: { latitude: 36.884, longitude: 30.72, confirmed: true },
    }),
  );
}

describe('resumable business application', () => {
  it('persists the first step and reopens that draft without active-business requests', async () => {
    const view = render(<OrganizationApplyPage locale="tr" />);
    const user = userEvent.setup();
    await identity(user);
    expect(api.createOrganization).toHaveBeenCalledOnce();
    expect(
      screen.getByText(
        'Başvurun taslak olarak kaydedildi. İşletmelerim bölümünden devam edebilirsin.',
      ),
    ).toBeInTheDocument();
    view.unmount();
    vi.mocked(api.fetchMine).mockResolvedValue({ organizations: [organization], nextCursor: null });
    const reopened = render(<OrganizationApplyPage locale="tr" />);
    const link = await screen.findByRole('link', { name: /Ada Kahve.*Başvuruya devam et/ });
    expect(link).toHaveAttribute('href', `/kuruluslarim/${organization.publicId}/yonet`);
    reopened.unmount();
    render(<OrganizationManagePage locale="tr" publicId={organization.publicId} />);
    expect(
      await screen.findByRole('heading', { name: 'Başvuruyu tamamlayın' }),
    ).toBeInTheDocument();
    expect(api.fetchManagedAnnouncements).not.toHaveBeenCalled();
    expect(api.fetchManagedMenu).not.toHaveBeenCalled();
    expect(screen.queryByText('İşlem tamamlanamadı.')).not.toBeInTheDocument();
  });

  it('keeps the same draft after a submission failure and reports success only after review submission', async () => {
    vi.mocked(api.submitOrganization)
      .mockRejectedValueOnce(
        new api.OrganizationsApiError(
          'ORGANIZATION_REQUIRED_DOCUMENT_MISSING',
          'Required document',
          400,
        ),
      )
      .mockResolvedValue({ ...organization, status: 'pending_approval' });
    render(<OrganizationApplyPage locale="tr" />);
    const user = userEvent.setup();
    await identity(user);
    for (const next of ['İletişim', 'Görseller', 'Belgeler']) {
      await user.click(screen.getByRole('button', { name: 'Devam' }));
      await screen.findByRole('heading', { name: next });
    }
    const input = screen.getByLabelText(/Belge yükle/) as HTMLInputElement;
    await user.upload(
      input,
      new File(['%PDF-test'], 'certificate.pdf', { type: 'application/pdf' }),
    );
    fireEvent.submit(input.form!);
    await screen.findByRole('heading', { name: 'Kontrol ve gönder' });
    expect(screen.queryByText('İşletme başvurun inceleniyor.')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Onaya gönder' }));
    expect(
      await screen.findByText('Onaya göndermek için gerekli başvuru belgesini yükle.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('İşletme başvurun inceleniyor.')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Onaya gönder' }));
    expect(await screen.findByText('İşletme başvurun inceleniyor.')).toBeInTheDocument();
    await waitFor(() => expect(api.submitOrganization).toHaveBeenCalledTimes(2));
    expect(api.createOrganization).toHaveBeenCalledOnce();
    expect(api.submitOrganization).toHaveBeenLastCalledWith(organization.publicId);
  });
});
