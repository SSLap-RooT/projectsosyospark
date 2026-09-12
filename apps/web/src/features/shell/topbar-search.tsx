'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { IconSearch } from '../../components/icons';
import { UserAvatar } from '../../components/ui';
import { publicUserPath } from '../auth/routes';
import type { Locale, Messages } from '../locale';
import { searchPeople, type PeopleSearchResult } from '../social/social-api';

/**
 * People search. The API only exposes user lookup (mention search), so the
 * topbar searches people rather than pretending to search everything.
 */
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
  const router = useRouter();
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
      void searchPeople(trimmed)
        .then((users) => {
          if (active) setResults(users);
        })
        .catch(() => {
          if (active) setResults([]);
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [term]);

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
        placeholder={messages.shell.searchPeople}
        value={term}
        autoComplete="off"
        autoFocus={autoFocus}
        suppressHydrationWarning
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          setTerm(event.target.value);
          setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setOpen(false);
          if (event.key === 'Enter' && results && results[0]) {
            router.push(publicUserPath(locale, results[0].username));
            setOpen(false);
          }
        }}
      />
      {showResults ? (
        <div className={`app-search__panel${variant === 'page' ? ' app-search__panel--page' : ''}`}>
          {results.length === 0 ? (
            <p className="app-search__empty">{messages.shell.peopleEmpty}</p>
          ) : (
            <ul id={listId} className="app-search__list">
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
