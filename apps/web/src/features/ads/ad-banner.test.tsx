import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser, SponsoredFeedItem } from '@sosyospark/contracts';
import { fetchClientSession } from '../auth/client-session';
import { getMessages } from '../locale';
import { AdBanner, AdSlotPreview } from './ad-banner';
import { recordAdClick, recordAdImpression } from './ads-placement-api';

vi.mock('./ads-placement-api', () => ({
  recordAdImpression: vi.fn().mockResolvedValue(true),
  recordAdClick: vi.fn(),
}));
vi.mock('../auth/client-session', () => ({ fetchClientSession: vi.fn() }));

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
    vi.mocked(fetchClientSession).mockResolvedValue({ authenticated: false });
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
    expect(recordAdImpression).toHaveBeenCalledWith(item.publicId, undefined);
    const link = screen.getByRole('link');
    link.addEventListener('click', (event) => event.preventDefault());
    await userEvent.click(link);
    expect(recordAdClick).toHaveBeenCalledWith(item.publicId, undefined);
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

  it.each(['business', 'institution'] as const)(
    'links an empty slot for %s accounts',
    async (accountKind) => {
      vi.mocked(fetchClientSession).mockResolvedValue({
        authenticated: true,
        user: { accountKind } as SessionUser,
      });
      render(<AdSlotPreview slot={1} messages={getMessages('tr')} />);
      expect(screen.getByText('Reklam Alanı 1')).toBeInTheDocument();
      expect(screen.queryByText('Sponsorlu')).not.toBeInTheDocument();
      expect(await screen.findByRole('link', { name: 'Hemen reklam ver' })).toHaveAttribute(
        'href',
        '/yardim?topic=advertising#contact',
      );
    },
  );

  it.each([false, true])(
    'only shows the slot label for members (premium=%s)',
    async (isPremium) => {
      vi.mocked(fetchClientSession).mockResolvedValue({
        authenticated: true,
        user: { accountKind: 'member', premium: { isPremium } } as SessionUser,
      });
      render(<AdSlotPreview slot={2} messages={getMessages('tr')} />);
      await waitFor(() => expect(fetchClientSession).toHaveBeenCalled());
      expect(screen.getByText('Reklam Alanı 2')).toBeInTheDocument();
      expect(screen.queryByRole('link')).not.toBeInTheDocument();
    },
  );

  it('fails closed when session lookup fails', async () => {
    vi.mocked(fetchClientSession).mockRejectedValue(new Error('Offline'));
    render(<AdSlotPreview slot={1} messages={getMessages('tr')} />);
    await waitFor(() => expect(fetchClientSession).toHaveBeenCalled());
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('records a viewable managed impression separately from legacy campaigns', () => {
    render(<AdBanner item={{ ...item, managed: true }} messages={getMessages('tr')} locale="tr" />);
    expect(screen.getByText(item.body)).toBeInTheDocument();
    expect(recordAdImpression).toHaveBeenCalledWith(item.publicId, true);
  });

  it('opens the management target URL in a new tab when the ad has no business', () => {
    const external: SponsoredFeedItem = {
      ...item,
      organizationSlug: '',
      ctaPath: '',
      targetUrl: 'https://ornek.example/kampanya',
    };
    render(<AdBanner item={external} messages={getMessages('tr')} locale="tr" />);
    const link = screen.getByRole('link');
    expect(link).toHaveAttribute('href', 'https://ornek.example/kampanya');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
  });

  it('falls back to the internal business page when no target URL is set', () => {
    render(<AdBanner item={item} messages={getMessages('tr')} locale="tr" />);
    const link = screen.getByRole('link');
    expect(link.getAttribute('href')).toContain('sahil-kahve');
    expect(link).not.toHaveAttribute('target', '_blank');
  });

  it('renders no link for unsafe target URLs', () => {
    const unsafe: SponsoredFeedItem = {
      ...item,
      organizationSlug: '',
      ctaPath: '',
      targetUrl: 'javascript:alert(1)',
    };
    render(<AdBanner item={unsafe} messages={getMessages('tr')} locale="tr" />);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
