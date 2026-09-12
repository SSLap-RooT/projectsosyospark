'use client';

import { useEffect, useState } from 'react';
import type { PassportResponse, PassportVisibility } from '@sosyospark/contracts';
import { IconCalendar, IconGroups, IconSparkle, IconLock } from '../../components/icons';
import {
  InlineAlert,
  PageContainer,
  PageHeader,
  Panel,
  PanelBody,
  UserAvatar,
} from '../../components/ui';
import { fetchPassport, updatePassportVisibility } from './passport-api';
import styles from './passport.module.css';

export function PassportPage({ username }: { username?: string }) {
  const [data, setData] = useState<PassportResponse | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setData(null);
    setError('');
    void fetchPassport(username)
      .then((value) => {
        if (active) setData(value);
      })
      .catch(() => {
        if (active)
          setError('Pasaport görüntülenemiyor. Görünürlük veya erişim izni kısıtlı olabilir.');
      });
    return () => {
      active = false;
    };
  }, [username, attempt]);

  async function save(visibility: PassportVisibility) {
    setSaving(true);
    setSaved(false);
    setError('');
    try {
      const result = await updatePassportVisibility(visibility);
      setData((current) => (current ? { ...current, visibility: result.visibility } : current));
      setSaved(true);
    } catch {
      setError('Görünürlük kaydedilemedi. Lütfen yeniden deneyin.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <PageContainer>
      <PageHeader
        title="SosyoSpark Sosyal Pasaportu"
        lead="Resmi belge değildir. SosyoSpark içindeki sosyal yolculuğunun dijital koleksiyonudur."
      />
      {error ? <InlineAlert>{error}</InlineAlert> : null}
      {!data && !error ? <p role="status">Pasaportun yükleniyor…</p> : null}
      {!data && error ? (
        <button className="ss-button" onClick={() => setAttempt((value) => value + 1)}>
          Yeniden dene
        </button>
      ) : null}
      {data ? (
        <>
          <Panel>
            <PanelBody>
              <div className={styles.identity}>
                <UserAvatar
                  name={data.profile.displayName}
                  src={data.profile.avatarUrl}
                  size="xl"
                />
                <div>
                  <h2>{data.profile.displayName}</h2>
                  <p>@{data.profile.username}</p>
                  <p>
                    SosyoSpark’a katılım:{' '}
                    <time dateTime={data.profile.memberSince}>
                      {date(data.profile.memberSince)}
                    </time>
                  </p>
                </div>
              </div>
              <p>
                <strong>{data.stats.earnedStampCount}</strong> damga kazanıldı
              </p>
              {data.isOwner ? (
                <div className={styles.privacy}>
                  <label htmlFor="passport-visibility">Pasaport görünürlüğü</label>
                  <select
                    id="passport-visibility"
                    value={data.visibility}
                    disabled={saving}
                    onChange={(event) => void save(event.target.value as PassportVisibility)}
                  >
                    <option value="private">Yalnız ben</option>
                    <option value="friends">Arkadaşlarım</option>
                    <option value="public">Giriş yapmış herkes</option>
                  </select>
                  <p>
                    Paylaşırsan kazanılmış damgaların ve kazanım tarihleri görünür. Etkinlik ve grup
                    ayrıntıların paylaşılmaz. Yetkili süper yöneticiler inceleyebilir.
                  </p>
                  <span role="status">
                    {saving ? 'Kaydediliyor…' : saved ? 'Görünürlük kaydedildi.' : ''}
                  </span>
                </div>
              ) : null}
            </PanelBody>
          </Panel>
          <section aria-labelledby="passport-stamps">
            <h2 id="passport-stamps">Damgalar</h2>
            {data.stats.earnedStampCount === 0 ? <p>Henüz kazanılmış damga yok.</p> : null}
            <div className={styles.collection}>
              {data.stamps.map((stamp) => {
                const Icon = !stamp.earnedAt
                  ? IconLock
                  : stamp.iconKey === 'groups'
                    ? IconGroups
                    : stamp.iconKey === 'calendar'
                      ? IconCalendar
                      : IconSparkle;
                return (
                  <article
                    key={stamp.code}
                    className={`${styles.stamp} ${!stamp.earnedAt ? styles.locked : ''}`}
                  >
                    <span
                      className={`${styles.icon} ${stamp.category === 'community' ? styles.community : ''}`}
                    >
                      <Icon size={28} />
                    </span>
                    <h3>{stamp.title}</h3>
                    <p>{stamp.description}</p>
                    {stamp.earnedAt ? (
                      <time dateTime={stamp.earnedAt}>{date(stamp.earnedAt)}</time>
                    ) : (
                      <p>Henüz kazanılmadı</p>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        </>
      ) : null}
    </PageContainer>
  );
}

function date(value: string) {
  return new Intl.DateTimeFormat('tr-TR', {
    dateStyle: 'long',
    timeZone: 'Europe/Istanbul',
  }).format(new Date(value));
}
