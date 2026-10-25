import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AdminAssignmentsPage } from './admin-assignments-page';

const api = vi.hoisted(() => ({ list: vi.fn(), revoke: vi.fn() }));
vi.mock('./governance-api', () => ({
  fetchAdminAssignments: api.list,
  revokeAdminAssignment: api.revoke,
}));

describe('assigned manager controls', () => {
  it('requires a reason, retains a failed confirmation and refreshes after successful revocation', async () => {
    api.list.mockResolvedValue({
      assignments: [
        {
          publicId: 'assignment-id',
          source: 'community',
          role: 'group_representative',
          active: true,
          groupRoleManaged: null,
          user: { userId: 'user-id', username: 'ada', displayName: 'Ada Test' },
          group: { name: 'Doğa Grubu' },
          createdAt: '2026-10-24T10:00:00Z',
        },
      ],
      nextCursor: null,
    });
    api.revoke.mockRejectedValueOnce(new Error('Unavailable')).mockResolvedValueOnce({ ok: true });
    render(<AdminAssignmentsPage locale="tr" role="group_representative" />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Yetkiyi kaldır' }));
    const dialog = within(screen.getByRole('dialog'));
    const confirm = dialog.getByRole('button', { name: 'Onayla ve yetkiyi kaldır' });
    await user.click(confirm);
    expect(api.revoke).not.toHaveBeenCalled();
    await user.type(dialog.getByRole('textbox'), 'Atama süresi sona erdi');
    await user.click(confirm);
    expect(
      await dialog.findByText('Atamalar yüklenemedi veya işlem tamamlanamadı.'),
    ).toBeInTheDocument();
    expect(dialog.getByRole('textbox')).toHaveValue('Atama süresi sona erdi');
    await user.click(confirm);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.revoke).toHaveBeenLastCalledWith('assignment-id', {
      reason: 'Atama süresi sona erdi',
      source: 'community',
      removeGroupManagement: false,
    });
    expect(
      await screen.findByText('Yetki kaldırıldı. Hesap ve grup sahipliği korunuyor.'),
    ).toBeInTheDocument();
    expect(api.list).toHaveBeenCalledTimes(2);
  });
});
