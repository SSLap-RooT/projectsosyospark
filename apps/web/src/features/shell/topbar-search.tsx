'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { fetchCityDiscover } from '../discover/discover-api';
import { IconSearch } from '../../components/icons';
import { UserAvatar } from '../../components/ui';
import { eventPath, groupPath, organizationPath, publicUserPath } from '../auth/routes';
import type { Locale, Messages } from '../locale';
import { searchPeople, type PeopleSearchResult } from '../social/social-api';

export function TopbarSearch({
  messages,
  locale,
  variant = 'inline',
  autoFocus = false,
}: {
  messages: Messages;
  locale: Locale;
  variant?: 'inline' | 'page';
  autoFocus?: boolean;
}) {
  const [local, setLocal] = useState<{ href: string; label: string }[]>([]);
  const [failed, fail] = useState(false);
  const [full, setFull] = useState(false);
  const listId = useId();
  const [term, setTerm] = useState('');
  const [results, setResults] = useState<PeopleSearchResult[] | null>(null);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const trimmed = term.trim();
    if (trimmed.length < 2) {
      setResults(null);
      return undefined;
    }
    let active = true;
    const timer = setTimeout(() => {
      void Promise.all([
        searchPeople(trimmed),
        ...(['events', 'groups', 'businesses'] as const).map((c) =>
          fetchCityDiscover(c, full ? 30 : 4, { q: trimmed }),
        ),
      ] as const)
        .then(([users, ...data]) => {
          if (!active) return;
          setResults(users);
          setLocal(
            data.flatMap((d) => [
              ...d.events.map((x) => ({
                label: 'Etkinlik · ' + x.title,
                href: eventPath(locale, x.slug),
              })),
              ...d.groups.map((x) => ({
                label: 'Grup · ' + x.name,
                href: groupPath(locale, x.slug),
              })),
              ...d.businesses.map((x) => ({
                label: 'İşletme · ' + x.displayName,
                href: organizationPath(locale, x.slug),
              })),
            ]),
          );
        })
        .catch(() => {
          if (active) {
            fail(true);
            setResults([]);
          }
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [term, locale, full]);

  useEffect(() => {
    function onPointerDown(event: MouseEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  const showResults = open && results !== null;

  return (
    <div className="app-search" ref={containerRef}>
      <IconSearch className="app-search__icon" size={18} />
      <input
        type="search"
        role="combobox"
        aria-expanded={showResults}
        aria-controls={listId}
        aria-label={messages.shell.searchPeople}
        maxLength={80}
        placeholder={
          locale === 'tr' ? 'Kişi, etkinlik, grup, işletme' : messages.shell.searchPeople
        }
        value={term}
        autoComplete="off"
        autoFocus={autoFocus}
        suppressHydrationWarning
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          setLocal([]);
          setResults(null);
          fail(false);
          setFull(false);
          setTerm(event.target.value);
          setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            containerRef.current?.querySelector<HTMLAnchorElement>('a')?.focus();
          }
          if (event.key === 'Escape') setOpen(false);
          if (event.key === 'Enter') {
            event.preventDefault();
            setOpen(true);
            setFull(true);
          }
        }}
      />
      {showResults ? (
        <div
          className={`app-search__panel${variant === 'page' || full ? ' app-search__panel--page' : ''}`}
        >
          {full ? <strong>Arama sonuçları · {term}</strong> : null}
          {failed ? (
            <p role="alert">Sonuçlar alınamadı. Lütfen yeniden deneyin.</p>
          ) : results.length + local.length === 0 ? (
            <p className="app-search__empty">{messages.shell.peopleEmpty}</p>
          ) : (
            <ul
              onKeyDown={(event) => {
                if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
                event.preventDefault();
                const links = Array.from(event.currentTarget.querySelectorAll('a'));
                const next =
                  links.indexOf(event.target as HTMLAnchorElement) +
                  (event.key === 'ArrowDown' ? 1 : -1);
                if (next < 0) containerRef.current?.querySelector('input')?.focus();
                else links[next]?.focus();
              }}
              id={listId}
              className="app-search__list"
            >
              {local.map((x) => (
                <li key={x.href}>
                  <a className="app-search__hit" href={x.href}>
                    {x.label}
                  </a>
                </li>
              ))}
              {results.map((user) => (
                <li key={user.userId}>
                  <a className="app-search__hit" href={publicUserPath(locale, user.username)}>
                    <UserAvatar name={user.displayName} src={user.avatarUrl} size="xs" />
                    <span className="app-search__hit-text">
                      <strong className="ss-truncate">{user.displayName}</strong>
                      <span className="ss-truncate">@{user.username}</span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
