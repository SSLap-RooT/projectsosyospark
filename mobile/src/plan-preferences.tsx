import React, { useState } from 'react';
import { planSettingsSchema, type PlanPreference, type PlanUpdate } from '@sosyospark/contracts';
import { SelectField } from './forms';
import { Button, Txt, Field, useAction } from './ui';
import { api } from './runtime';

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
        title={series ? 'Bir sonrakini haber ver' : 'İlçe etkinliği bildirimleri'}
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
