'use client';

import { businessHandleIssue, businessHandleSchema } from '@sosyospark/contracts';
import { Input } from '@sosyospark/ui';
import type { Locale } from '../locale';

export const businessHandleCopy = {
  tr: {
    label: 'İşletme kullanıcı adı',
    help: 'Bu ad sitede @ ile görünür ve işletme sayfanızın adresini belirler.',
    rules:
      '3–32 karakter kullanın. İngilizce harfler, rakamlar ve aralarda tek tire kullanabilirsiniz.',
    turkish:
      'Kullanıcı adında Türkçe karakter kullanılamaz. Ç, Ğ, İ, ı, Ö, Ş ve Ü yerine c, g, i, i, o, s ve u yazın.',
    invalid: '3–32 karakter girin. Yalnızca İngilizce harf, rakam ve aralarda tek tire kullanın.',
    unavailable: 'Bu kullanıcı adı veya sayfa adresi kullanılamıyor. Başka bir ad deneyin.',
    current: 'Mevcut kullanıcı adı',
    retained: 'Eski bağlantılarınız çalışmaya devam eder. Değiştirmek istemiyorsanız boş bırakın.',
    saved: 'İşletme bilgileri kaydedildi.',
    failure: 'İşletme bilgileri kaydedilemedi. Lütfen tekrar deneyin.',
    pending: 'Kişisel kullanıcı adınız başvuru onaylanınca değişir.',
    example: 'Örnek',
  },
  en: {
    label: 'Business username',
    help: 'This name appears with @ on the site and sets the address of your business page.',
    rules: 'Use 3–32 English letters or digits with optional single hyphens between them.',
    turkish: 'Turkish characters are not allowed. Use English letters instead.',
    invalid: 'Use 3–32 English letters or digits with optional single hyphens between them.',
    unavailable: 'That username or page address is unavailable. Try another name.',
    current: 'Current username',
    retained: 'Previous links will keep working. Leave blank to keep your current name.',
    saved: 'Business details saved.',
    failure: 'Could not save business details. Please try again.',
    pending: 'Your personal username will change when the application is approved.',
    example: 'Example',
  },
  de: {
    label: 'Benutzername des Unternehmens',
    help: 'Dieser Name erscheint mit @ auf der Website und bestimmt die Adresse Ihrer Unternehmensseite.',
    rules:
      'Verwenden Sie 3–32 englische Buchstaben oder Ziffern mit einzelnen Bindestrichen dazwischen.',
    turkish: 'Türkische Zeichen sind nicht erlaubt. Verwenden Sie englische Buchstaben.',
    invalid:
      'Verwenden Sie 3–32 englische Buchstaben oder Ziffern mit einzelnen Bindestrichen dazwischen.',
    unavailable:
      'Dieser Benutzername oder diese Adresse ist nicht verfügbar. Wählen Sie einen anderen Namen.',
    current: 'Aktueller Benutzername',
    retained: 'Bisherige Links bleiben gültig. Lassen Sie das Feld leer, um den Namen zu behalten.',
    saved: 'Unternehmensdaten gespeichert.',
    failure: 'Unternehmensdaten konnten nicht gespeichert werden. Bitte erneut versuchen.',
    pending: 'Ihr persönlicher Benutzername ändert sich mit der Genehmigung des Antrags.',
    example: 'Beispiel',
  },
} as const;

export function BusinessHandleField({
  locale,
  value,
  onChange,
  disabled,
  current,
  error,
  application = false,
}: {
  locale: Locale;
  value: string;
  onChange: (name: string) => void;
  disabled: boolean;
  current?: string;
  error?: string | undefined;
  application?: boolean;
}) {
  const t = businessHandleCopy[locale];
  const parsed = businessHandleSchema.safeParse(value);
  const issue = value ? businessHandleIssue(value) : null;
  const handle = parsed.success ? parsed.data : 'adakahve';
  return (
    <div style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
      {current ? (
        <p className="ss-form__note">
          {t.current} <strong>@{current}</strong>
        </p>
      ) : null}
      <Input
        label={t.label}
        name="businessHandle"
        placeholder="adakahve"
        value={value}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        autoComplete="off"
        required={!current}
        disabled={disabled}
        onChange={(event) => onChange(event.currentTarget.value)}
        error={error || (issue ? t[issue] : undefined)}
        hint={
          <>
            {t.help} {t.rules} {current ? t.retained : application ? t.pending : ''}
          </>
        }
      />
      {!issue ? (
        <p className="ss-form__note" aria-live="polite">
          {!parsed.success ? t.example + ' · ' : ''}
          <strong>@{handle}</strong> · sosyospark.com/isletmeler/{handle}
        </p>
      ) : null}
    </div>
  );
}
