import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SponsoredFeedItem } from '@sosyospark/contracts';
import { getMessages } from '../locale';
import { AdBanner, AdSlotPreview } from './ad-banner';
import { recordAdClick, recordAdImpression } from './ads-placement-api';

vi.mock('./ads-placement-api', () => ({
  recordAdImpression: vi.fn().mockResolvedValue(true),
  recordAdClick: vi.fn(),
}));

const item: SponsoredFeedItem = {
  type: 'sponsored',
  publicId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  title: 'Hafta sonu kahvesi',
  body: 'Uzun gövde metni gösterilmemeli',
  labelKey: 'sponsored',
  targetScope: 'district',
  imageUrl: '/api/v1/ads/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/image',
  imageMobileUrl: '/api/v1/ads/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/image?variant=mobile',
  organizationName: 'Sahil Kahve',
  organizationSlug: 'sahil-kahve',
  ctaLabel: 'İncele',
  ctaPath: '/isletmeler/sahil-kahve',
};

describe('AdBanner', () => {
  beforeEach(() => {
    vi.mocked(recordAdImpression).mockClear();
    vi.mocked(recordAdClick).mockClear();
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        callback: IntersectionObserverCallback;
        constructor(callback: IntersectionObserverCallback) {
          this.callback = callback;
        }
        observe(target: Element) {
          this.callback(
            [
              {
                isIntersecting: true,
                intersectionRatio: 0.8,
                target,
                time: 0,
                boundingClientRect: target.getBoundingClientRect(),
                intersectionRect: target.getBoundingClientRect(),
                rootBounds: null,
              } as IntersectionObserverEntry,
            ],
            this as unknown as IntersectionObserver,
          );
        }
        disconnect() {}
        unobserve() {}
        takeRecords() {
          return [];
        }
        root = null;
        rootMargin = '';
        thresholds = [0.5];
      },
    );
  });

  it('renders a compact sponsored card and records a viewable impression', async () => {
    render(<AdBanner item={item} messages={getMessages('tr')} locale="tr" />);
    expect(screen.getByText('Sponsorlu')).toBeInTheDocument();
    expect(screen.getByText('Sahil Kahve')).toBeInTheDocument();
    expect(screen.getByText('Hafta sonu kahvesi')).toBeInTheDocument();
    expect(screen.queryByText('Uzun gövde metni gösterilmemeli')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /incele/i })).not.toBeInTheDocument();
    expect(recordAdImpression).toHaveBeenCalledWith(item.publicId);
    const link = screen.getByRole('link');
    link.addEventListener('click', (event) => event.preventDefault());
    await userEvent.click(link);
    expect(recordAdClick).toHaveBeenCalledWith(item.publicId);
  });

  it('does not write an impression when the banner is off-screen', () => {
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe() {}
        disconnect() {}
        unobserve() {}
        takeRecords() {
          return [];
        }
        root = null;
        rootMargin = '';
        thresholds = [0.5];
      },
    );
    render(<AdBanner item={item} messages={getMessages('tr')} locale="tr" />);
    expect(recordAdImpression).not.toHaveBeenCalled();
  });

  it('links an empty slot to the advertising contact form', () => {
    render(<AdSlotPreview slot={1} messages={getMessages('tr')} />);
    expect(screen.getByText('Reklam Alanı 1')).toBeInTheDocument();
    expect(screen.queryByText('Sponsorlu')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Hemen reklam ver' })).toHaveAttribute(
      'href',
      '/yardim?topic=advertising#contact',
    );
  });

  it('renders managed content without automatic campaign tracking', () => {
    render(<AdBanner item={{ ...item, managed: true }} messages={getMessages('tr')} locale="tr" />);
    expect(screen.getByText(item.body)).toBeInTheDocument();
    expect(recordAdImpression).not.toHaveBeenCalled();
  });
});
