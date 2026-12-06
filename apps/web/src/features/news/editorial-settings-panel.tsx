'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  editorialAiSettingsSchema,
  editorialAiTestResponseSchema,
  editorialModelCatalogSchema,
  type EditorialAiSettings,
  type EditorialAiTestRequest,
  type EditorialAiTestResult,
  type EditorialModelCatalog,
  type EditorialModelCatalogRequest,
  type EditorialModelOption,
} from '@sosyospark/contracts';
import type { Locale } from '../locale';
import styles from './news.module.css';

export const editorialSettingsCopy = {
  tr: {
    title: 'Yapay zekâ ayarları',
    enabled: 'Etkin',
    disabled: 'Pasif',
    enable: 'Etkinleştir',
    disable: 'Pasifleştir',
    apiKey: 'API anahtarı',
    endpoint: 'API adresi',
    endpointHint: 'OmniRoute API kök adresini gir. Örnek https://ai.example.org/v1',
    endpointError:
      'API adresini ve /v1 yolunu kontrol et. Özel ağ adresleri sunucuda izinli olmalı.',
    endpointKey: 'API adresi değiştiğinde yeni bir anahtar gir veya kayıtlı anahtarı kaldır.',
    testTitle: 'Kaydedilen ayarları test et',
    testSource: 'Denenecek haber bağlantısı',
    testHint:
      'Kayıtlı metin ve görsel modelleri bu bağlantıyla denenir. Test bir görsel üretir ve API bakiyesini kullanabilir. Önizleme yayımlanmaz.',
    testWaiting: 'Metin, görsel ve kurallar denetleniyor…',
    testStages: {
      source: 'Haber kaynağı',
      text: 'Metin modeli',
      image: 'Görsel modeli',
      review: 'Yayın denetimi',
    },
    testPassed: (count: number) => `Metin ve görsel hazırlandı. ${count} kural doğrulandı.`,
    keySaved: 'Anahtar kayıtlı. Değiştirmek için yeni anahtar gir.',
    clear: 'Kayıtlı anahtarı kaldır',
    textModel: 'Metin ve denetim modeli',
    imageModel: 'Görsel modeli',
    modelHint: 'Metin modeli görsel girdi ve yapılandırılmış çıktı desteklemeli.',
    loadModels: 'Modelleri yükle',
    loadingModels: 'Modeller yükleniyor…',
    selectModel: 'Model seç',
    noModels: 'Sağlayıcı bu türü katalogda bildirmiyor. Model kimliğini elle girebilirsin.',
    catalogUnavailable: 'API adresi kullanılabilir bir model listesi döndürmedi.',
    catalogKey: 'Modelleri yüklemek için bu API adresine ait anahtarı gir.',
    accountAuth:
      'OmniRoute, modelin bağlı olduğu sağlayıcı hesabında oturum açamadı. OmniRoute üzerinden hesabı yeniden bağla.',
    modelAuth:
      'OmniRoute model çağrısına izin vermedi. Modelin bağlı olduğu hesabı ve API anahtarının model izinlerini kontrol et.',
    modelAccess: 'OmniRoute API anahtarına bu model için izin ver.',
    modelUnavailable:
      'OmniRoute modeli çalıştıramadı. Sağlayıcı hesabındaki model erişimini kontrol et veya listeden başka bir model seç.',
    modelIncompatible: 'Model, seçilen iş için gerekli girdi veya çıktı türünü desteklemiyor.',
    publisher: 'Akışta yayımlayacak kullanıcı adı',
    rules: 'Yayın kuralları',
    rulesHint: 'Her satıra bir kural yaz. En fazla 20 kural ve kural başına 500 karakter.',
    sources: 'İzinli kaynak alan adları',
    sourceHint:
      'Alan adlarını veya haber bağlantılarını virgülle ya da ayrı satırlara yaz. Bağlantıdan yalnız alan adı kaydedilir.',
    sourceInvalid: 'Kaynaklar alanına en fazla 40 geçerli alan adı veya haber bağlantısı gir.',
    inputInvalid: 'Formdaki alanları kontrol et.',
    linkInvalid: 'https:// ile başlayan geçerli bir kaynak adresi gir.',
    keyInvalid: 'API anahtarını OmniRoute panelinden tam olarak kopyala.',
    modelInvalid: (label: string) => `${label} alanına sağlayıcıdaki model kimliğini gir.`,
    rulesInvalid: 'En fazla 20 yayın kuralı gir. Her kural en fazla 500 karakter olabilir.',
    save: 'Ayarları kaydet',
    saved: 'Yapay zekâ ayarları kaydedildi.',
    preview: 'Yapay zekâ ile üretilen temsili görsel',
    rejected: 'Haber veya görsel kaynak doğrulamasından ya da yayın kurallarından geçmedi.',
    keyError: 'API anahtarı kabul edilmedi. Anahtarı ve API adresini kontrol et.',
    modelUnlisted: 'Seçilen model bu API anahtarının erişebildiği modeller arasında bulunamadı.',
    providerBusy: 'Sağlayıcının istek sınırına ulaşıldı. Bir süre sonra tekrar dene.',
    sourceUnavailable: 'Haber kaynağı sayfayı açmadı veya okunabilir bir haber döndürmedi.',
    balance: 'API hesabında bu işlem için yeterli bakiye bulunmuyor.',
    publisherError: 'Aktif, e-postası doğrulanmış ve paylaşım izni olan bir üye seç.',
    changed: 'Ayarlar değişti. En güncel ayarları görmek için sayfayı yenile.',
    imageError:
      'Görsel hazırlanamadı. Modelin görsel üretim uç noktasında tanımlı olduğunu kontrol et.',
    aiError:
      'Metin isteği tamamlanamadı. Modelin yapılandırılmış çıktı ve görsel girdi desteğini kontrol et.',
  },
  en: {
    title: 'AI settings',
    enabled: 'Enabled',
    disabled: 'Disabled',
    enable: 'Enable',
    disable: 'Disable',
    apiKey: 'API key',
    endpoint: 'API base URL',
    endpointHint: 'Enter the OmniRoute API root. Example https://ai.example.org/v1',
    endpointError:
      'Check the API address and /v1 path. Private network addresses must be permitted on the server.',
    endpointKey: 'Enter a new key or remove the saved key when changing the API address.',
    testTitle: 'Test saved settings',
    testSource: 'Article URL to test',
    testHint:
      'This runs the saved text and image models against one source. It generates an illustration and may use API credits. The preview stays unpublished.',
    testWaiting: 'Checking the text, image and rules…',
    testStages: {
      source: 'Article source',
      text: 'Text model',
      image: 'Image model',
      review: 'Publication review',
    },
    testPassed: (count: number) => `Text and image generated. ${count} rules verified.`,
    keySaved: 'A key is saved. Enter a new key to replace it.',
    clear: 'Remove the saved key',
    textModel: 'Writing and review model',
    imageModel: 'Image model',
    modelHint: 'The text model must support image input and structured output.',
    loadModels: 'Load models',
    loadingModels: 'Loading models…',
    selectModel: 'Select a model',
    noModels:
      'The provider does not label this model type in its catalog. You can enter a model ID manually.',
    catalogUnavailable: 'The API address did not return a usable model catalog.',
    catalogKey: 'Enter the API key for this address to load models.',
    accountAuth:
      'OmniRoute could not sign in to the account connected to this model. Reconnect the account in OmniRoute.',
    modelAuth:
      'OmniRoute denied the model request. Check the connected provider account and the API key’s model permissions.',
    modelAccess: 'Grant your OmniRoute API key access to this model.',
    modelUnavailable:
      'OmniRoute could not run the model. Check model access in the connected account or choose another model.',
    modelIncompatible: 'The model does not support the input or output required for this task.',
    publisher: 'Username to publish in the feed',
    rules: 'Publishing rules',
    rulesHint: 'Enter one rule per line, up to 20 rules and 500 characters per rule.',
    sources: 'Approved source domains',
    sourceHint:
      'Separate domains or article links with commas or new lines. Links are saved as domains.',
    sourceInvalid: 'Enter up to 40 valid domains or article links in the sources field.',
    inputInvalid: 'Check the form fields.',
    linkInvalid: 'Enter a valid source address starting with https://.',
    keyInvalid: 'Copy the full API key from the OmniRoute dashboard.',
    modelInvalid: (label: string) => `Enter the provider’s model ID in the ${label} field.`,
    rulesInvalid: 'Enter up to 20 publishing rules of 500 characters each.',
    save: 'Save settings',
    saved: 'AI settings saved.',
    preview: 'AI-generated illustration',
    rejected: 'The article or illustration failed source verification or the publishing rules.',
    keyError: 'The provider rejected the API key. Check the key and API address.',
    modelUnlisted: 'The selected model is unavailable to this API key.',
    providerBusy: 'The provider reached its request limit. Try again later.',
    sourceUnavailable: 'The source could not be reached or did not return a readable article.',
    balance: 'The API account lacks sufficient credits for this request.',
    publisherError: 'Choose an active, verified member who can publish.',
    changed: 'The settings changed. Refresh this page for the latest values.',
    imageError:
      'The image could not be generated. Check that the model is configured for the image endpoint.',
    aiError:
      'The text request failed. Check that the model supports structured output and image input.',
  },
  de: {
    title: 'KI-Einstellungen',
    enabled: 'Aktiv',
    disabled: 'Inaktiv',
    enable: 'Aktivieren',
    disable: 'Deaktivieren',
    apiKey: 'API-Schlüssel',
    endpoint: 'API-Basisadresse',
    endpointHint: 'Gib die Basisadresse von OmniRoute ein. Beispiel https://ai.example.org/v1',
    endpointError:
      'Prüfe API-Adresse und /v1-Pfad. Private Netzwerkadressen müssen auf dem Server freigegeben sein.',
    endpointKey:
      'Gib beim Wechsel der API-Adresse einen neuen Schlüssel ein oder entferne den gespeicherten Schlüssel.',
    testTitle: 'Gespeicherte Einstellungen testen',
    testSource: 'Artikeladresse für den Test',
    testHint:
      'Text- und Bildmodell werden mit dieser Quelle getestet. Ein Bild wird erzeugt und kann Guthaben verbrauchen. Die Vorschau wird nicht veröffentlicht.',
    testWaiting: 'Text, Bild und Regeln werden geprüft…',
    testStages: {
      source: 'Artikelquelle',
      text: 'Textmodell',
      image: 'Bildmodell',
      review: 'Veröffentlichungsprüfung',
    },
    testPassed: (count: number) => `Text und Bild erstellt. ${count} Regeln geprüft.`,
    keySaved: 'Ein Schlüssel ist gespeichert. Gib zum Ersetzen einen neuen Schlüssel ein.',
    clear: 'Gespeicherten Schlüssel entfernen',
    textModel: 'Schreib- und Prüfmodell',
    imageModel: 'Bildmodell',
    modelHint: 'Das Textmodell muss Bildeingaben und strukturierte Ausgaben unterstützen.',
    loadModels: 'Modelle laden',
    loadingModels: 'Modelle werden geladen…',
    selectModel: 'Modell auswählen',
    noModels:
      'Der Anbieter kennzeichnet diesen Modelltyp im Katalog nicht. Du kannst eine Modell-ID manuell eingeben.',
    catalogUnavailable: 'Die API-Adresse hat keinen verwendbaren Modellkatalog geliefert.',
    catalogKey: 'Gib zum Laden der Modelle den API-Schlüssel für diese Adresse ein.',
    accountAuth:
      'OmniRoute konnte sich beim verknüpften Anbieterkonto nicht anmelden. Verbinde das Konto in OmniRoute erneut.',
    modelAuth:
      'OmniRoute hat die Modellanfrage abgelehnt. Prüfe das verknüpfte Konto und die Modellberechtigungen des API-Schlüssels.',
    modelAccess: 'Erlaube deinem OmniRoute-API-Schlüssel den Zugriff auf dieses Modell.',
    modelUnavailable:
      'OmniRoute konnte das Modell nicht ausführen. Prüfe den Zugriff im Anbieter-Konto oder wähle ein anderes Modell.',
    modelIncompatible:
      'Das Modell unterstützt die benötigten Ein- oder Ausgaben für diese Aufgabe nicht.',
    publisher: 'Benutzername für Veröffentlichungen im Feed',
    rules: 'Veröffentlichungsregeln',
    rulesHint: 'Eine Regel pro Zeile, maximal 20 Regeln mit je 500 Zeichen.',
    sources: 'Freigegebene Quelldomains',
    sourceHint:
      'Trenne Domains oder Artikellinks mit Kommas oder Zeilenumbrüchen. Aus Links wird nur die Domain gespeichert.',
    sourceInvalid: 'Gib im Quellenfeld bis zu 40 gültige Domains oder Artikellinks ein.',
    inputInvalid: 'Prüfe die Formularfelder.',
    linkInvalid: 'Gib eine gültige Quellenadresse mit https:// ein.',
    keyInvalid: 'Kopiere den vollständigen API-Schlüssel aus dem OmniRoute-Dashboard.',
    modelInvalid: (label: string) => `Gib im Feld ${label} die Modell-ID des Anbieters ein.`,
    rulesInvalid: 'Gib bis zu 20 Veröffentlichungsregeln mit je höchstens 500 Zeichen ein.',
    save: 'Einstellungen speichern',
    saved: 'KI-Einstellungen gespeichert.',
    preview: 'KI-generierte Illustration',
    rejected:
      'Der Artikel oder die Illustration hat die Quellenprüfung oder die Veröffentlichungsregeln nicht erfüllt.',
    keyError: 'Der Anbieter hat den API-Schlüssel abgelehnt. Prüfe Schlüssel und API-Adresse.',
    modelUnlisted: 'Das ausgewählte Modell ist für diesen API-Schlüssel nicht verfügbar.',
    providerBusy: 'Das Anfragelimit des Anbieters wurde erreicht. Versuche es später erneut.',
    sourceUnavailable: 'Die Quelle war nicht erreichbar oder lieferte keinen lesbaren Artikel.',
    balance: 'Das API-Konto hat zu wenig Guthaben für diese Anfrage.',
    publisherError: 'Wähle ein aktives, verifiziertes Mitglied mit Veröffentlichungsberechtigung.',
    changed: 'Die Einstellungen wurden geändert. Lade die Seite neu.',
    imageError: 'Das Bild konnte nicht generiert werden. Prüfe die Konfiguration des Bildmodells.',
    aiError:
      'Die Textanfrage ist fehlgeschlagen. Prüfe die Unterstützung für strukturierte Ausgaben und Bildeingaben.',
  },
} as const;

export function EditorialModelField({
  locale,
  name,
  value,
  options,
}: {
  locale: Locale;
  name: 'textModel' | 'imageModel';
  value: string;
  options: EditorialModelOption[] | undefined;
}) {
  const t = editorialSettingsCopy[locale];
  const selected = options?.some(({ id }) => id === value) ? value : '';
  return (
    <label className={styles.field}>
      {t[name]}
      {options?.length ? (
        <select required name={name} defaultValue={selected} key={selected}>
          <option value="" disabled>
            {t.selectModel}
          </option>
          {options.map(({ id, name: modelName }) => (
            <option key={id} value={id}>
              {modelName === id ? id : `${modelName} (${id})`}
            </option>
          ))}
        </select>
      ) : (
        <input required name={name} maxLength={160} defaultValue={value} />
      )}
      {options?.length === 0 ? <span className={styles.hint}>{t.noModels}</span> : null}
    </label>
  );
}

export function EditorialSettingsPanel({
  settings,
  locale,
  save,
  loadModels,
  testConnection,
  onSaved,
  onSavedCatalog,
  errorMessage,
}: {
  settings: EditorialAiSettings;
  locale: Locale;
  save: (input: unknown) => Promise<unknown>;
  loadModels: (input: EditorialModelCatalogRequest) => Promise<unknown>;
  testConnection: (input: EditorialAiTestRequest) => Promise<unknown>;
  onSaved: (settings: EditorialAiSettings) => void;
  onSavedCatalog?: (catalog: EditorialModelCatalog | undefined) => void;
  errorMessage: (error: unknown) => string;
}) {
  const t = editorialSettingsCopy[locale];
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const catalogRequest = useRef(0);
  const [catalog, setCatalog] = useState<EditorialModelCatalog>();
  const [loadingModels, setLoadingModels] = useState(false);
  const [catalogError, setCatalogError] = useState('');
  const [manualModels, setManualModels] = useState({
    textModel: settings.textModel,
    imageModel: settings.imageModel,
  });

  const fetchModels = useCallback(
    async (input: EditorialModelCatalogRequest, savedConnection: boolean) => {
      const request = ++catalogRequest.current;
      setLoadingModels(true);
      setCatalogError('');
      try {
        const models = editorialModelCatalogSchema.parse(await loadModels(input));
        if (request === catalogRequest.current) {
          setCatalog(models);
          if (savedConnection) onSavedCatalog?.(models);
        }
      } catch (cause) {
        if (request === catalogRequest.current) setCatalogError(errorMessage(cause));
      } finally {
        if (request === catalogRequest.current) setLoadingModels(false);
      }
    },
    [errorMessage, loadModels, onSavedCatalog],
  );

  useEffect(() => {
    if (settings.hasApiKey) {
      void fetchModels(
        {
          apiBaseUrl: settings.apiBaseUrl,
          expectedVersion: settings.version,
          textModel: settings.textModel,
          imageModel: settings.imageModel,
        },
        true,
      );
    }
    return () => {
      catalogRequest.current++;
    };
  }, [
    fetchModels,
    settings.apiBaseUrl,
    settings.hasApiKey,
    settings.imageModel,
    settings.textModel,
    settings.version,
  ]);

  function draftValues(element: HTMLFormElement) {
    const fields = new FormData(element);
    return {
      apiBaseUrl: String(fields.get('apiBaseUrl') ?? '').trim(),
      apiKey: String(fields.get('apiKey') ?? '').trim(),
      textModel: String(fields.get('textModel') ?? '').trim(),
      imageModel: String(fields.get('imageModel') ?? '').trim(),
    };
  }

  function resetCatalog() {
    if (!form.current) return;
    const { textModel, imageModel } = draftValues(form.current);
    setManualModels({ textModel, imageModel });
    catalogRequest.current++;
    setCatalog(undefined);
    setLoadingModels(false);
    setCatalogError('');
  }

  function loadDraftModels() {
    if (!form.current) return;
    const { apiBaseUrl, apiKey, textModel, imageModel } = draftValues(form.current);
    setManualModels({ textModel, imageModel });
    void fetchModels(
      {
        apiBaseUrl,
        expectedVersion: settings.version,
        ...(apiKey ? { apiKey } : {}),
        ...(textModel ? { textModel } : {}),
        ...(imageModel ? { imageModel } : {}),
      },
      settings.apiBaseUrl === apiBaseUrl && !apiKey,
    );
  }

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
          apiBaseUrl: fields.get('apiBaseUrl'),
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
      catalogRequest.current++;
      setLoadingModels(false);
      setCatalog(undefined);
      setCatalogError('');
      setManualModels({ textModel: updated.textModel, imageModel: updated.imageModel });
      onSavedCatalog?.(undefined);
      onSaved(updated);
      setSaved(true);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setWaiting(false);
    }
  }

  return (
    <>
      <form
        ref={form}
        className={styles.aiSettings}
        onSubmit={submit}
        aria-labelledby="editorial-ai-settings-title"
        key={`settings-${settings.version}`}
      >
        <div className={styles.aiSettingsHead}>
          <h3 id="editorial-ai-settings-title">{t.title}</h3>
          <span className={settings.enabled ? 'ss-tag ss-tag--brand' : 'ss-tag'}>
            {settings.enabled ? t.enabled : t.disabled}
          </span>
        </div>
        <label className={styles.field}>
          {t.endpoint}
          <input
            name="apiBaseUrl"
            type="url"
            required
            maxLength={512}
            defaultValue={settings.apiBaseUrl}
            onChange={resetCatalog}
          />
          <span className={styles.hint}>{t.endpointHint}</span>
        </label>
        <label className={styles.field}>
          {t.apiKey}
          <input
            name="apiKey"
            type="password"
            minLength={12}
            maxLength={512}
            autoComplete="new-password"
            onChange={resetCatalog}
          />
          {settings.hasApiKey ? <span className={styles.hint}>{t.keySaved}</span> : null}
        </label>
        {settings.hasApiKey ? (
          <label className={styles.check}>
            <input type="checkbox" name="removeKey" />
            {t.clear}
          </label>
        ) : null}
        <div className="ss-cluster">
          <button
            type="button"
            className="ss-button ss-button--secondary"
            disabled={loadingModels || waiting}
            onClick={loadDraftModels}
          >
            {loadingModels ? t.loadingModels : t.loadModels}
          </button>
        </div>
        {catalogError ? (
          <p role="alert" className={styles.hint}>
            {catalogError}
          </p>
        ) : null}
        <div className={styles.aiSettingsModels}>
          {(['textModel', 'imageModel'] as const).map((name) => {
            const options = name === 'textModel' ? catalog?.textModels : catalog?.imageModels;
            const selected =
              name === 'textModel' ? catalog?.selectedTextModel : catalog?.selectedImageModel;
            return (
              <EditorialModelField
                key={name}
                locale={locale}
                name={name}
                value={options?.length ? (selected ?? '') : manualModels[name]}
                options={options}
              />
            );
          })}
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
          <span className={styles.hint}>{t.sourceHint}</span>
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
      {settings.hasApiKey && settings.sourceHosts.length > 0 ? (
        <EditorialConnectionTest
          key={`test-${settings.version}`}
          locale={locale}
          version={settings.version}
          run={testConnection}
          errorMessage={errorMessage}
        />
      ) : null}
    </>
  );
}

function EditorialConnectionTest({
  locale,
  version,
  run,
  errorMessage,
}: {
  locale: Locale;
  version: number;
  run: (input: EditorialAiTestRequest) => Promise<unknown>;
  errorMessage: (error: unknown) => string;
}) {
  const t = editorialSettingsCopy[locale];
  const [result, setResult] = useState<EditorialAiTestResult | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setWaiting(true);
    setError('');
    setResult(null);
    try {
      const response = editorialAiTestResponseSchema.parse(
        await run({ sourceUrl: String(fields.get('sourceUrl')), expectedVersion: version }),
      );
      if ('error' in response) {
        const { stage, code, providerStatus } = response.error;
        const status = providerStatus ? ` (HTTP ${providerStatus})` : '';
        setError(`${t.testStages[stage]}${status}. ${errorMessage(new Error(code))}`);
      } else {
        setResult(response);
      }
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setWaiting(false);
    }
  }

  return (
    <form className={styles.aiSettings} onSubmit={submit} aria-labelledby="editorial-ai-test-title">
      <h3 id="editorial-ai-test-title">{t.testTitle}</h3>
      <p className={styles.hint}>{t.testHint}</p>
      <label className={styles.field}>
        {t.testSource}
        <input type="url" name="sourceUrl" required maxLength={2048} />
      </label>
      <button className="ss-button ss-button--secondary" type="submit" disabled={waiting}>
        {waiting ? t.testWaiting : t.testTitle}
      </button>
      {error ? (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      ) : null}
      {result ? (
        <div className={styles.form}>
          <p role="status" className={styles.success}>
            {t.testPassed(result.rulesChecked)}
          </p>
          <p className={styles.hint}>
            {t.textModel} · {result.textModel}
            <br />
            {t.imageModel} · {result.imageModel}
          </p>
          <figure className={styles.aiPreview}>
            <img src={result.imageUrl} alt={t.preview} width={640} height={360} />
          </figure>
          <h3>{result.title}</h3>
          <p>{result.summary}</p>
          <p>{result.body}</p>
        </div>
      ) : null}
    </form>
  );
}
