import React, { useState } from 'react';
import { Pressable } from 'react-native';
import { KeyboardScrollView as ScrollView } from './keyboard-focus';
import { closureReasons, closureResponseSchema, type ClosureStatus } from '@sosyospark/contracts';
import { useLocale, useFeatureCopy } from './locale';
import { Query } from './screen-kit';
import { Button, Card, Txt, styles, useAction } from './ui';
import { CheckboxField, FormField } from './forms';

import { api } from './runtime';

export function LanguagePage() {
  const { locale, setLocale } = useLocale(),
    t = useFeatureCopy('settings');
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Txt large>{t.language}</Txt>
      <Txt muted>{t.languageLead}</Txt>
      <Card>
        {(
          [
            { id: 'tr', name: 'Türkçe' },
            { id: 'en', name: 'English' },
            { id: 'de', name: 'Deutsch' },
          ] as const
        ).map((item) => (
          <Button
            secondary={locale !== item.id}
            key={item.id}
            title={`${item.name}${locale === item.id ? ' ✓' : ''}`}
            onPress={() => setLocale(item.id)}
          />
        ))}
      </Card>
      <Txt muted>
        {locale === 'tr'
          ? 'Dil tercihin bu cihazda saklanır.'
          : locale === 'de'
            ? 'Deine Spracheinstellung wird auf diesem Gerät gespeichert.'
            : 'Your language preference is saved on this device.'}
      </Txt>
    </ScrollView>
  );
}
const closurePath = '/api/v1/account/closure';
export function AccountDeletionPage() {
  return (
    <Query
      identity="account-closure"
      load={() => api(closurePath, {}, closureResponseSchema.parse)}
    >
      {(data) => <ClosureForm initial={data.request} />}
    </Query>
  );
}
function ClosureForm({ initial }: { initial: ClosureStatus | null }) {
  const [current, setCurrent] = useState(initial),
    [confirmed, setConfirmed] = useState(false),
    [password, setPassword] = useState(''),
    [reason, setReason] = useState(''),
    [error, setError] = useState('');
  const { busy, run } = useAction();
  function submit(path: string, body: object) {
    setError('');
    setPassword('');
    void run(async () => {
      try {
        const next = await api(path, { method: 'POST', body }, closureResponseSchema.parse);
        setCurrent(next.request);
        setReason('');
        setConfirmed(false);
      } catch (e) {
        setError(
          e instanceof Error && 'status' in e && e.status === 403
            ? 'Şifreni kontrol et.'
            : 'İşlem tamamlanamadı. Talebin durumunu tekrar kontrol et.',
        );
      }
    });
  }
  return (
    <Card>
      <Txt large>Hesabımı kapat</Txt>
      {current?.status === 'pending' ? (
        <>
          <Txt>
            Talebin yönetici onayı bekliyor. Son yanıt tarihi{' '}
            {new Date(current.replyDueAt).toLocaleDateString('tr-TR')}. Onaylanana kadar hesabını
            kullanabilir veya talebi geri çekebilirsin.
          </Txt>
          <Button
            secondary
            title="Talebimi geri çek"
            disabled={busy}
            onPress={() => submit(closurePath + '/' + current.id + '/cancel', {})}
          />
        </>
      ) : (
        <>
          {current?.status === 'cancelled' ? <Txt>Talebin geri çekildi.</Txt> : null}
          {current?.status === 'rejected' ? (
            <Txt>Önceki talebin onaylanmadı. Hesabın açık. {current.rejectionReason}</Txt>
          ) : null}
          <Txt>
            Talebin başvuru tarihinden itibaren en kısa sürede ve en geç 30 gün içinde
            sonuçlandırılır. Yönetici onayladığında tüm oturumların kapanır ve silme işlemi başlar.
            Hesap bilgilerin, gönderdiğin mesajlar ve paylaşımların silinir veya kimliğinden
            ayrılır. Saklanması zorunlu kayıtlar yasal dayanakları sürdüğü ölçüde korunur. Karar
            sana yazılı veya elektronik olarak bildirilir.
          </Txt>
          <Txt large>Hesabını neden kapatmak istiyorsun?</Txt>
          {Object.entries(closureReasons).map(([value, title]) => (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityState={{ checked: reason === value }}
              style={{ minHeight: 44, justifyContent: 'center' }}
              onPress={() => setReason(value)}
            >
              <Txt>
                {reason === value ? '◉  ' : '○  '}
                {title}
              </Txt>
            </Pressable>
          ))}
          <FormField
            label="Mevcut şifren"
            password
            autoCapitalize="none"
            maxLength={256}
            value={password}
            onChangeText={setPassword}
          />
          <CheckboxField value={confirmed} onChange={setConfirmed}>
            Hesabımın kapatılmasını ve kişisel verilerimin silinmesini istiyorum.
          </CheckboxField>
          <Button
            title="Talebi gönder"
            disabled={busy || !confirmed || !password || !reason}
            onPress={() => submit(closurePath, { confirmed, password, reason })}
          />
        </>
      )}
      {error ? <Txt>{error}</Txt> : null}
    </Card>
  );
}
