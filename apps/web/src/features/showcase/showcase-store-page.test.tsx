import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { publicUserProfileSchema, type ShowcaseItemSummary } from '@sosyospark/contracts';
import { getMessages } from '../locale';
import { myShowcasePath } from '../auth/routes';
import { ShowcaseStorePage } from './showcase-store-page';
import { fetchPublicProfile } from '../social/social-api';
import { fetchPublicShowcase } from './showcase-api';
vi.mock('../social/social-api', () => ({ fetchPublicProfile: vi.fn() }));
vi.mock('./showcase-api', () => ({ fetchPublicShowcase: vi.fn() }));
const profile = publicUserProfileSchema.parse({
  username: 'ada',
  displayName: 'Ada',
  firstName: 'Ada',
  lastName: null,
  bio: 'A local collection.',
  coverUrl: null,
  avatar: { kind: 'placeholder', initials: 'A', avatarKey: null, avatarUrl: null },
  memberSince: '2026-01-01T00:00:00Z',
  location: null,
  friendshipStatus: 'none',
  viewer: { blockedByViewer: false, blocksViewer: false, mutedByViewer: false },
  friendCount: 0,
  socialContext: null,
  badges: [],
});
function product(
  n: number,
  status: ShowcaseItemSummary['status'],
  title: string,
): ShowcaseItemSummary {
  return {
    publicId: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    title,
    itemType: 'second_hand',
    priceKurus: '12000',
    status,
    deliveryMethod: 'negotiable',
    coverImageUrl: null,
    location: {
      provinceId: '00000000-0000-4000-8000-000000000080',
      provinceName: 'Antalya',
      districtId: '00000000-0000-4000-8000-000000000081',
      districtName: 'Muratpaşa',
    },
    createdAt: '2026-01-01T00:00:00Z',
  };
}
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(fetchPublicProfile).mockResolvedValue(profile);
  vi.mocked(fetchPublicShowcase).mockResolvedValue({
    items: [
      product(1, 'active', 'Camera'),
      product(2, 'reserved', 'Bag'),
      product(3, 'sold', 'Bicycle'),
      product(4, 'draft', 'Private draft'),
    ],
    totalCount: 4,
    isOwner: false,
    accessState: 'active',
  });
});
describe('dedicated showcase store', () => {
  it('renders a store with public product links and filters the existing catalog without exposing drafts', async () => {
    render(<ShowcaseStorePage locale="en" username="ada" />);
    expect(await screen.findByRole('heading', { name: 'Ada', exact: true })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View profile' })).toHaveAttribute(
      'href',
      '/en/user/ada',
    );
    expect(screen.getByRole('link', { name: /Camera/ })).toHaveAttribute(
      'href',
      '/en/user/ada/showcase/00000000-0000-4000-8000-000000000001',
    );
    expect(screen.queryByText('Private draft')).toBeNull();
    await userEvent.type(
      screen.getByRole('searchbox', { name: 'Search showcase products' }),
      'Bag',
    );
    expect(screen.getByRole('link', { name: /Bag/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Camera/ })).toBeNull();
    expect(fetchPublicShowcase).toHaveBeenCalledExactlyOnceWith('ada');
  });
  it('does not expose a catalog when either profile blocking rule applies', async () => {
    vi.mocked(fetchPublicProfile).mockResolvedValue({
      ...profile,
      viewer: { ...profile.viewer, blocksViewer: true },
    });
    render(<ShowcaseStorePage locale="en" username="ada" />);
    expect(await screen.findByText('This showcase is currently unavailable.')).toBeInTheDocument();
    expect(screen.queryByText('Camera')).toBeNull();
  });
  it('offers the management destination only to the actual owner', async () => {
    vi.mocked(fetchPublicShowcase).mockResolvedValue({
      items: [],
      totalCount: 0,
      isOwner: true,
      accessState: 'active',
    });
    render(<ShowcaseStorePage locale="en" username="ada" />);
    expect(
      await screen.findByRole('link', { name: getMessages('en').showcase.manageShowcase }),
    ).toHaveAttribute('href', myShowcasePath('en'));
  });
});
