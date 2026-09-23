'use client';

import { useEffect, useState } from 'react';
import type { PassportResponse, PassportVisibility } from '@sosyospark/contracts';
import { InlineAlert, PageContainer, PageHeader } from '../../components/ui';
import { PassportBook } from './passport-book';
import { PassportShare } from './passport-share';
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
          <PassportBook profile={data.profile} badges={data.badges} attendance={data.attendance} />
          {data.isOwner ? (
            <PassportShare initial={data.share ?? { enabled: false, shareId: null }} />
          ) : null}
          {data.isOwner ? (
            <div className={styles.privacy}>
              <label htmlFor="passport-visibility">Pasaport görünürlüğü</label>
              <select
                id="passport-visibility"
                className="ss-select-trigger"
                aria-describedby="passport-visibility-hint"
                value={data.visibility}
                disabled={saving}
                onChange={(event) => void save(event.target.value as PassportVisibility)}
              >
                <option value="private">Yalnız ben</option>
                <option value="friends">Arkadaşlarım</option>
                <option value="public">Giriş yapmış herkes</option>
              </select>
              <p id="passport-visibility-hint">
                Bu ayar anonim paylaşımı açmaz. Rozetlerin ve kazanılmış damgaların görünür.
                Etkinlik ve grup ayrıntıların paylaşılmaz. Yetkili süper yöneticiler inceleyebilir.
              </p>
              <span role="status">
                {saving ? 'Kaydediliyor…' : saved ? 'Görünürlük kaydedildi.' : ''}
              </span>
            </div>
          ) : null}
        </>
      ) : null}
    </PageContainer>
  );
}
