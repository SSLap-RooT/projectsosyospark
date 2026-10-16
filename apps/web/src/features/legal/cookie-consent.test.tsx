import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CookieConsent } from './cookie-consent';

describe('CookieConsent', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('asks a guest once and remembers acceptance', async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      json: async () => ({ authenticated: false }),
    } as Response);

    const first = render(<CookieConsent />);
    fireEvent.click(await screen.findByRole('button', { name: 'Kabul et' }));

    expect(window.localStorage.getItem('ss-cookie-consent-v1')).toBe('accepted');
    expect(screen.queryByRole('dialog', { name: 'Çerez bildirimi' })).not.toBeInTheDocument();
    first.unmount();

    render(<CookieConsent />);
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('dialog', { name: 'Çerez bildirimi' })).not.toBeInTheDocument();
  });

  it('does not interrupt an authenticated member', async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      json: async () => ({ authenticated: true }),
    } as Response);

    render(<CookieConsent />);
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('dialog', { name: 'Çerez bildirimi' })).not.toBeInTheDocument();
  });
});
