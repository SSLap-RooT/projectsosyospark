import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ManualAd } from '@sosyospark/contracts';
import { AdminAdsPage } from './admin-manual-ads';
import { AdminRoleProvider } from '../admin/admin-role';

function SuperAdminAdsPage({ locale }: { locale: 'tr' }) {
  return (
    <AdminRoleProvider role="super_admin">
      <AdminAdsPage locale={locale} />
    </AdminRoleProvider>
  );
}

// Exercise the real supportRequest client and response parsers, not a mocked client.
const adsPath = '/api/v1/manual-ads/admin';
const businessesPath = `${adsPath}/businesses`;
const ad: ManualAd = {
  publicId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  organizationProfilePublicId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  organizationName: 'Local cafe',
  title: 'Coffee offer',
  body: 'Visit our local cafe',
  active: true,
  targetScope: 'district',
  targetProvinces: [],
  imageUrl: null,
};
const businesses = {
  businesses: [
    {
      publicId: ad.organizationProfilePublicId,
      name: 'Local cafe',
      location: 'Antalya / Muratpaşa',
    },
  ],
};
const fetchMock = vi.fn<typeof fetch>();

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function expectRequestsPerEndpoint(count: number) {
  expect(fetchMock).toHaveBeenCalledTimes(count * 2);
  for (const path of [adsPath, businessesPath]) {
    expect(fetchMock.mock.calls.filter(([url]) => url === path)).toHaveLength(count);
    expect(fetchMock).toHaveBeenCalledWith(
      path,
      expect.objectContaining({ method: 'GET', credentials: 'include', cache: 'no-store' }),
    );
  }
}

async function expectNoAutomaticRetry(count: number) {
  vi.useFakeTimers();
  try {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(11_000);
    });
    expectRequestsPerEndpoint(count);
  } finally {
    vi.useRealTimers();
  }
}

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url) =>
    json(url === businessesPath ? businesses : { ads: [ad] }),
  );
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('manual ad initial load and retry lifecycle', () => {
  it.each([false, true])('terminates initial loading on success (empty=%s)', async (empty) => {
    fetchMock.mockImplementation(async (url) =>
      json(url === businessesPath ? businesses : { ads: empty ? [] : [ad] }),
    );
    const { rerender } = render(<SuperAdminAdsPage locale="tr" />);
    expect(screen.getByRole('status')).toHaveTextContent('Yükleniyor…');
    if (empty) await screen.findByText('Henüz kayıt yok.');
    else await screen.findByRole('heading', { name: ad.title });
    expect(screen.queryByText('Yükleniyor…')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tekrar dene' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Yeni reklam' })).toBeEnabled();
    rerender(<SuperAdminAdsPage locale="tr" />);
    await expectNoAutomaticRetry(1);
  });

  it.each([
    [adsPath, 401],
    [adsPath, 403],
    [adsPath, 503],
    [businessesPath, 500],
  ] as const)(
    'terminates loading for %s HTTP %s without automatic retries',
    async (path, status) => {
      fetchMock.mockImplementation(async (url) =>
        url === path
          ? json({ code: 'HTTP_ERROR', message: 'private error details' }, status)
          : json(url === businessesPath ? businesses : { ads: [ad] }),
      );
      const { rerender } = render(<SuperAdminAdsPage locale="tr" />);
      expect(await screen.findByRole('alert')).toHaveTextContent('Reklam listesi yüklenemedi.');
      expect(screen.queryByText('private error details')).not.toBeInTheDocument();
      expect(screen.queryByText('Yükleniyor…')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Yeni reklam' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Tekrar dene' })).toBeEnabled();
      // The other endpoint succeeding must not expose a partially loaded form.
      expect(screen.queryByRole('heading', { name: ad.title })).not.toBeInTheDocument();
      rerender(<SuperAdminAdsPage locale="tr" />);
      await expectNoAutomaticRetry(1);
    },
  );

  it.each(['network', 'invalid-json', 'invalid-schema'])(
    'handles %s without a render exception',
    async (failure) => {
      fetchMock.mockImplementation(async (url) => {
        if (url === businessesPath) return json(businesses);
        if (failure === 'network') throw new TypeError('Failed to fetch');
        if (failure === 'invalid-json') return new Response('<html>unavailable</html>');
        return json({ ads: null });
      });
      render(<SuperAdminAdsPage locale="tr" />);
      await screen.findByRole('alert');
      expect(screen.queryByText('Yükleniyor…')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Tekrar dene' })).toBeEnabled();
      await expectNoAutomaticRetry(1);
    },
  );

  it('waits for both responses and retries only once after an explicit user action', async () => {
    fetchMock.mockImplementation(async (url) =>
      url === adsPath ? json({ code: 'NOT_READY' }, 503) : json(businesses),
    );
    render(<SuperAdminAdsPage locale="tr" />);
    await screen.findByRole('alert');
    await expectNoAutomaticRetry(1);

    let completeBusinesses: (response: Response) => void = () => {
      throw new Error('Business request has not started');
    };
    const delayedBusinesses = new Promise<Response>((resolve) => {
      completeBusinesses = resolve;
    });
    fetchMock.mockImplementation(async (url) =>
      url === businessesPath ? delayedBusinesses : json({ ads: [ad] }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Tekrar dene' }));
    expect(screen.getByRole('status')).toHaveTextContent('Yükleniyor…');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tekrar dene' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Yeni reklam' })).toBeDisabled();
    expectRequestsPerEndpoint(2);
    await act(async () => {
      completeBusinesses(json(businesses));
    });
    await screen.findByRole('heading', { name: ad.title });
    expect(screen.queryByText('Yükleniyor…')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Yeni reklam' })).toBeEnabled();
    await expectNoAutomaticRetry(2);
  });
});
