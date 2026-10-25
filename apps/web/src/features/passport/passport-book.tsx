'use client';

import { useEffect, useRef, useState } from 'react';
import type {
  PassportAttendance,
  PassportBadge,
  PublicPassportResponse,
} from '@sosyospark/contracts';
import { UserAvatar } from '../../components/ui';
import styles from './passport-book.module.css';

export const ATTENDANCE_PER_PAGE = 3;
export function attendancePages(attendance: PassportAttendance[]) {
  return Array.from(
    { length: Math.max(1, Math.ceil(attendance.length / ATTENDANCE_PER_PAGE)) },
    (_, index) => attendance.slice(index * ATTENDANCE_PER_PAGE, (index + 1) * ATTENDANCE_PER_PAGE),
  );
}
export function latestBadges(badges: PassportBadge[]) {
  return [...badges].sort((a, b) => b.earnedAt.localeCompare(a.earnedAt)).slice(0, 12);
}
type Identity = PublicPassportResponse['profile'] & {
  username?: string | undefined;
  birthDate?: string | null | undefined;
  province?: string | null | undefined;
  district?: string | null | undefined;
};
type PageTurn = { from: number; to: number; direction: number };
export function passportDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Belirtilmedi'
    : new Intl.DateTimeFormat('tr-TR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        timeZone: 'Europe/Istanbul',
      }).format(date);
}

function Spark() {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <path
        fill="currentColor"
        d="M47 12c-5 22-22 17-26 36-5 23 29 20 34 35 10-25-29-24-24-43 4 13 38 12 40 32C91 37 40 42 47 12Z M73 0c0 13-5 18-17 20 12 1 17 6 17 18 2-12 7-17 18-18C80 18 75 13 73 0Z"
      />
    </svg>
  );
}

export function PassportBook({
  profile,
  badges,
  attendance,
}: {
  profile: Identity;
  badges: PassportBadge[];
  attendance: PassportAttendance[];
}) {
  const root = useRef<HTMLDivElement>(null);
  const cover = useRef<HTMLButtonElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const turningSheet = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const focusAfterTransition = useRef(false);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const [single, setSingle] = useState(true);
  const [opened, setOpened] = useState(false);
  const [phase, setPhase] = useState('closed');
  const [position, setPosition] = useState(0);
  const [turning, setTurning] = useState<PageTurn | null>(null);
  const pendingTurn = useRef<PageTurn | null>(null);
  const eventPages = attendancePages(attendance);
  const total = 2 + eventPages.length;
  const step = single ? 1 : 2;
  const busy = phase === 'opening' || phase === 'closing' || turning !== null;

  useEffect(() => {
    if (!focusAfterTransition.current || (phase !== 'open' && phase !== 'closed')) return;
    focusAfterTransition.current = false;
    // Focus only after React has removed disabled/aria-hidden from the destination.
    (phase === 'open' ? next.current : cover.current)?.focus({ preventScroll: true });
  }, [phase]);

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const resize = (width: number) => {
      if (pendingTurn.current) return;
      const narrow = width < 660;
      setSingle(narrow);
      if (!narrow) setPosition((current) => Math.floor(current / 2) * 2);
    };
    resize(element.getBoundingClientRect().width);
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) resize(entry.contentRect.width);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  function complete(action: () => void) {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    timer.current = setTimeout(action, reduced ? 0 : 850);
  }
  function open() {
    if (busy || opened) return;
    setPosition(0);
    setOpened(true);
    setPhase('opening');
    complete(() => {
      focusAfterTransition.current = true;
      setPhase('open');
    });
  }
  function close() {
    if (busy) return;
    setTurning(null);
    setPosition(0);
    setPhase('closing');
    complete(() => {
      focusAfterTransition.current = true;
      setOpened(false);
      setPhase('closed');
    });
  }
  function turn(direction: number) {
    const to = position + direction * step;
    if (!opened || busy || to < 0 || to >= total) return;
    const transition = { from: position, to, direction };
    pendingTurn.current = transition;
    setTurning(transition);
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    timer.current = setTimeout(() => settleTurn(transition), reduced ? 0 : 1100);
  }
  function settleTurn(transition: PageTurn) {
    if (pendingTurn.current !== transition) return;
    const animations = turningSheet.current?.getAnimations?.() ?? [];
    if (
      animations.some(
        (animation) => animation.playState === 'running' || animation.playState === 'paused',
      )
    ) {
      timer.current = setTimeout(() => settleTurn(transition), 150);
      return;
    }
    finishTurn(transition);
  }
  function finishTurn(transition: PageTurn) {
    if (pendingTurn.current !== transition) return;
    if (timer.current) clearTimeout(timer.current);
    pendingTurn.current = null;
    const narrow = (root.current?.getBoundingClientRect().width ?? 0) < 660;
    setSingle(narrow);
    setPosition(narrow ? transition.to : Math.floor(transition.to / 2) * 2);
    setTurning(null);
  }
  function page(index: number) {
    if (index >= total)
      return (
        <article className={styles.page} aria-label="Pasaport sonu">
          <h2>Yeni hikâyelere yer var.</h2>
        </article>
      );
    return (
      <article
        className={styles.page}
        aria-label={`${index === 0 ? 'Kişisel bilgiler' : index === 1 ? 'Rozetlerim' : 'Etkinlik izlerim'}, sayfa ${index + 1}`}
      >
        {index === 0 ? (
          <>
            <header className={styles.heading}>
              <Spark />
              <h2>
                SOSYOSPARK<span>PASAPORTUM</span>
              </h2>
            </header>
            <p className={styles.motto}>
              İYİ İNSANLAR.
              <br />
              DAHA PARLAK YARINLAR.
            </p>
            <div className={styles.identity}>
              <div className={styles.portrait}>
                <UserAvatar
                  name={profile.displayName || 'SosyoSpark üyesi'}
                  src={profile.avatarUrl}
                  size="xl"
                  className={styles.portraitImage ?? ''}
                />
              </div>
              <dl>
                <dt>Ad Soyad</dt>
                <dd>{profile.displayName || 'Belirtilmedi'}</dd>
                {profile.username ? (
                  <>
                    <dt>Kullanıcı Adı</dt>
                    <dd>@{profile.username}</dd>
                  </>
                ) : null}
                {'birthDate' in profile ? (
                  <>
                    <dt>Doğum Tarihi</dt>
                    <dd>{profile.birthDate ? passportDate(profile.birthDate) : 'Belirtilmedi'}</dd>
                  </>
                ) : null}
                {'province' in profile ? (
                  <>
                    <dt>İl / İlçe</dt>
                    <dd>
                      {[profile.province, profile.district].filter(Boolean).join(' / ') ||
                        'Belirtilmedi'}
                    </dd>
                  </>
                ) : null}
                <dt>Üyelik Tarihi</dt>
                <dd>
                  <time dateTime={profile.memberSince}>{passportDate(profile.memberSince)}</time>
                </dd>
              </dl>
            </div>
            <p className={styles.handwritten}>
              Her yolculuk
              <br />
              bir insanla başlar.
            </p>
          </>
        ) : index === 1 ? (
          <>
            <h2 className={styles.sectionTitle}>✦ ROZETLERİM</h2>
            <p className={styles.caption}>
              Son kazanılan {Math.min(12, badges.length)} gerçek rozet
            </p>
            {badges.length ? (
              <div className={styles.badges}>
                {latestBadges(badges).map((badge) => (
                  <article className={styles.badge} key={badge.slug}>
                    {badge.iconUrl ? (
                      <UserAvatar src={badge.iconUrl} name={badge.title} size="sm" />
                    ) : (
                      <span className={styles.badgeSymbol} aria-hidden="true">
                        ✦
                      </span>
                    )}
                    <h3>{badge.title}</h3>
                    <time dateTime={badge.earnedAt}>{passportDate(badge.earnedAt)}</time>
                  </article>
                ))}
              </div>
            ) : (
              <p>Henüz kazanılmış rozet yok.</p>
            )}
          </>
        ) : (
          <>
            <h2 className={styles.sectionTitle}>✦ ETKİNLİK İZLERİM</h2>
            <p className={styles.caption}>Her damga, doğrulanmış bir katılım.</p>
            {eventPages[index - 2]?.length ? (
              <div className={styles.stamps}>
                {eventPages[index - 2]!.map((entry, i) => (
                  <article className={styles.stamp} key={`${index}-${i}`}>
                    <span className={styles.stampTop}>SOSYOSPARK · KATILIM MÜHRÜ</span>
                    <h3>{entry.title}</h3>
                    <time dateTime={entry.startsAt}>{passportDate(entry.startsAt)}</time>
                    {entry.venueName ? <p>{entry.venueName}</p> : null}
                    {entry.province ? (
                      <strong>
                        {[entry.province, entry.district].filter(Boolean).join(' / ')}
                      </strong>
                    ) : null}
                    <span className={styles.verified}>
                      Doğrulandı · {passportDate(entry.verifiedAt)}
                    </span>
                  </article>
                ))}
              </div>
            ) : (
              <p>Henüz doğrulanmış etkinlik katılımı yok.</p>
            )}
          </>
        )}
        <footer className={styles.pageFooter}>
          <span>KEŞFET · BAĞLAN · PAYLAŞ</span>
          <span>{String(index + 1).padStart(2, '0')}</span>
        </footer>
      </article>
    );
  }

  return (
    <div
      ref={root}
      className={styles.root}
      data-single={single}
      onKeyDown={(event) => {
        if (!opened || event.altKey || event.ctrlKey || event.metaKey) return;
        if (['ArrowLeft', 'ArrowRight', 'Escape'].includes(event.key)) {
          event.preventDefault();
          if (event.key === 'Escape') close();
          else turn(event.key === 'ArrowRight' ? 1 : -1);
        }
      }}
    >
      <div className={styles.stage}>
        <div
          className={styles.book}
          data-state={phase}
          aria-busy={busy}
          onPointerDown={(event) => {
            if (event.pointerType !== 'mouse')
              touch.current = { x: event.clientX, y: event.clientY };
          }}
          onPointerCancel={() => {
            touch.current = null;
          }}
          onPointerUp={(event) => {
            if (!touch.current) return;
            const dx = event.clientX - touch.current.x;
            const dy = event.clientY - touch.current.y;
            touch.current = null;
            if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4) {
              if (!opened && dx < 0) open();
              else turn(dx < 0 ? 1 : -1);
            }
          }}
        >
          <div className={styles.binding} aria-hidden="true" />
          <div
            className={styles.spread}
            inert={!opened || busy}
            aria-hidden={!opened || Boolean(turning)}
            data-passport-layer="spread"
          >
            {turning && single ? (
              <div className={styles.page} aria-hidden="true" />
            ) : (
              page(turning ? (turning.direction > 0 ? turning.from : turning.to) : position)
            )}
            {!single
              ? page(
                  turning
                    ? turning.direction > 0
                      ? turning.to + 1
                      : turning.from + 1
                    : position + 1,
                )
              : null}
          </div>
          {turning ? (
            <div
              className={`${styles.leaf} ${turning.direction < 0 ? styles.backward : ''}`}
              ref={turningSheet}
              data-passport-layer="turning-sheet"
              onAnimationEnd={(event) => {
                if (event.target === event.currentTarget) finishTurn(turning);
              }}
              aria-hidden="true"
              inert
            >
              <div className={styles.leafFront} data-passport-face="front">
                {page(!single && turning.direction > 0 ? turning.from + 1 : turning.from)}
              </div>
              <div className={styles.leafBack} data-passport-face="back">
                {page(!single && turning.direction < 0 ? turning.to + 1 : turning.to)}
              </div>
            </div>
          ) : null}
          <button
            ref={cover}
            className={styles.cover}
            onClick={open}
            aria-label="SosyoSpark pasaportunu aç"
            aria-expanded={opened}
            aria-hidden={opened && phase === 'open'}
            tabIndex={opened ? -1 : 0}
            disabled={busy}
          >
            <span className={styles.coverFront}>
              <span className={styles.coverTop}>KENDİ HİKÂYENİ BİRİKTİR</span>
              <Spark />
              <strong>SOSYOSPARK</strong>
              <span className={styles.coverTitle}>PASAPORTUM</span>
              <span className={styles.coverMotto}>
                DAHA FAZLA
                <br />
                İNSAN DAHA GÜZEL
                <br />
                BİR DÜNYA
              </span>
              <span className={styles.coverBottom}>KEŞFET · BAĞLAN · PAYLAŞ</span>
            </span>
            <span className={styles.coverBack} aria-hidden="true">
              <Spark />
            </span>
          </button>
        </div>
      </div>
      {opened ? (
        <nav className={styles.controls} aria-label="Pasaport kontrolleri">
          <button type="button" disabled={busy || position === 0} onClick={() => turn(-1)}>
            ← Önceki
          </button>
          <span role="status" aria-live="polite">
            Sayfa {position + 1}
            {!single && position + 1 < total ? `–${position + 2}` : ''} / {total}
          </span>
          <button
            ref={next}
            type="button"
            disabled={busy || position + step >= total}
            onClick={() => turn(1)}
          >
            Sonraki →
          </button>
          <button type="button" disabled={busy} onClick={close}>
            Pasaportu kapat
          </button>
        </nav>
      ) : (
        <p className={styles.hint}>Hikâyeni açmak için kapağa dokun.</p>
      )}
    </div>
  );
}
