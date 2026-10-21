'use client';

import Link from 'next/link';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { usePathname } from 'next/navigation';
import { IconArrowLeft, IconComment } from '../../components/icons';
import { authPath, conversationPath } from '../auth/routes';
import type { Locale } from '../locale';
import { ConversationList } from './conversation-list';
import { DmThread } from './dm-thread';
import { messengerCopy } from './messenger-copy';

type Messenger = { open: (id: string) => boolean; showList: () => boolean };
const MessengerContext = createContext<Messenger | null>(null);
export const useMessenger = () => useContext(MessengerContext);
const isDesktop = () =>
  window.matchMedia?.('(min-width: 768px)').matches ?? window.innerWidth >= 768;

export function MessengerProvider({
  locale,
  unreadCount,
  children,
}: {
  locale: Locale;
  unreadCount: number;
  children: ReactNode;
}) {
  const t = messengerCopy[locale];
  const pathname = usePathname();
  const [listOpen, setListOpen] = useState(false);
  const [chats, setChats] = useState<string[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [minimized, setMinimized] = useState<string[]>([]);
  const [capacity, setCapacity] = useState(2);
  const [mobile, setMobile] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const launcher = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLElement>(null);
  const open = useCallback(
    (id: string) => {
      if (pathname === conversationPath(locale, id)) {
        setMobileOpen(false);
        setListOpen(false);
        return false;
      }
      if (!isDesktop()) {
        setMobile(true);
        setMobileOpen(true);
        setListOpen(false);
      }
      setChats((current) => [...current.filter((value) => value !== id), id]);
      setMinimized((current) => current.filter((value) => value !== id));
      return true;
    },
    [locale, pathname],
  );
  const showList = useCallback(() => {
    if (!isDesktop()) {
      setMobile(true);
      setMobileOpen(true);
    }
    setListOpen(true);
    return true;
  }, []);

  useEffect(() => {
    const resize = () => {
      setMobile(!isDesktop());
      setCapacity(window.innerWidth >= 1120 ? 2 : 1);
    };
    resize();
    window.addEventListener('resize', resize);
    const select = (event: MouseEvent) => {
      if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element).closest?.('a');
      if (!anchor || anchor.target || anchor.hasAttribute('download')) return;
      const url = new URL(anchor.href, location.href);
      if (url.origin !== location.origin) return;
      const id = url.pathname.split('/').at(-1);
      if (!id || !/^[a-f\d-]{36}$/i.test(id) || url.pathname !== conversationPath(locale, id))
        return;
      if (open(id)) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    document.addEventListener('click', select, true);
    return () => {
      window.removeEventListener('resize', resize);
      document.removeEventListener('click', select, true);
    };
  }, [locale, open]);

  useEffect(() => {
    setMobileOpen(false);
    setListOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobile || !mobileOpen) return;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.current?.focus();
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setMobileOpen(false);
        return;
      }
      if (event.key !== 'Tab') return;
      const controls = Array.from(
        dialog.current?.querySelectorAll<HTMLElement>(
          'a[href], button, input, textarea, [tabindex="0"]',
        ) ?? [],
      ).filter((element) => element.getClientRects().length > 0 && !element.matches(':disabled'));
      const first = controls[0];
      const last = controls.at(-1);
      if (!first || !last) {
        event.preventDefault();
        return;
      }
      if (
        event.shiftKey &&
        (document.activeElement === first || document.activeElement === dialog.current)
      ) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        (document.activeElement === last || document.activeElement === dialog.current)
      ) {
        event.preventDefault();
        first.focus();
      }
    };
    const viewport = window.visualViewport;
    const resize = () => {
      dialog.current?.style.setProperty(
        '--messenger-height',
        `${viewport?.height ?? window.innerHeight}px`,
      );
      dialog.current?.style.setProperty('--messenger-top', `${viewport?.offsetTop ?? 0}px`);
    };
    resize();
    viewport?.addEventListener('resize', resize);
    viewport?.addEventListener('scroll', resize);
    document.addEventListener('keydown', keyboard);
    return () => {
      document.body.style.overflow = previousOverflow;
      viewport?.removeEventListener('resize', resize);
      viewport?.removeEventListener('scroll', resize);
      document.removeEventListener('keydown', keyboard);
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, [mobile, mobileOpen]);

  // A full-page conversation must not also be mounted inside the dock.
  const routeId = chats.find((id) => pathname === conversationPath(locale, id));
  const available = chats.filter((id) => id !== routeId);
  const visible = available.slice(-(mobile ? 1 : capacity));
  function close(id: string) {
    setChats((current) => current.filter((value) => value !== id));
    setMinimized((current) => current.filter((value) => value !== id));
    if (mobile) setListOpen(true);
    launcher.current?.focus();
  }

  return (
    <MessengerContext.Provider value={{ open, showList }}>
      <div inert={mobile && mobileOpen} aria-hidden={mobile && mobileOpen ? true : undefined}>
        {children}
      </div>
      <aside
        ref={dialog}
        className={`messenger-dock${mobileOpen ? ' is-mobile-open' : ''}`}
        aria-label={t.title}
        role={mobile && mobileOpen ? 'dialog' : undefined}
        aria-modal={mobile && mobileOpen ? true : undefined}
        tabIndex={-1}
        hidden={mobile && !mobileOpen}
      >
        <header className="messenger-mobile-head" hidden={!mobile || !mobileOpen}>
          <button
            type="button"
            aria-label={t.back}
            onClick={() => (listOpen ? setMobileOpen(false) : setListOpen(true))}
          >
            <IconArrowLeft size={22} />
          </button>
          <h2>{listOpen ? t.title : (names[visible[0] ?? ''] ?? t.title)}</h2>
          <button type="button" aria-label={t.close} onClick={() => setMobileOpen(false)}>
            ×
          </button>
        </header>
        <div className="messenger-dock__chats">
          {chats.map((id) => {
            const shown = visible.includes(id) && (!mobile || (mobileOpen && !listOpen));
            const collapsed = !mobile && minimized.includes(id);
            return (
              <section
                key={id}
                className={`messenger-panel messenger-chat${collapsed ? ' is-minimized' : ''}`}
                hidden={!shown}
                aria-label={names[id] ?? t.title}
              >
                <header className="messenger-panel__head">
                  <button
                    type="button"
                    className="messenger-panel__name"
                    onClick={() =>
                      setMinimized((current) => current.filter((value) => value !== id))
                    }
                  >
                    {names[id] ?? t.title}
                  </button>
                  <button
                    type="button"
                    aria-label={`${collapsed ? t.expand : t.minimize}: ${names[id] ?? t.title}`}
                    onClick={() =>
                      setMinimized((current) =>
                        collapsed ? current.filter((value) => value !== id) : [...current, id],
                      )
                    }
                  >
                    {collapsed ? '□' : '−'}
                  </button>
                  <button
                    type="button"
                    aria-label={`${t.close}: ${names[id] ?? t.title}`}
                    onClick={() => close(id)}
                  >
                    ×
                  </button>
                </header>
                <div className="messenger-chat__body" hidden={collapsed}>
                  <DmThread
                    locale={locale}
                    publicId={id}
                    dock
                    active={shown && !collapsed}
                    onPeerName={(name) =>
                      setNames((current) =>
                        current[id] === name ? current : { ...current, [id]: name },
                      )
                    }
                  />
                </div>
              </section>
            );
          })}
        </div>
        <div className="messenger-dock__list">
          {!mobile && available.length > capacity ? (
            <details className="messenger-overflow">
              <summary>
                {t.chats} ({available.length - capacity})
              </summary>
              <div>
                {available
                  .filter((id) => !visible.includes(id))
                  .map((id) => (
                    <button type="button" key={id} onClick={() => open(id)}>
                      {names[id] ?? t.title}
                    </button>
                  ))}
              </div>
            </details>
          ) : null}
          {listOpen && (!mobile || mobileOpen) ? (
            <section className="messenger-panel messenger-conversations" aria-label={t.title}>
              <header className="messenger-panel__head">
                <h2>{t.title}</h2>
                <button
                  type="button"
                  aria-label={t.close}
                  onClick={() => {
                    setListOpen(false);
                    launcher.current?.focus();
                  }}
                >
                  ×
                </button>
              </header>
              <ConversationList
                locale={locale}
                onSelect={(item) => {
                  setNames((current) => ({ ...current, [item.publicId]: item.peer.displayName }));
                  open(item.publicId);
                }}
              />
              <Link className="messenger-panel__footer" href={authPath(locale, 'messages')}>
                {t.all}
              </Link>
            </section>
          ) : null}
          <button
            ref={launcher}
            type="button"
            className="messenger-launcher"
            aria-expanded={listOpen}
            onClick={() => setListOpen((value) => !value)}
          >
            <IconComment size={20} />
            {t.title}
            {unreadCount > 0 ? (
              <span className="messenger-count">{unreadCount > 99 ? '99+' : unreadCount}</span>
            ) : null}
          </button>
        </div>
      </aside>
    </MessengerContext.Provider>
  );
}
