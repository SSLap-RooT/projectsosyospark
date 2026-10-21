import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CommunityApplicationsPage } from './governance-pages';
import { createCommunityApplication, fetchMyCommunityApplications } from './governance-api';

vi.mock('../auth/api', () => ({
  listProvinces: async () => ({ provinces: [{ id: 'province', name: 'Antalya' }] }),
  listDistricts: async () => ({ districts: [{ id: 'district', name: 'Muratpaşa' }] }),
}));
vi.mock('../groups/groups-api', () => ({ fetchMyGroups: async () => ({ groups: [] }) }));
vi.mock('./governance-api', () => ({
  COMMUNITY_ROLES: ['group_representative', 'province_representative', 'district_representative'],
  fetchMyCommunityApplications: vi.fn(),
  createCommunityApplication: vi.fn(),
}));

const application = {
  publicId: 'application',
  role: 'province_representative',
  status: 'pending',
  group: null,
  province: { id: 'province', name: 'Antalya', slug: 'antalya' },
  district: null,
  createdAt: '2026-10-21T00:00:00Z',
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(fetchMyCommunityApplications).mockResolvedValue([]);
  vi.mocked(createCommunityApplication).mockResolvedValue(application as never);
});

describe('community applications submission', () => {
  it.each(['province_representative', 'district_representative'])(
    'confirms a saved %s application after the asynchronous request',
    async (role) => {
      render(<CommunityApplicationsPage locale="tr" />);
      fireEvent.change(screen.getByLabelText('Rol'), { target: { value: role } });
      await screen.findByRole('option', { name: 'Antalya' });
      fireEvent.change(screen.getByLabelText('İl'), { target: { value: 'province' } });
      if (role === 'district_representative')
        await screen.findByRole('option', { name: 'Muratpaşa' });
      const statement = screen.getByLabelText('Gerekçe');
      fireEvent.change(statement, {
        target: { value: 'Bölgemdeki topluluk çalışmalarını yönetmek istiyorum.' },
      });
      fireEvent.submit(statement.closest('form')!);
      expect(
        await screen.findByText('Başvurun alındı ve incelemeye iletildi.'),
      ).toBeInTheDocument();
      expect(screen.queryByText('Başvuru tamamlanamadı.')).not.toBeInTheDocument();
      expect(statement).toHaveValue('');
      expect(screen.getByText('Bekliyor')).toBeInTheDocument();
      expect(createCommunityApplication).toHaveBeenCalledTimes(1);
      expect(fetchMyCommunityApplications).toHaveBeenCalledTimes(1);
    },
  );

  it('keeps entered text and offers another submission when the API fails', async () => {
    vi.mocked(createCommunityApplication).mockRejectedValueOnce(new Error('offline'));
    render(<CommunityApplicationsPage locale="tr" />);
    fireEvent.change(screen.getByLabelText('Rol'), {
      target: { value: 'province_representative' },
    });
    await screen.findByRole('option', { name: 'Antalya' });
    fireEvent.change(screen.getByLabelText('İl'), { target: { value: 'province' } });
    const statement = screen.getByLabelText('Gerekçe');
    fireEvent.change(statement, {
      target: { value: 'Bölgemdeki topluluk çalışmalarını yönetmek istiyorum.' },
    });
    fireEvent.submit(statement.closest('form')!);
    expect(await screen.findByText('Başvuru tamamlanamadı.')).toBeInTheDocument();
    expect(statement).not.toHaveValue('');
    expect(screen.queryByText('Başvurun alındı ve incelemeye iletildi.')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Başvur' })).toBeEnabled());
  });
});
