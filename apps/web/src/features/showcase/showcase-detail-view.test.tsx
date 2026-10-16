import type { ReactNode } from 'react';
import type { ShowcaseItemDetail } from '@sosyospark/contracts';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getMessages } from '../locale';
import { ShowcaseDetailView } from './showcase-detail-view';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('next/link', () => ({
  default: ({ children, ...props }: { children: ReactNode; href: string }) => (
    <a {...props}>{children}</a>
  ),
}));

const messages = getMessages('tr');
const item: ShowcaseItemDetail = {
  publicId: '00000000-0000-4000-8000-000000000001',
  title: 'Uzunürünbaşlığı'.repeat(8),
  description: 'Uzunaçıklama'.repeat(30),
  priceKurus: '99999999',
  status: 'active',
  itemType: 'second_hand',
  deliveryMethod: 'shipping',
  images: [1, 2, 3, 4, 5].map((n) => ({
    id: `00000000-0000-4000-8000-00000000000${n}`,
    imageKey: `showcase/${n}.webp`,
    imageUrl: `/fixture/${n}.webp`,
    sortOrder: n - 1,
    createdAt: '2026-10-16T00:00:00.000Z',
  })),
  location: {
    provinceId: '00000000-0000-4000-8000-000000000010',
    provinceName: 'İstanbul',
    districtId: '00000000-0000-4000-8000-000000000011',
    districtName: 'Merkez',
  },
  owner: {
    username: 'uzunkullaniciadi'.repeat(2),
    displayName: 'Uzunsatıcıadı'.repeat(5),
    avatarUrl: null,
    avatarInitials: 'US',
    memberSince: '2026-10-01T00:00:00.000Z',
  },
  isOwner: false,
  canMessage: true,
  createdAt: '2026-10-16T00:00:00.000Z',
  updatedAt: '2026-10-16T00:00:00.000Z',
};

afterEach(cleanup);

function renderItem() {
  return render(
    <ShowcaseDetailView
      locale="tr"
      messages={messages}
      item={item}
      username={item.owner.username}
    />,
  );
}

describe('showcase detail responsive content', () => {
  it('keeps the status in the wrapping price row and the profile link wrappable', () => {
    renderItem();
    expect(screen.getByText(messages.showcase.statusActive).parentElement).toHaveClass(
      'showcase-info__summary',
    );
    expect(screen.getAllByRole('link')[0]).toHaveClass('showcase-detail__back');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(item.title);
    expect(screen.getByText(item.description)).toBeInTheDocument();
  });

  it('retains all gallery thumbnails and switches the full image on tap', () => {
    renderItem();
    expect(screen.getAllByRole('button', { name: /^Görsel / })).toHaveLength(5);
    fireEvent.click(screen.getByRole('button', { name: 'Görsel 5' }));
    expect(screen.getByAltText(item.title)).toHaveAttribute('src', '/fixture/5.webp');
  });
});
