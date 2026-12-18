'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import type { Locale } from '../locale';

const copy = {
  tr: {
    menu: 'Yönetim menüsü',
    search: 'Menüde ara',
    empty: 'Bu adla bir bölüm bulunamadı.',
    clear: 'Aramayı temizle',
  },
  en: {
    menu: 'Admin menu',
    search: 'Search menu',
    empty: 'No sections found.',
    clear: 'Clear search',
  },
  de: {
    menu: 'Verwaltungsmenü',
    search: 'Menü durchsuchen',
    empty: 'Keine Bereiche gefunden.',
    clear: 'Suche löschen',
  },
};

export function AdminNavScroll({
  active,
  locale,
  groups,
}: {
  active: string;
  locale: Locale;
  groups: {
    caption: string;
    items: { key: string; label: string; href: string; icon: ReactNode }[];
  }[];
}) {
  const hasNews = groups.some((group) => group.items.some((item) => item.key === 'news'));
  const [pending, setPending] = useState<number | null>(null);
  useEffect(() => {
    if (!hasNews) return;
    let ticket = 0;
    let previous: number | undefined;
    const update = async () => {
      if (document.hidden) return;
      const current = ++ticket;
      try {
        const response = await fetch('/api/v1/news/review/count', {
          credentials: 'include',
          cache: 'no-store',
        });
        if (!response.ok) throw new Error();
        const { pending: count } = await response.json();
        if (!Number.isSafeInteger(count) || count < 0) throw new Error();
        if (current !== ticket) return;
        setPending(count);
        if (previous !== undefined && previous !== count)
          window.dispatchEvent(new Event('news-queue-changed'));
        previous = count;
      } catch {
        if (current === ticket) setPending(null);
      }
    };
    void update();
    const timer = window.setInterval(update, 60000);
    document.addEventListener('visibilitychange', update);
    window.addEventListener('news-decision-saved', update);
    return () => {
      ticket++;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
      window.removeEventListener('news-decision-saved', update);
    };
  }, [hasNews]);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const c = copy[locale];
  const normalize = (value: string) =>
    value
      .toLocaleLowerCase(locale)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  const query = normalize(search.trim());
  const filtered = groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) =>
        normalize(`${group.caption} ${item.label}`).includes(query),
      ),
    }))
    .filter((group) => group.items.length);
  const selected = groups.flatMap((group) => group.items).find((item) => item.key === active);
  return (
    <div className="adm-menu">
      <button
        type="button"
        className="adm-menu__toggle"
        aria-expanded={open}
        aria-controls="admin-navigation"
        onClick={() => setOpen((value) => !value)}
      >
        <span>
          {c.menu}
          <strong>{selected?.label}</strong>
        </span>
        <span aria-hidden="true">{open ? '−' : '+'}</span>
      </button>
      <div id="admin-navigation" className={`adm-menu__content${open ? ' is-open' : ''}`}>
        <label className="ss-label adm-menu__search">
          {c.search}
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
        </label>
        {query ? (
          <button
            type="button"
            className="ss-button ss-button--ghost"
            onClick={() => setSearch('')}
          >
            {c.clear}
          </button>
        ) : null}
        {!filtered.length ? <p role="status">{c.empty}</p> : null}
        <div className="adm-nav__scroll">
          {filtered.map((group) => (
            <div key={group.caption}>
              <p className="adm-nav__caption">{group.caption}</p>
              <ul className="adm-nav__group">
                {group.items.map((item) => (
                  <li key={item.key}>
                    <Link
                      href={item.href}
                      className={`adm-nav__link${item.key === active ? ' is-active' : ''}`}
                      aria-current={item.key === active ? 'page' : undefined}
                      onClick={() => {
                        setOpen(false);
                        setSearch('');
                      }}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                      {item.key === 'news' && !!pending ? (
                        <strong
                          className="adm-nav__count"
                          aria-label={
                            pending +
                            ' ' +
                            {
                              tr: 'onay bekleyen haber',
                              en: 'pending stories',
                              de: 'offene Meldungen',
                            }[locale]
                          }
                        >
                          {pending}
                        </strong>
                      ) : null}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
