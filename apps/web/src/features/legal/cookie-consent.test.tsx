import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COOKIE_NOTICE_KEY, CookieConsent, CookiePreferencesButton } from './cookie-consent';

vi.mock('next/navigation', () => ({ usePathname: () => '/' }));

describe('CookieConsent', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('shows the notice once without pretending essential cookies require consent', async () => {
    const first = render(<CookieConsent />);
    fireEvent.click(await screen.findByRole('button', { name: 'Anladım' }));
    expect(JSON.parse(window.localStorage.getItem(COOKIE_NOTICE_KEY) ?? '{}')).toMatchObject({
      version: 2,
    });
    expect(
      screen.queryByRole('complementary', { name: 'Çerezler ve gizliliğiniz' }),
    ).not.toBeInTheDocument();
    first.unmount();
    render(<CookieConsent />);
    expect(fetch).not.toHaveBeenCalled();
    expect(
      screen.queryByRole('complementary', { name: 'Çerezler ve gizliliğiniz' }),
    ).not.toBeInTheDocument();
  });

  it('also informs signed-in members instead of silently hiding the notice', async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      json: async () => ({ authenticated: true }),
    } as Response);

    render(<CookieConsent />);
    expect(await screen.findByRole('button', { name: 'Anladım' })).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('reopens preferences from the footer and shows no fake tracking switches', async () => {
    window.localStorage.setItem(COOKIE_NOTICE_KEY, JSON.stringify({ version: 2 }));
    render(
      <>
        <CookieConsent />
        <CookiePreferencesButton />
      </>,
    );
    const trigger = screen.getByRole('button', { name: 'Çerez tercihleri' });
    trigger.focus();
    fireEvent.click(trigger);
    expect(await screen.findByRole('dialog', { name: 'Çerez tercihleri' })).toBeInTheDocument();
    expect(screen.getByText('Harici analiz ve reklam takibi')).toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tamam' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it('remains dismissible when browser storage is unavailable', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('unavailable');
    });
    render(<CookieConsent />);
    fireEvent.click(await screen.findByRole('button', { name: 'Anladım' }));
    expect(
      screen.queryByRole('complementary', { name: 'Çerezler ve gizliliğiniz' }),
    ).not.toBeInTheDocument();
  });
});
