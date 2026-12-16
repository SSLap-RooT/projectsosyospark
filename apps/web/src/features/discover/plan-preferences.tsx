'use client';
import { useState } from 'react';
import { planSettingsSchema, type PlanPreference, type PlanUpdate } from '@sosyospark/contracts';
const path = '/api/v1/discover/preferences';
export function PlanPreferences({ series }: { series?: string }) {
  const [prefs, set] = useState<(PlanPreference & { series: string | null }) | null>(null);
  const [busy, pending] = useState(false),
    [notice, notify] = useState('');
  async function request(update?: PlanUpdate) {
    pending(true);
    notify('');
    try {
      const res = await fetch(path, {
        cache: 'no-store',
        credentials: 'include',
        ...(update
          ? {
              method: 'POST',
              body: JSON.stringify(update),
              headers: { 'Content-Type': 'application/json' },
            }
          : {}),
      });
      if (!res.ok) throw new Error();
      set(planSettingsSchema.parse(await res.json()));
      notify(update ? 'Tercihin kaydedildi. Etkinlik bildirimlerin açık olmalı.' : '');
    } catch {
      notify('Tercihler alınamadı. Lütfen tekrar dene.');
    } finally {
      pending(false);
    }
  }
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open && !prefs && !busy) void request();
      }}
    >
      <summary>{series ? 'Bir sonrakini haber ver' : 'İlçe etkinliği bildirimleri'}</summary>
      {prefs ? (
        <fieldset disabled={busy}>
          {prefs.series ? (
            <p>
              Takip edilen seri · {prefs.series}{' '}
              <button type="button" onClick={() => void request({ series: null })}>
                Takibi bırak
              </button>
            </p>
          ) : null}
          {series ? (
            <>
              <p>
                Aynı düzenleyicinin aynı başlık ve kategorideki yeni tarihlerini takip et. Bir seri
                seçebilirsin.
              </p>
              <button type="button" onClick={() => void request({ series })}>
                Bu seriyi takip et
              </button>
            </>
          ) : (
            <>
              <label>
                Konu{' '}
                <input
                  value={prefs.topic}
                  maxLength={60}
                  placeholder="Örneğin yürüyüş"
                  onChange={(e) => set({ ...prefs, topic: e.target.value })}
                />
              </label>
              <label>
                Gün{' '}
                <select
                  value={prefs.weekday}
                  onChange={(e) => set({ ...prefs, weekday: Number(e.target.value) })}
                >
                  {[
                    'Tüm günler',
                    'Pazartesi',
                    'Salı',
                    'Çarşamba',
                    'Perşembe',
                    'Cuma',
                    'Cumartesi',
                    'Pazar',
                  ].map((d, i) => (
                    <option value={i} key={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Saat{' '}
                <select
                  value={prefs.period}
                  onChange={(e) =>
                    set({ ...prefs, period: e.target.value as PlanPreference['period'] })
                  }
                >
                  <option value="all">Tüm saatler</option>
                  <option value="morning">12.00 öncesi</option>
                  <option value="afternoon">12.00–18.00</option>
                  <option value="evening">18.00 sonrası</option>
                </select>
              </label>
              <p>Gün ve saat etkinlik önerilerine de uygulanır. Türkiye saati geçerlidir.</p>
              <label>
                <input
                  type="checkbox"
                  checked={prefs.notify}
                  onChange={(e) => set({ ...prefs, notify: e.target.checked })}
                />
                Yeni ilçe etkinliklerini bildir
              </label>
              <button
                type="button"
                onClick={() =>
                  void request({
                    topic: prefs.topic,
                    period: prefs.period,
                    weekday: prefs.weekday,
                    notify: prefs.notify,
                  })
                }
              >
                Kaydet
              </button>
            </>
          )}
        </fieldset>
      ) : null}
      <p role="status">{notice}</p>
    </details>
  );
}
