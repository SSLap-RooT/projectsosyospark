'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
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
