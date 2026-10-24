import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RecommendationItem } from '@sosyospark/contracts';
import { RecommendationRail } from './recommendation-rail';
import { fetchRecommendations, hideRecommendation } from '../survey/survey-api';
import { clearRequestCache } from '../auth/client-request-cache';

vi.mock('../survey/survey-api', () => ({
  fetchRecommendations: vi.fn(),
  hideRecommendation: vi.fn(),
}));

const mockEvent: RecommendationItem = {
  entityType: 'event',
  publicId: '00000000-0000-4000-8000-000000000001',
  slug: 'tech-summit-2026',
  title: 'Yazılım ve Teknoloji Zirvesi',
  subtitle: 'Antalya · Muratpaşa',
  score: 95,
  reasons: [{ code: 'interest', label: 'Yazılım ilgi alanınıza göre' }],
};

const mockGroup: RecommendationItem = {
  entityType: 'group',
  publicId: '00000000-0000-4000-8000-000000000002',
  slug: 'react-turkiye',
  title: 'React Türkiye Topluluğu',
  subtitle: '500+ üye',
  score: 80,
  reasons: [{ code: 'interest', label: 'Topluluk önerisi' }],
};

describe('RecommendationRail component', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    clearRequestCache();
  });

  it('shows a recommended group profile image and keeps the initials fallback without an avatar', async () => {
    vi.mocked(fetchRecommendations).mockResolvedValue([
      { ...mockGroup, avatarUrl: '/api/v1/groups/react-turkiye/avatar' },
      {
        ...mockGroup,
        publicId: '00000000-0000-4000-8000-000000000003',
        slug: 'yerel-grup',
        title: 'Yerel Grup',
        avatarUrl: null,
      },
    ]);
    render(<RecommendationRail locale="tr" surface="rail" />);
    expect(await screen.findByRole('img', { name: mockGroup.title })).toHaveAttribute(
      'src',
      '/api/v1/groups/react-turkiye/avatar',
    );
    expect(screen.getByText('YG')).toBeInTheDocument();
  });

  it('renders "Göz At" and "Yoksay" buttons and does not render "İlgilenmiyorum"', async () => {
    vi.mocked(fetchRecommendations).mockResolvedValueOnce([mockEvent, mockGroup]);

    render(<RecommendationRail locale="tr" surface="rail" />);

    await waitFor(() => {
      expect(screen.getByText('Yazılım ve Teknoloji Zirvesi')).toBeInTheDocument();
    });

    // Old button must not exist
    expect(screen.queryByText('İlgilenmiyorum')).toBeNull();

    // Compact actions must be present
    const viewButtons = screen.getAllByRole('link', { name: 'Göz At' });
    expect(viewButtons).toHaveLength(2);

    const dismissButtons = screen.getAllByRole('button', { name: 'Yoksay' });
    expect(dismissButtons).toHaveLength(2);

    // Event CTA link target verification
    const eventLink = viewButtons[0];
    expect(eventLink).toHaveAttribute('href', '/etkinlikler/tech-summit-2026');
  });

  it('hides item optimistically and sends feedback to backend when "Yoksay" is clicked', async () => {
    const user = userEvent.setup();
    vi.mocked(fetchRecommendations).mockResolvedValueOnce([mockEvent, mockGroup]);
    vi.mocked(hideRecommendation).mockResolvedValueOnce(undefined);

    render(<RecommendationRail locale="tr" surface="rail" />);

    await waitFor(() => {
      expect(screen.getByText('Yazılım ve Teknoloji Zirvesi')).toBeInTheDocument();
    });

    const eventCard = screen.getByText(mockEvent.title).closest('li');
    expect(eventCard).not.toBeNull();
    const dismissButton = within(eventCard!).getByRole('button', { name: 'Yoksay' });
    await user.click(dismissButton);

    // Backend call verification
    expect(hideRecommendation).toHaveBeenCalledTimes(1);
    expect(hideRecommendation).toHaveBeenCalledWith(mockEvent);

    // Item removed from UI
    await waitFor(() => {
      expect(screen.queryByText('Yazılım ve Teknoloji Zirvesi')).toBeNull();
    });
    expect(screen.getByText(mockGroup.title)).toBeInTheDocument();
  });

  it('rolls back item and shows error alert if backend hide call fails', async () => {
    const user = userEvent.setup();
    vi.mocked(fetchRecommendations).mockResolvedValueOnce([mockEvent, mockGroup]);
    vi.mocked(hideRecommendation).mockRejectedValueOnce(new Error('Network error'));

    render(<RecommendationRail locale="tr" surface="rail" />);

    await waitFor(() => {
      expect(screen.getByText('Yazılım ve Teknoloji Zirvesi')).toBeInTheDocument();
    });

    const eventCard = screen.getByText(mockEvent.title).closest('li');
    expect(eventCard).not.toBeNull();
    const dismissButton = within(eventCard!).getByRole('button', { name: 'Yoksay' });
    await user.click(dismissButton);

    // Rollback item and display error
    expect(hideRecommendation).toHaveBeenCalledTimes(1);
    expect(hideRecommendation).toHaveBeenCalledWith(mockEvent);
    await waitFor(() => {
      expect(screen.getByText('Yazılım ve Teknoloji Zirvesi')).toBeInTheDocument();
      expect(
        screen.getByText('Öneri gizlenirken bir sorun oluştu. Lütfen tekrar deneyin.'),
      ).toBeInTheDocument();
    });
    expect(screen.getByText(mockGroup.title)).toBeInTheDocument();
  });
});
