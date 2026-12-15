'use client';

import { useCallback, useEffect, useState } from 'react';
import { androidPolicySchema, androidVersionCodeSchema } from '@sosyospark/contracts';
import { Panel, PanelBody } from '../../components/ui';
import type { Locale } from '../locale';

const copy = {
  tr: {
    title: 'Android güncellemeleri',
    label: 'Minimum sürüm kodu (versionCode)',
    current: 'Geçerli alt sınır',
    help: 'Play Console’daki sayısal sürüm kodunu gir. Örneğin 42 girersen 41 ve altındaki sürümler kilitlenir. Google Play kontrolü ayrıca devam eder.',
    warn: 'Yeni sürümün tüm kullanıcıların test ve yayın kanallarında indirilebilir olduğunu doğruladım.',
    rollback:
      'Sınırı düşürdüğünde sunucu kısıtlaması gevşer. Google Play’in zorunlu tuttuğu güncellemeler devam eder.',
    save: 'Kaydet',
    saved: 'Minimum sürüm kodu kaydedildi.',
    error: 'İşlem tamamlanamadı. Geçerli değeri yeniden yükle.',
    conflict: 'Ayar başka bir oturumda değişti. Önce güncel değeri yükle.',
    reload: 'Yenile',
    invalid: '1 ile 2100000000 arasında bir tam sayı gir.',
  },
  en: {
    title: 'Android updates',
    label: 'Minimum version code (versionCode)',
    current: 'Current minimum',
    help: 'Enter the numeric code from Play Console. A minimum of 42 blocks builds 41 and below. Google Play checks still apply.',
    warn: 'I confirmed this update is available on all test and release tracks in use.',
    rollback: 'Lowering the server minimum will not override updates required by Google Play.',
    save: 'Save',
    saved: 'Minimum version code saved.',
    error: 'Request failed. Reload the current value.',
    conflict: 'This setting changed in another session. Reload the current value.',
    reload: 'Reload',
    invalid: 'Enter an integer between 1 and 2100000000.',
  },
  de: {
    title: 'Android-Updates',
    label: 'Minimaler Versionscode (versionCode)',
    current: 'Aktuelles Minimum',
    help: 'Zahl aus der Play Console eingeben. Bei 42 sind Versionen bis 41 gesperrt. Die Google Play-Prüfung bleibt aktiv.',
    warn: 'Ich habe geprüft, dass das Update in allen verwendeten Test- und Release-Kanälen verfügbar ist.',
    rollback: 'Ein niedrigerer Mindestwert hebt von Google Play verlangte Updates nicht auf.',
    save: 'Speichern',
    saved: 'Minimaler Versionscode gespeichert.',
    error: 'Anfrage fehlgeschlagen. Bitte neu laden.',
    conflict: 'Die Einstellung wurde geändert. Bitte neu laden.',
    reload: 'Neu laden',
    invalid: 'Ganze Zahl zwischen 1 und 2100000000 eingeben.',
  },
};

const url = '/api/v1/admin/android-version';
type Policy = ReturnType<typeof androidPolicySchema.parse>;

export function AndroidVersionPanel({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const [policy, setPolicy] = useState<Policy | null>(null);
  const [raw, setRaw] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(true);
  const [status, setStatus] = useState<'error' | 'saved' | 'conflict' | null>(null);
  const request = useCallback(async (next?: Policy, signal?: AbortSignal) => {
    setBusy(true);
    setStatus(null);
    setConfirmed(false);
    try {
      const response = await fetch(url, {
        credentials: 'include',
        cache: 'no-store',
        ...(signal ? { signal } : {}),
        ...(next
          ? {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(next),
            }
          : {}),
      });
      if (signal?.aborted) return;
      if (response.status === 409) {
        setStatus('conflict');
        return;
      }
      if (!response.ok) throw new Error();
      const result = androidPolicySchema.parse(await response.json());
      if (signal?.aborted) return;
      setPolicy(result);
      setRaw(String(result.minimumVersionCode));
      if (next) setStatus('saved');
    } catch {
      if (!signal?.aborted) setStatus('error');
    } finally {
      if (!signal?.aborted) setBusy(false);
    }
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    void request(undefined, controller.signal);
    return () => controller.abort();
  }, [request]);
  const code = Number(raw);
  const valid = /^[1-9]\d{0,9}$/.test(raw) && androidVersionCodeSchema.safeParse(code).success;
  const increasing = policy && code > policy.minimumVersionCode;
  const disabled =
    busy ||
    !valid ||
    !policy ||
    code === policy.minimumVersionCode ||
    (increasing && !confirmed) ||
    status === 'error' ||
    status === 'conflict';
  return (
    <Panel>
      <PanelBody>
        <details>
          <summary style={{ cursor: 'pointer', paddingBlock: 14 }}>
            <strong>{t.title}</strong>
            {policy ? ' · ' + t.current + ' ' + policy.minimumVersionCode : ''}
          </summary>
          <p>{t.help}</p>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (policy && !disabled)
                void request({ minimumVersionCode: code, revision: policy.revision });
            }}
          >
            <label style={{ display: 'grid', gap: 6 }}>
              {t.label}
              <input
                className="ss-input"
                inputMode="numeric"
                maxLength={10}
                value={raw}
                disabled={!policy || busy}
                onChange={(event) => {
                  setRaw(event.target.value);
                  setConfirmed(false);
                  if (status === 'saved') setStatus(null);
                }}
              />
            </label>
            {policy && !valid ? <p role="alert">{t.invalid}</p> : null}
            {valid && increasing ? (
              <label style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 48 }}>
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={confirmed}
                  onChange={(event) => setConfirmed(event.target.checked)}
                />
                {t.warn}
              </label>
            ) : null}
            {policy && valid && code < policy.minimumVersionCode ? <p>{t.rollback}</p> : null}
            <div className="ss-cluster" style={{ marginTop: 12 }}>
              <button className="ss-button ss-button--primary" disabled={disabled} type="submit">
                {t.save}
              </button>
              <button
                className="ss-button ss-button--secondary"
                disabled={busy}
                type="button"
                onClick={() => void request()}
              >
                {t.reload}
              </button>
            </div>
            {status ? <p role={status === 'saved' ? 'status' : 'alert'}>{t[status]}</p> : null}
          </form>
        </details>
      </PanelBody>
    </Panel>
  );
}
