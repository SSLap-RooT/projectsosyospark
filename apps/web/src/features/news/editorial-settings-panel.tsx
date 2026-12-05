'use client';

import { useState, type FormEvent } from 'react';
import { editorialAiSettingsSchema, type EditorialAiSettings } from '@sosyospark/contracts';
import type { Locale } from '../locale';
import styles from './news.module.css';

export const editorialSettingsCopy = {
  tr: {
    title: 'Yapay zekâ ayarları',
    enabled: 'Etkin',
    disabled: 'Pasif',
    enable: 'Etkinleştir',
    disable: 'Pasifleştir',
    apiKey: 'OpenRouter API anahtarı',
    keySaved: 'Anahtar kayıtlı. Değiştirmek için yeni anahtar gir.',
    clear: 'Kayıtlı anahtarı kaldır',
    textModel: 'Metin ve denetim modeli',
    imageModel: 'Görsel modeli',
    modelHint: 'Metin modeli görsel girdi ve yapılandırılmış çıktı desteklemeli.',
    publisher: 'Akışta yayımlayacak kullanıcı adı',
    rules: 'Yayın kuralları',
    rulesHint: 'Her satıra bir kural yaz. En fazla 20 kural ekleyebilirsin.',
    sources: 'İzinli kaynak alan adları',
    noSources: 'Alan adlarını virgülle veya ayrı satırlara yaz. Örnek: www.example.org',
    save: 'Ayarları kaydet',
    saved: 'Yapay zekâ ayarları kaydedildi.',
    preview: 'Yapay zekâ ile üretilen temsili görsel',
    rejected: 'Haber veya görsel kaynak doğrulamasından ya da yayın kurallarından geçmedi.',
    keyError: 'OpenRouter anahtarı kullanılamadı. Anahtarı kontrol et veya yenisini kaydet.',
    balance: 'OpenRouter hesabında bu işlem için yeterli bakiye bulunmuyor.',
    publisherError: 'Aktif, e-postası doğrulanmış ve paylaşım izni olan bir üye seç.',
    changed: 'Ayarlar değişti. En güncel ayarları görmek için sayfayı yenile.',
    imageError: 'Görsel hazırlanamadı. OpenRouter görsel modelini kontrol et.',
    aiError: 'Haber denetimi tamamlanamadı. Metin modelini ve OpenRouter hesabını kontrol et.',
  },
  en: {
    title: 'AI settings',
    enabled: 'Enabled',
    disabled: 'Disabled',
    enable: 'Enable',
    disable: 'Disable',
    apiKey: 'OpenRouter API key',
    keySaved: 'A key is saved. Enter a new key to replace it.',
    clear: 'Remove the saved key',
    textModel: 'Writing and review model',
    imageModel: 'Image model',
    modelHint: 'The text model must support image input and structured output.',
    publisher: 'Username to publish in the feed',
    rules: 'Publishing rules',
    rulesHint: 'Enter one rule per line, up to 20 rules.',
    sources: 'Approved source domains',
    noSources: 'Separate domains with commas or new lines. Example: www.example.org',
    save: 'Save settings',
    saved: 'AI settings saved.',
    preview: 'AI-generated illustration',
    rejected: 'The article or illustration failed source verification or the publishing rules.',
    keyError: 'The OpenRouter key could not be used. Check it or save a replacement.',
    balance: 'The OpenRouter account lacks sufficient credits for this request.',
    publisherError: 'Choose an active, verified member who can publish.',
    changed: 'The settings changed. Refresh this page for the latest values.',
    imageError: 'The image could not be generated. Check the OpenRouter image model.',
    aiError: 'The review could not be completed. Check the text model and OpenRouter account.',
  },
  de: {
    title: 'KI-Einstellungen',
    enabled: 'Aktiv',
    disabled: 'Inaktiv',
    enable: 'Aktivieren',
    disable: 'Deaktivieren',
    apiKey: 'OpenRouter-API-Schlüssel',
    keySaved: 'Ein Schlüssel ist gespeichert. Gib zum Ersetzen einen neuen Schlüssel ein.',
    clear: 'Gespeicherten Schlüssel entfernen',
    textModel: 'Schreib- und Prüfmodell',
    imageModel: 'Bildmodell',
    modelHint: 'Das Textmodell muss Bildeingaben und strukturierte Ausgaben unterstützen.',
    publisher: 'Benutzername für Veröffentlichungen im Feed',
    rules: 'Veröffentlichungsregeln',
    rulesHint: 'Eine Regel pro Zeile, maximal 20 Regeln.',
    sources: 'Freigegebene Quelldomains',
    noSources: 'Trenne Domains mit Kommas oder Zeilenumbrüchen. Beispiel: www.example.org',
    save: 'Einstellungen speichern',
    saved: 'KI-Einstellungen gespeichert.',
    preview: 'KI-generierte Illustration',
    rejected:
      'Der Artikel oder die Illustration hat die Quellenprüfung oder die Veröffentlichungsregeln nicht erfüllt.',
    keyError: 'Der OpenRouter-Schlüssel konnte nicht verwendet werden. Prüfe oder ersetze ihn.',
    balance: 'Das OpenRouter-Konto hat zu wenig Guthaben für diese Anfrage.',
    publisherError: 'Wähle ein aktives, verifiziertes Mitglied mit Veröffentlichungsberechtigung.',
    changed: 'Die Einstellungen wurden geändert. Lade die Seite neu.',
    imageError: 'Das Bild konnte nicht generiert werden. Prüfe das OpenRouter-Bildmodell.',
    aiError:
      'Die Prüfung konnte nicht abgeschlossen werden. Prüfe das Textmodell und das OpenRouter-Konto.',
  },
} as const;

export function EditorialSettingsPanel({
  settings,
  locale,
  save,
  onSaved,
  errorMessage,
}: {
  settings: EditorialAiSettings;
  locale: Locale;
  save: (input: unknown) => Promise<unknown>;
  onSaved: (settings: EditorialAiSettings) => void;
  errorMessage: (error: unknown) => string;
}) {
  const t = editorialSettingsCopy[locale];
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const apiKey = fields.get('apiKey')?.toString().trim();
    const removeKey = fields.has('removeKey');
    const toggle = submitter?.getAttribute('value') === 'toggle';
    setWaiting(true);
    setError('');
    setSaved(false);
    try {
      const updated = editorialAiSettingsSchema.parse(
        await save({
          enabled: removeKey ? false : toggle ? !settings.enabled : settings.enabled,
          textModel: fields.get('textModel'),
          imageModel: fields.get('imageModel'),
          rules: fields.get('rules'),
          publisherUsername:
            fields.get('publisherUsername')?.toString().trim().replace(/^@/, '') || null,
          sourceHosts:
            fields
              .get('sourceHosts')
              ?.toString()
              .split(/[,\n]/)
              .map((host) => host.trim())
              .filter(Boolean) ?? [],
          expectedVersion: settings.version,
          ...(removeKey ? { apiKey: null } : apiKey ? { apiKey } : {}),
        }),
      );
      onSaved(updated);
      setSaved(true);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setWaiting(false);
    }
  }

  return (
    <form
      className={styles.aiSettings}
      onSubmit={submit}
      aria-labelledby="editorial-ai-settings-title"
      key={settings.version}
    >
      <div className={styles.aiSettingsHead}>
        <h3 id="editorial-ai-settings-title">{t.title}</h3>
        <span className={settings.enabled ? 'ss-tag ss-tag--brand' : 'ss-tag'}>
          {settings.enabled ? t.enabled : t.disabled}
        </span>
      </div>
      <label className={styles.field}>
        {t.apiKey}
        <input
          name="apiKey"
          type="password"
          minLength={12}
          maxLength={512}
          autoComplete="new-password"
        />
        {settings.hasApiKey ? <span className={styles.hint}>{t.keySaved}</span> : null}
      </label>
      {settings.hasApiKey ? (
        <label className={styles.check}>
          <input type="checkbox" name="removeKey" />
          {t.clear}
        </label>
      ) : null}
      <div className={styles.aiSettingsModels}>
        <label className={styles.field}>
          {t.textModel}
          <input required name="textModel" maxLength={160} defaultValue={settings.textModel} />
        </label>
        <label className={styles.field}>
          {t.imageModel}
          <input required name="imageModel" maxLength={160} defaultValue={settings.imageModel} />
        </label>
      </div>
      <p className={styles.hint}>{t.modelHint}</p>
      <label className={styles.field}>
        {t.publisher}
        <input
          name="publisherUsername"
          autoComplete="off"
          maxLength={64}
          defaultValue={settings.publisherUsername ?? ''}
        />
      </label>
      <label className={styles.field}>
        {t.rules}
        <textarea name="rules" rows={5} maxLength={4000} defaultValue={settings.rules} />
        <span className={styles.hint}>{t.rulesHint}</span>
      </label>
      <label className={styles.field}>
        {t.sources}
        <textarea
          name="sourceHosts"
          rows={2}
          maxLength={10000}
          defaultValue={settings.sourceHosts.join('\n')}
        />
        <span className={styles.hint}>{t.noSources}</span>
      </label>
      <div className="ss-cluster">
        <button type="submit" className="ss-button ss-button--primary" disabled={waiting}>
          {t.save}
        </button>
        <button
          type="submit"
          value="toggle"
          className="ss-button ss-button--secondary"
          disabled={waiting}
        >
          {settings.enabled ? t.disable : t.enable}
        </button>
      </div>
      {error ? (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      ) : null}
      {saved ? (
        <p role="status" className={styles.success}>
          {t.saved}
        </p>
      ) : null}
    </form>
  );
}
