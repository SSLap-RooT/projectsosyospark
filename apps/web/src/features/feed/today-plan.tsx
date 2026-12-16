'use client';
import { PlanPreferences } from '../discover/plan-preferences';
import { useEffect, useState } from 'react';
import {
  publicNewsListSchema,
  type PublicNewsCard,
  type CityDiscoverResponse,
} from '@sosyospark/contracts';
import { organizationPath, authPath, eventPath, ticketPath } from '../auth/routes';
import { fetchCityDiscover } from '../discover/discover-api';
import type { Locale } from '../locale';
export function TodayPlan({ locale }: { locale: Locale }) {
  const [news, headline] = useState<PublicNewsCard | null>(null);
  const [failed, fail] = useState(false);
  const [attempt, retry] = useState(0);
  const [expanded, toggle] = useState(false);
  const [data, set] = useState<CityDiscoverResponse | null>(null);
  useEffect(() => {
    let active = true;
    fail(false);
    void fetchCityDiscover('events', 1, { when: 'plan' })
      .then((d) => {
        if (active) set(d);
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  useEffect(() => {
    if (!expanded || !data?.provinceSlug) return;
    let live = true;
    void fetch('/api/v1/public/news?limit=5&province=' + encodeURIComponent(data.provinceSlug), {
      cache: 'no-store',
    })
      .then((r) => r.json())
      .then((body) => {
        if (live)
          headline(
            publicNewsListSchema
              .parse(body)
              .entries.find((x) => !x.districtName || x.districtName === data.districtName) ?? null,
          );
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [expanded, data]);
  if (!data)
    return failed ? (
      <button
        type="button"
        className="ss-button ss-button--secondary"
        onClick={() => retry(attempt + 1)}
      >
        {locale === 'en'
          ? 'Retry today’s plan'
          : locale === 'de'
            ? 'Tagesplan erneut laden'
            : 'Bugünkü planı yeniden yükle'}
      </button>
    ) : null;
  const plan = data.events[0],
    position = plan?.viewerParticipation?.waitlistPosition;
  const invitation = data.invitation;
  return (
    <section className="ss-card" style={{ padding: '1rem' }}>
      <strong>Bugünkü planım · {data.districtName}</strong>
      <p>
        {invitation
          ? 'Kayıt sırasında açtığın davet seni bekliyor.'
          : plan
            ? `${plan.title} · ${new Date(plan.startsAt).toLocaleString(locale, { timeZone: 'Europe/Istanbul', dateStyle: 'medium', timeStyle: 'short' })} · ${plan.venueName || plan.districtName || plan.provinceName}${position ? ' · Yedek sıran ' + position : ''}`
            : 'Bugün için uygun bir plan bulamadık.'}
      </p>
      <a
        className="ss-button ss-button--primary"
        href={
          invitation ??
          (data.planTicketId
            ? ticketPath(locale, data.planTicketId)
            : plan
              ? eventPath(locale, plan.slug)
              : authPath(locale, 'explore'))
        }
      >
        {invitation
          ? 'Davete geri dön'
          : data.planTicketId
            ? 'Biletimi aç'
            : plan
              ? plan.viewerParticipation
                ? 'Planımı aç'
                : 'Etkinliği incele'
              : 'Diğer günlere bak'}
      </a>
      <PlanPreferences />
      <details onToggle={(e) => toggle(e.currentTarget.open)} style={{ marginTop: 12 }}>
        <summary>İlçemde bugün</summary>
        {news ? (
          <details open>
            <summary>Haber · {news.sourceName}</summary>
            <a href={'/haberler/' + encodeURIComponent(news.slug)}>{news.title}</a>
            <p>
              {new Date(news.publishedAt).toLocaleString(locale)}
              {Date.parse(news.updatedAt) > Date.parse(news.publishedAt)
                ? ' · Güncellendi ' + new Date(news.updatedAt).toLocaleString(locale)
                : ''}
            </p>
          </details>
        ) : null}
        {data.announcement ? (
          <details open>
            <summary>Kurum duyurusu · {data.announcement.organization}</summary>
            <a href={organizationPath(locale, data.announcement.slug)}>
              {data.announcement.title}
            </a>{' '}
            · {new Date(data.announcement.publishedAt).toLocaleString(locale)}
          </details>
        ) : null}
        <p>
          <a href={authPath(locale, 'publicNews')}>Yerel haberler</a> ·{' '}
          <a href={authPath(locale, 'followingOrganizations')}>Takip ettiğim kuruluşlar</a>
        </p>
        <details open>
          <summary>Eczane bilgisi</summary>
          <p>
            <a href={authPath(locale, 'pharmacies')}>Nöbetçi eczaneler</a>
          </p>
          <small>
            Kaynak · Eczane Adresi. Gitmeden önce eczaneyi arayın. Kaynak ve güncelleme saatini
            listede kontrol edin.
          </small>
        </details>
      </details>
    </section>
  );
}
