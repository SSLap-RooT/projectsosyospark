'use client';

import { Drawer } from '@sosyospark/ui';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { authPath } from '../auth/routes';
import type { Locale, Messages } from '../locale';
import { manageNav, primaryNav, secondaryNav, type ShellNavKey } from './shell-nav';

const copy = {
  tr: { title: 'Menü', close: 'Menüyü kapat', description: 'SosyoSpark bölümlerini keşfet.' },
  en: { title: 'Menu', close: 'Close menu', description: 'Explore SosyoSpark sections.' },
  de: { title: 'Menü', close: 'Menü schließen', description: 'Entdecke die SosyoSpark-Bereiche.' },
} as const;

export function MobileMenu({
  locale,
  messages,
  active,
  isAdmin,
  canAccessAuctions,
}: {
  locale: Locale;
  messages: Messages;
  active: ShellNavKey;
  isAdmin: boolean;
  canAccessAuctions: boolean;
}) {
  const [open, setOpen] = useState(false);
  const t = copy[locale];
  const items = [...primaryNav, ...secondaryNav, ...manageNav].filter(
    (item) =>
      [
        'groups',
        'organizations',
        'campaigns',
        'pharmacies',
        'publicNews',
        'myShowcase',
        'settings',
      ].includes(item.key) ||
      (item.key === 'admin' && isAdmin) ||
      (item.key === 'auctions' && canAccessAuctions),
  );

  useEffect(() => {
    const resize = () => {
      if (window.innerWidth >= 768) setOpen(false);
    };
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);

  return (
    <Drawer
      open={open}
      onOpenChange={setOpen}
      title={t.title}
      description={t.description}
      closeLabel={t.close}
      className="app-mobile-menu"
      trigger={
        <button type="button" className="app-iconbtn app-mobile-menu__trigger" aria-label={t.title}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M4 6h16M4 12h16M4 18h16"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        </button>
      }
    >
      <nav aria-label={t.title}>
        <ul className="app-mobile-menu__links">
          {items.map((item) => (
            <li key={item.key}>
              <Link
                href={authPath(locale, item.routeKey!)}
                aria-current={item.key === active ? 'page' : undefined}
                onClick={() => setOpen(false)}
              >
                <item.Icon size={22} />
                {item.label(messages)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </Drawer>
  );
}
