import type { SessionUser } from '@sosyospark/contracts';
import { fireEvent, render, screen } from '@testing-library/react';
import { it, expect, vi } from 'vitest';
import * as api from '../organizations/organizations-api';
import { OperatorAccountForm } from './operator-account-form';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('../auth/client-session', () => ({ clearClientSession: vi.fn() }));
vi.mock('../organizations/organizations-api', async (original) => ({
  ...(await original<typeof api>()),
  updateOrganizationProfile: vi.fn(),
}));
const user = {
  email: 'ada@example.com',
  profile: { username: 'biz_1234' },
  accountKind: 'business',
  managedOrganization: {
    type: 'business',
    publicId: 'org',
    profilePublicId: 'profile',
    viewerRole: 'owner',
    displayName: 'Ada Kahve',
  },
} as SessionUser;

it('shows the public URL, blocks Turkish letters, handles conflicts and reflects the saved handle', async () => {
  render(<OperatorAccountForm locale="tr" user={user} />);
  const input = screen.getByLabelText('İşletme kullanıcı adı');
  const submit = screen.getByRole('button', { name: 'Değişiklikleri kaydet' });
  fireEvent.change(input, { target: { value: 'İzmir' } });
  expect(screen.getByRole('alert')).toHaveTextContent('Türkçe karakter');
  fireEvent.click(submit);
  expect(api.updateOrganizationProfile).not.toHaveBeenCalled();
  vi.mocked(api.updateOrganizationProfile).mockRejectedValueOnce(
    new api.OrganizationsApiError('USERNAME_TAKEN', 'Conflict', 409),
  );
  fireEvent.change(input, { target: { value: '@ada' } });
  fireEvent.click(submit);
  expect(await screen.findByText(/adresi kullanılamıyor/)).toBeInTheDocument();
  fireEvent.change(input, { target: { value: '@Ada-Kafe' } });
  expect(screen.getByText(/sosyospark.com\/isletmeler\/ada-kafe/)).toBeInTheDocument();
  fireEvent.click(submit);
  expect(await screen.findByText('İşletme bilgileri kaydedildi.')).toBeInTheDocument();
  expect(api.updateOrganizationProfile).toHaveBeenLastCalledWith('org', 'profile', {
    displayName: 'Ada Kahve',
    businessHandle: 'ada-kafe',
  });
  expect(screen.getByText('@ada-kafe')).toBeInTheDocument();
});

it('does not expose the handle editor to institutions', () => {
  render(
    <OperatorAccountForm
      locale="tr"
      user={{
        ...user,
        accountKind: 'institution',
        managedOrganization: { ...user.managedOrganization!, type: 'institution' },
      }}
    />,
  );
  expect(screen.queryByLabelText('İşletme kullanıcı adı')).toBeNull();
});
