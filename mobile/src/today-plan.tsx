import React, { useEffect, useState } from 'react';
import {
  publicNewsListSchema,
  type PublicNewsCard,
  cityDiscoverResponseSchema,
  type CityDiscoverResponse,
} from '@sosyospark/contracts';
import { useLocale } from './locale';
import { useApp } from './app-context';
import { planSettingsSchema, type PlanPreference, type PlanUpdate } from '@sosyospark/contracts';
import { SelectField } from './forms';
import { Button, Card, Txt, Field, useAction } from './ui';
import { api } from './runtime';
export function TodayPlan() {
  const { navigate } = useApp();
  const { locale } = useLocale();
  const [newsOpen, showNews] = useState(true);
  const [announcementOpen, showAnnouncement] = useState(true);
  const [pharmacyOpen, showPharmacy] = useState(true);
  const [attempt, retry] = useState(0);
  const [failed, fail] = useState(false);
  const [data, set] = useState<CityDiscoverResponse | null>(null);
  const [news, headline] = useState<PublicNewsCard | null>(null);
  const [show, expand] = useState(false);
  useEffect(() => {
    let active = true;
    fail(false);
    void api(
      '/api/v1/discover/city?category=events&limit=1&when=plan',
      {},
      cityDiscoverResponseSchema.parse,
    )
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
    if (!show || !data?.provinceSlug) return;
    let live = true;
    void api(
      '/api/v1/public/news?limit=5&province=' + encodeURIComponent(data.provinceSlug),
      {},
      publicNewsListSchema.parse,
    )
      .then((list) => {
        if (live)
          headline(
            list.entries.find((x) => !x.districtName || x.districtName === data.districtName) ??
              null,
          );
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [data, show]);
  if (!data)
    return failed ? (
      <Button
        secondary
        title={
          locale === 'en'
            ? 'Retry today’s plan'
            : locale === 'de'
              ? 'Tagesplan erneut laden'
              : 'Bugünkü planı yeniden yükle'
        }
        onPress={() => retry(attempt + 1)}
      />
    ) : null;
  const plan = data.events[0],
    position = plan?.viewerParticipation?.waitlistPosition;
  const invitation = data.invitation;
  return (
    <Card>
      <Txt large>Bugünkü planım · {data.districtName}</Txt>
      <Txt>
        {invitation
          ? 'Kayıt sırasında açtığın davet seni bekliyor.'
          : plan
            ? `${plan.title} · ${new Date(plan.startsAt).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' })} · ${plan.venueName || plan.districtName || plan.provinceName}${position ? ' · Yedek sıran ' + position : ''}`
            : 'Bugün için uygun bir plan bulamadık.'}
      </Txt>
      <Button
        title={
          invitation
            ? 'Davete geri dön'
            : data.planTicketId
              ? 'Biletimi aç'
              : plan
                ? plan.viewerParticipation
                  ? 'Planımı aç'
                  : 'Etkinliği incele'
                : 'Diğer günlere bak'
        }
        onPress={() =>
          navigate(
            invitation
              ? {
                  name: invitation.startsWith('/gruplar/') ? 'group' : 'event',
                  slug: invitation.split('/')[2]!,
                }
              : data.planTicketId
                ? { name: 'ticket', id: data.planTicketId }
                : plan
                  ? { name: 'event', slug: plan.slug }
                  : { name: 'explore' },
          )
        }
      />
      <PlanPreferences />
      <Button
        secondary
        title={show ? 'Kısayolları gizle' : 'İlçemde bugün'}
        onPress={() => expand(!show)}
      />
      {show ? (
        <>
          <Button
            secondary
            title={(newsOpen ? '− ' : '+ ') + 'Yerel haberler'}
            onPress={() => showNews(!newsOpen)}
          />
          {newsOpen && news ? (
            <>
              <Txt muted>
                Haber · {news.sourceName} · {new Date(news.publishedAt).toLocaleString('tr-TR')}
                {Date.parse(news.updatedAt) > Date.parse(news.publishedAt)
                  ? ' · Güncellendi ' + new Date(news.updatedAt).toLocaleString('tr-TR')
                  : ''}
              </Txt>
              <Button
                secondary
                title={news.title}
                onPress={() => navigate({ name: 'newsArticle', slug: news.slug })}
              />
            </>
          ) : null}
          {newsOpen ? (
            <Button secondary title="Tüm haberler" onPress={() => navigate({ name: 'news' })} />
          ) : null}
          <Button
            secondary
            title={(announcementOpen ? '− ' : '+ ') + 'Kurum duyuruları'}
            onPress={() => showAnnouncement(!announcementOpen)}
          />
          {announcementOpen && data.announcement ? (
            <>
              <Txt muted>
                Kurum duyurusu · {data.announcement.organization} ·{' '}
                {new Date(data.announcement.publishedAt).toLocaleString('tr-TR')}
              </Txt>
              <Button
                secondary
                title={data.announcement.title}
                onPress={() => navigate({ name: 'organization', slug: data.announcement!.slug })}
              />
            </>
          ) : null}
          {announcementOpen ? (
            <Button
              secondary
              title="Kuruluşlar"
              onPress={() => navigate({ name: 'organizations' })}
            />
          ) : null}
          <Button
            secondary
            title={(pharmacyOpen ? '− ' : '+ ') + 'Eczane bilgisi'}
            onPress={() => showPharmacy(!pharmacyOpen)}
          />
          {pharmacyOpen ? (
            <>
              <Button
                secondary
                title="Nöbetçi eczaneler"
                onPress={() => navigate({ name: 'pharmacies' })}
              />
              <Txt muted>
                Kaynak · Eczane Adresi. Gitmeden önce eczaneyi arayın. Kaynak ve güncelleme saatini
                listede kontrol edin.
              </Txt>
            </>
          ) : null}
        </>
      ) : null}
    </Card>
  );
}
export function PlanPreferences({ series }: { series?: string }) {
  const [prefs, set] = useState<(PlanPreference & { series: string | null }) | null>(null);
  const { busy, run } = useAction();
  const [notice, notify] = useState('');
  function request(update?: PlanUpdate) {
    void run(async () => {
      const data = await api(
        '/api/v1/discover/preferences',
        update ? { method: 'POST', body: update } : {},
        planSettingsSchema.parse,
      );
      set(data);
      notify(update ? 'Tercihin kaydedildi. Etkinlik bildirimlerin açık olmalı.' : '');
    });
  }
  if (!prefs)
    return (
      <Button
        secondary
        disabled={busy}
        title={series ? 'Bir sonrakini haber ver' : 'İlçemde açılınca haber ver'}
        onPress={() => request()}
      />
    );
  return (
    <>
      {prefs.series ? (
        <Button
          title={'Takibi bırak · ' + prefs.series}
          disabled={busy}
          onPress={() => request({ series: null })}
        />
      ) : null}
      {series ? (
        <>
          <Txt muted>Aynı düzenleyici, başlık ve kategoride bir seriyi takip edebilirsin.</Txt>
          <Button title="Bu seriyi takip et" disabled={busy} onPress={() => request({ series })} />
        </>
      ) : (
        <>
          <Field
            label="Konu"
            maxLength={60}
            value={prefs.topic}
            onChangeText={(topic) => set({ ...prefs, topic })}
          />
          <SelectField
            label="Gün"
            value={String(prefs.weekday)}
            options={[
              'Tüm günler',
              'Pazartesi',
              'Salı',
              'Çarşamba',
              'Perşembe',
              'Cuma',
              'Cumartesi',
              'Pazar',
            ].map((name, i) => ({ id: String(i), name }))}
            onChange={(value) => set({ ...prefs, weekday: Number(value) })}
          />
          <SelectField
            label="Türkiye saati"
            value={prefs.period}
            options={[
              { id: 'all', name: 'Tüm saatler' },
              { id: 'morning', name: '12.00 öncesi' },
              { id: 'afternoon', name: '12.00–18.00' },
              { id: 'evening', name: '18.00 sonrası' },
            ]}
            onChange={(value) => set({ ...prefs, period: value as PlanPreference['period'] })}
          />
          <Button
            secondary
            title={'Yeni ilçe etkinlikleri · ' + (prefs.notify ? 'Açık' : 'Kapalı')}
            onPress={() => set({ ...prefs, notify: !prefs.notify })}
          />
          <Button
            disabled={busy}
            title="Tercihleri kaydet"
            onPress={() =>
              request({
                topic: prefs.topic,
                period: prefs.period,
                weekday: prefs.weekday,
                notify: prefs.notify,
              })
            }
          />
        </>
      )}
      {notice ? <Txt>{notice}</Txt> : null}
      <Button secondary title="Kapat" onPress={() => set(null)} />
    </>
  );
}
