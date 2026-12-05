import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { authPath } from '../auth/routes';
import { getMessages, type Locale } from '../locale';
import { MobileMenu } from './mobile-menu';

describe('mobile section menu', () => {
  it.each(['tr', 'en', 'de'] satisfies Locale[])(
    'opens real destinations and closes with Escape in %s',
    async (locale) => {
      const messages = getMessages(locale);
      render(
        <MobileMenu
          locale={locale}
          messages={messages}
          active="groups"
          isAdmin={false}
          canAccessAuctions={false}
        />,
      );
      const trigger = screen.getByRole('button', { name: locale === 'en' ? 'Menu' : 'Menü' });
      trigger.focus();
      fireEvent.click(trigger);
      const dialog = screen.getByRole('dialog');
      const links = within(dialog).getAllByRole('link');
      expect(links.map((link) => link.getAttribute('href'))).toEqual([
        authPath(locale, 'groups'),
        authPath(locale, 'organizations'),
        authPath(locale, 'campaigns'),
        authPath(locale, 'pharmacies'),
        authPath(locale, 'publicNews'),
        authPath(locale, 'myShowcase'),
        authPath(locale, 'security'),
      ]);
      expect(links[0]).toHaveAttribute('aria-current', 'page');
      expect(within(dialog).queryByRole('link', { name: messages.shell.adminConsole })).toBeNull();
      fireEvent.keyDown(dialog, { key: 'Escape' });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(trigger).toHaveFocus();
    },
  );

  it('exposes the management panel only when the session allows it', () => {
    const messages = getMessages('tr');
    render(<MobileMenu locale="tr" messages={messages} active="admin" isAdmin canAccessAuctions />);
    fireEvent.click(screen.getByRole('button', { name: 'Menü' }));
    expect(
      within(screen.getByRole('dialog')).getByRole('link', { name: messages.shell.adminConsole }),
    ).toHaveAttribute('href', '/yonetim');
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 });
    fireEvent(window, new Event('resize'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
