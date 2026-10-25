import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AdminAuditPage } from './admin-audit-page';

const api = vi.hoisted(() => ({ audit: vi.fn() }));
vi.mock('./admin-api', () => ({ fetchAudit: api.audit, AdminApiError: class extends Error {} }));
vi.mock('../auth/api', () => ({
  listProvinces: async () => ({ provinces: [] }),
  listDistricts: async () => ({ districts: [] }),
}));

describe('detailed manager audit', () => {
  it('shows actor, reason, changes and outcomes and keeps person filters when filtering decisions', async () => {
    api.audit.mockResolvedValue({
      events: [
        {
          publicId: 'audit-id',
          actorUserId: 'actor-id',
          actorDisplayName: 'Ada Yönetici',
          actorUsername: 'ada',
          actorRole: 'district_admin',
          provinceName: 'Antalya',
          districtName: 'Muratpaşa',
          source: 'request',
          action: 'PATCH /api/v1/admin/groups/:publicId',
          targetType: 'groups',
          targetPublicId: 'group-id',
          createdAt: '2026-10-24T10:00:00Z',
          metadata: {
            outcome: 'success',
            reason: 'İlgi alanı düzeltildi',
            before: { name: 'Eski ad' },
            after: { name: 'Yeni ad' },
            method: 'PATCH',
            httpStatus: 200,
          },
        },
      ],
      nextCursor: null,
    });
    render(<AdminAuditPage locale="tr" regionalOnly />);
    const user = userEvent.setup();
    expect(await screen.findByText('Ada Yönetici')).toBeInTheDocument();
    expect(screen.getByText('İlgi alanı düzeltildi')).toBeInTheDocument();
    expect(screen.getByText(/İlçe yöneticisi · Antalya · Muratpaşa/)).toBeInTheDocument();
    await user.click(screen.getByText('İşlem ayrıntıları'));
    const details = screen.getByText('İşlem ayrıntıları').closest('details')!;
    expect(within(details).getByText('Eski ad')).toBeVisible();
    expect(within(details).getByText('Yeni ad')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Yalnız bu kişiyi izle' }));
    await waitFor(() =>
      expect(api.audit).toHaveBeenLastCalledWith(
        expect.objectContaining({ actorUserId: 'actor-id', regionalOnly: true }),
      ),
    );
    await user.selectOptions(screen.getByRole('combobox', { name: 'Sonuç' }), 'denied');
    await user.click(screen.getByRole('button', { name: 'Filtrele' }));
    await waitFor(() =>
      expect(api.audit).toHaveBeenLastCalledWith(
        expect.objectContaining({ actorUserId: 'actor-id', outcome: 'denied', regionalOnly: true }),
      ),
    );
  });
});
