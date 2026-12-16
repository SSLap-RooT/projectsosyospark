'use client';

import Link from 'next/link';
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Dialog } from '@sosyospark/ui';
import {
  IconCalendar,
  IconChevronRight,
  IconGroups,
  IconHash,
  IconUser,
  IconUsers,
} from '../../components/icons';
import { authPath } from '../auth/routes';
import type { Locale } from '../locale';

type Copy = {
  title: string;
  body: string;
  login: string;
  register: string;
  close: string;
};

const COPY: Record<Locale, Copy> = {
  tr: {
    title: 'Devam etmek için giriş yap',
    body: 'Bu işlemi yapmak için hesabına giriş yapmalısın. Giriş yaptıktan sonra bu sayfaya geri döneceksin.',
    login: 'Giriş yap',
    register: 'Hesap oluştur',
    close: 'Kapat',
  },
  en: {
    title: 'Log in to continue',
    body: 'You need to log in to do this. You will come back to this page right after.',
    login: 'Log in',
    register: 'Create account',
    close: 'Close',
  },
  de: {
    title: 'Melde dich an, um fortzufahren',
    body: 'Dafür musst du dich anmelden. Danach kehrst du auf diese Seite zurück.',
    login: 'Anmelden',
    register: 'Konto erstellen',
    close: 'Schließen',
  },
};

const GuestLoginContext = createContext<(() => void) | null>(null);

/**
 * Wraps a public preview and turns every guarded action into the same login
 * prompt. Visitors keep reading the real page; only actions are gated.
 */
export function GuestActionProvider({
  locale,
  returnPath,
  children,
}: {
  locale: Locale;
  returnPath: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const copy = COPY[locale];
  const openDialog = useCallback(() => setOpen(true), []);
  const loginHref = useMemo(
    () => `${authPath(locale, 'login')}?returnUrl=${encodeURIComponent(returnPath)}`,
    [locale, returnPath],
  );
  const registerHref = useMemo(
    () =>
      `${authPath(locale, /^\/(etkinlikler|gruplar)\//.test(returnPath) ? 'registerMember' : 'register')}?returnUrl=${encodeURIComponent(returnPath)}`,
    [locale, returnPath],
  );

  return (
    <GuestLoginContext.Provider value={openDialog}>
      {children}
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title={copy.title}
        description={copy.body}
        closeLabel={copy.close}
      >
        <div className="ss-cluster" style={{ marginTop: '1rem' }}>
          <Link className="ss-button ss-button--primary" href={loginHref}>
            {copy.login}
          </Link>
          <Link className="ss-button ss-button--secondary" href={registerHref}>
            {locale === 'tr' && /^\/(etkinlikler|gruplar)\//.test(returnPath)
              ? 'Üye olarak devam et'
              : copy.register}
          </Link>
        </div>
      </Dialog>
    </GuestLoginContext.Provider>
  );
}

export function useGuestAction(): () => void {
  const openDialog = useContext(GuestLoginContext);
  return openDialog ?? (() => undefined);
}

/**
 * A button that looks like the real one and opens the login prompt instead of
 * running the action.
 */
export function GuestButton({
  className = 'ss-button ss-button--primary ss-button--sm',
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const openDialog = useGuestAction();
  return (
    <button type="button" className={className} onClick={openDialog}>
      {children}
    </button>
  );
}

/** Same, for anything styled as a link. */
export function GuestLink({
  className = 'ss-button ss-button--secondary ss-button--sm',
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const openDialog = useGuestAction();
  return (
    <button type="button" className={className} onClick={openDialog}>
      {children}
    </button>
  );
}

/** Tab strip that shows the real tabs and gates switching. */
export function GuestTabs({
  label,
  items,
}: {
  label: string;
  items: Array<{ id: string; label: string }>;
}) {
  const openDialog = useGuestAction();
  return (
    <nav className="ss-tabnav detail__tabs" aria-label={label}>
      {items.map((item, index) => (
        <button
          key={item.id}
          type="button"
          className={`ss-tabnav__item${index === 0 ? ' is-active' : ''}`}
          onClick={openDialog}
        >
          {item.label}
        </button>
      ))}
    </nav>
  );
}

const PROFILE_TAB_ICONS = {
  posts: IconCalendar,
  about: IconUser,
  friends: IconUsers,
  groups: IconGroups,
  interests: IconHash,
} as const;

/**
 * Profile tab strip: same icon bar and scroll arrows as the signed-in profile,
 * every tab opening the login prompt.
 */
export function GuestProfileTabs({
  label,
  locale,
  items,
}: {
  label: string;
  locale: Locale;
  items: Array<{ id: string; label: string }>;
}) {
  const openDialog = useGuestAction();
  const root = useRef<HTMLDivElement>(null);
  const [canBack, setCanBack] = useState(false);
  const [canForward, setCanForward] = useState(false);

  const update = () => {
    const nav = root.current?.querySelector('nav');
    if (!nav) return;
    setCanBack(nav.scrollLeft > 1);
    setCanForward(nav.scrollLeft + nav.clientWidth < nav.scrollWidth - 1);
  };

  const scroll = (direction: number) => {
    const nav = root.current?.querySelector('nav');
    if (!nav) return;
    nav.scrollBy({ left: direction * Math.max(220, nav.clientWidth * 0.75), behavior: 'smooth' });
  };

  const back =
    locale === 'tr'
      ? 'Önceki profil sekmeleri'
      : locale === 'de'
        ? 'Vorherige Profilbereiche'
        : 'Previous profile tabs';
  const next =
    locale === 'tr'
      ? 'Sonraki profil sekmeleri'
      : locale === 'de'
        ? 'Weitere Profilbereiche'
        : 'Next profile tabs';

  return (
    <div className="profile-tabbar" ref={root} onScrollCapture={update}>
      <button
        type="button"
        className="profile-tabbar__arrow"
        aria-label={back}
        disabled={!canBack}
        onClick={() => scroll(-1)}
      >
        <IconChevronRight size={22} />
      </button>
      <nav className="ss-tabnav" aria-label={label}>
        {items.map((item, index) => {
          const Icon = PROFILE_TAB_ICONS[item.id as keyof typeof PROFILE_TAB_ICONS] ?? IconUser;
          return (
            <button
              key={item.id}
              type="button"
              className={`ss-tabnav__item${index === 0 ? ' is-active' : ''}`}
              onClick={openDialog}
            >
              <span className="ss-tabnav__icon">
                <Icon size={24} />
              </span>
              {item.label}
            </button>
          );
        })}
      </nav>
      <button
        type="button"
        className="profile-tabbar__arrow profile-tabbar__arrow--next"
        aria-label={next}
        disabled={!canForward}
        onClick={() => scroll(1)}
      >
        <IconChevronRight size={22} />
      </button>
    </div>
  );
}
