import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { getMessages } from '../locale';
import { AppShell } from './app-shell';
import { MobileBottomNav } from './mobile-bottom-nav';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

describe('AppShell', () => {
  const messages = getMessages('tr');

  it('renders landmarks, skip link, and the district gate for visitors', () => {
    render(<AppShell messages={messages} province="antalya" district="muratpasa" />);

    expect(screen.getByRole('link', { name: messages.skipToContent })).toHaveAttribute(
      'href',
      '#main-content',
    );
    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: messages.auth.experienceTitle }),
    ).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: messages.mobileNavLabel })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: messages.a11y.switchToDarkTheme }),
    ).toBeInTheDocument();
    // Visitors get the two real entry points, not an authenticated sidebar.
    const main = screen.getByRole('main');
    expect(within(main).getByRole('link', { name: messages.auth.loginSubmit })).toBeInTheDocument();
    expect(
      within(main).getByRole('link', { name: messages.auth.goToRegister }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: messages.mainNavLabel })).toBeNull();
  });

  it('exposes the active scope as a link to the district feed', () => {
    render(<AppShell messages={messages} province="antalya" district="muratpasa" />);

    const place = screen.getByRole('link', {
      name: `${messages.locationLabel}: Antalya · Muratpasa`,
    });
    expect(place).toHaveClass('app-topbar__place');
  });

  it('adds the sidebar, account menu and direct legal access on authenticated account screens', () => {
    const { rerender } = render(
      <AppShell
        messages={messages}
        province="antalya"
        district="muratpasa"
        active="friends"
        user={{ displayName: 'Ada Lovelace', username: 'ada' }}
      />,
    );

    const sidebar = screen.getByRole('navigation', { name: messages.mainNavLabel });
    expect(sidebar).toBeInTheDocument();
    const friends = screen.getByRole('link', { name: messages.desktopNav.friends });
    expect(friends).toHaveAttribute('aria-current', 'page');
    const mobileNav = screen.getByRole('navigation', { name: messages.mobileNavLabel });
    expect(
      within(mobileNav).getByRole('link', { name: messages.mobileNav.profile }),
    ).toHaveAttribute('href', '/profil');

    for (const active of ['profile', 'settings'] as const) {
      rerender(
        <AppShell
          messages={messages}
          province="antalya"
          district="muratpasa"
          active={active}
          user={{ displayName: 'Ada Lovelace', username: 'ada' }}
        >
          <h1>Hesap alanı</h1>
        </AppShell>,
      );
      const main = within(screen.getByRole('main'));
      expect(main.getByRole('heading', { name: 'Yasal Bilgiler' })).toBeVisible();
      const legal = within(main.getByRole('navigation', { name: 'Yasal Bilgiler' }));
      expect(legal.getAllByRole('link')).toHaveLength(4);
      for (const [label, href] of [
        ['Hakkımızda', '/hakkimizda'],
        ['Teslimat ve İade Şartları', '/teslimat-ve-iade'],
        ['Gizlilik', '/gizlilik'],
        ['Mesafeli Satış Sözleşmesi', '/mesafeli-satis-sozlesmesi'],
      ] as const) {
        const link = legal.getByRole('link', { name: label });
        expect(link).toBeVisible();
        expect(link).toHaveAttribute('href', href);
      }
    }
  });
});

describe('MobileBottomNav', () => {
  const messages = getMessages('tr');

  it('marks the active item and reports navigation for keyboard users', async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();

    render(
      <MobileBottomNav
        messages={messages}
        active="home"
        homeHref="/antalya/muratpasa"
        exploreHref="/kesfet"
        onNavigate={onNavigate}
      />,
    );

    const nav = screen.getByRole('navigation', { name: messages.mobileNavLabel });
    expect(nav.querySelector('[aria-current="page"]')).toHaveAccessibleName(
      messages.mobileNav.home,
    );

    const explore = screen.getByRole('link', { name: messages.mobileNav.explore });
    explore.focus();
    await user.keyboard('{Enter}');
    expect(onNavigate).toHaveBeenCalledWith('explore');
  });

  it('falls back to buttons when a destination is not available', () => {
    render(<MobileBottomNav messages={messages} active="home" />);

    expect(screen.getByRole('button', { name: messages.mobileNav.profile })).toBeInTheDocument();
  });
});
