import React, { useState } from 'react';
import { ScrollView } from 'react-native';
import { contactRequestSchema } from '@sosyospark/contracts';
import { useLocale, useFeatureCopy } from './locale';
import { useApp } from './app-context';
import { Button, Card, Txt, styles } from './ui';
import { CheckboxField } from './forms';
import { NativeForm, text } from './native-form';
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
export function AccountDeletionPage() {
  const { user, navigate } = useApp(),
    [confirmed, setConfirmed] = useState(false);
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
      <Card>
        <Txt large translateText>
          Hesabımı sil
        </Txt>
        <Txt translateText>
          Hesabının ve ilişkili kişisel verilerinin silinmesini destek ekibinden talep edebilirsin.
          Yasal olarak saklanması gereken finansal ve güvenlik kayıtları ilgili saklama sürelerine
          tabidir.
        </Txt>
        <Txt>{user.email}</Txt>
        <CheckboxField value={confirmed} onChange={setConfirmed}>
          Hesabımın ve ilişkili kişisel verilerimin silinmesini istiyorum.
        </CheckboxField>
      </Card>
      {confirmed ? (
        <NativeForm
          embedded
          title="Hesap silme talebi"
          fields={[
            { name: 'body', label: 'Açıklama (isteğe bağlı)', kind: 'textarea', maxLength: 6000 },
          ]}
          submitLabel="Silme talebini gönder"
          onSubmit={async (v) => {
            const body = contactRequestSchema.parse({
              topic: 'support',
              subject: 'Hesap ve kişisel verilerin silinmesi talebi',
              body: `Hesabımın ve ilişkili kişisel verilerimin silinmesini talep ediyorum.\n\n${text(v, 'body')}`,
            });
            const result = await api<{ publicId: string }>('/api/v1/support/contact', {
              method: 'POST',
              body,
            });
            navigate({ name: 'supportTicket', id: result.publicId });
          }}
        />
      ) : null}
    </ScrollView>
  );
}
