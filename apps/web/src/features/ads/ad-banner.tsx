'use client';

import type { SponsoredFeedItem } from '@sosyospark/contracts';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { fetchClientSession } from '../auth/client-session';
import { isOperatorAccount } from '../auth/account-kind';
import { organizationPath } from '../auth/routes';
import type { Locale, Messages } from '../locale';
import { recordAdClick, recordAdImpression } from './ads-placement-api';
import { isSafeInternalPath } from './ads-placement';
import { advertisingContactPath, supportCopy } from '../support/support-copy';

export function AdBanner({
  item,
  messages,
  locale,
  surface = 'rail',
}: {
  item: SponsoredFeedItem;
  messages: Messages;
  locale: Locale;
  surface?: 'rail' | 'feed';
}) {
  const rootRef = useRef<HTMLElement>(null);
  const destination = sponsoredDestination(item, locale);

  useEffect(() => {
    const node = rootRef.current;
    if (item.managed || !node || typeof IntersectionObserver === 'undefined') return undefined;

    let cancelled = false;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry?.isIntersecting || entry.intersectionRatio < 0.5) return;
        void recordAdImpression(item.publicId).then((ok) => {
          if (ok && !cancelled) observer.disconnect();
        });
      },
      { threshold: 0.5 },
    );
    observer.observe(node);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [item.publicId, item.managed]);

  const label = messages.shell.sponsored;
  const srcSet =
    item.imageUrl && item.imageMobileUrl
      ? `${item.imageUrl} 640w, ${item.imageMobileUrl} 1080w`
      : undefined;
  const sizes = surface === 'rail' ? '(min-width: 1200px) 20rem, 100vw' : '100vw';
  const body = (
    <>
      {item.imageUrl ? (
        <div className="ad-banner__media">
          <img
            src={item.imageUrl}
            srcSet={srcSet}
            sizes={sizes}
            alt=""
            width={surface === 'rail' ? 640 : 1080}
            height={surface === 'rail' ? 360 : 608}
          />
          <span className="ad-banner__label">{label}</span>
        </div>
      ) : (
        <span className="ad-banner__label ad-banner__label--inline">{label}</span>
      )}
      <div className="ad-banner__body">
        <p className="ad-banner__org">{item.organizationName}</p>
        <p className="ad-banner__title">{item.title}</p>
        {item.managed ? <p>{item.body}</p> : null}
        {item.ctaLabel ? <p className="ad-banner__cta">{item.ctaLabel}</p> : null}
      </div>
    </>
  );

  return (
    <article ref={rootRef} className="ad-banner" aria-label={`${label}: ${item.organizationName}`}>
      {destination ? (
        destination.external ? (
          <a
            className="ad-banner__hit"
            href={destination.href}
            target="_blank"
            rel="sponsored noopener"
            onClick={() => {
              if (!item.managed) recordAdClick(item.publicId);
            }}
          >
            {body}
          </a>
        ) : (
          <Link
            className="ad-banner__hit"
            href={destination.href}
            onClick={() => {
              if (!item.managed) recordAdClick(item.publicId);
            }}
          >
            {body}
          </Link>
        )
      ) : (
        <div className="ad-banner__hit">{body}</div>
      )}
    </article>
  );
}

function sponsoredDestination(
  item: SponsoredFeedItem,
  locale: Locale,
): { href: string; external: boolean } | null {
  // Yönetimde girilen harici hedef bağlantı önceliklidir; yeni sekmede açılır.
  if (item.targetUrl && isSafeExternalUrl(item.targetUrl)) {
    return { href: item.targetUrl, external: true };
  }
  if (item.ctaPath && /^https?:\/\//i.test(item.ctaPath) && isSafeExternalUrl(item.ctaPath)) {
    return { href: item.ctaPath, external: true };
  }
  if (!item.organizationSlug || !isSafeInternalPath(item.ctaPath)) return null;
  return { href: organizationPath(locale, item.organizationSlug), external: false };
}

function isSafeExternalUrl(value: string): boolean {
  if (value.length === 0 || value.length > 1000 || /\s/.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

export function AdSlotPreview({
  slot,
  messages,
  locale = 'tr',
}: {
  slot: 1 | 2;
  messages: Messages;
  locale?: Locale;
}) {
  const title = slot === 1 ? messages.shell.adSlot1 : messages.shell.adSlot2;
  const [canAdvertise, setCanAdvertise] = useState(false);
  useEffect(() => {
    let active = true;
    void fetchClientSession()
      .then((session) => {
        if (active) setCanAdvertise(session.authenticated && isOperatorAccount(session.user));
      })
      .catch(() => {
        if (active) setCanAdvertise(false);
      });
    return () => {
      active = false;
    };
  }, []);
  return (
    <aside className="ad-slot-preview" aria-label={title}>
      <p className="ad-slot-preview__title">{title}</p>
      {canAdvertise ? (
        <Link className="ss-button ss-button--primary" href={advertisingContactPath(locale)}>
          {supportCopy[locale].advertise}
        </Link>
      ) : null}
    </aside>
  );
}
