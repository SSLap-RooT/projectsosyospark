'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  editorialAgentSchema,
  editorialAgentListSchema,
  editorialCategories,
  type District,
  type EditorialAgent,
  type EditorialAiSettings,
  type EditorialModelCatalog,
  type Province,
} from '@sosyospark/contracts';
import { listDistricts } from '../auth/api';
import type { Locale } from '../locale';
import { editorialCategoryNames } from './editorial-copy';
import { EditorialModelField, editorialSettingsCopy } from './editorial-settings-panel';
import styles from './news.module.css';

type Request = (path: string, method?: string, body?: unknown) => Promise<unknown>;
type ErrorMessage = (error: unknown) => string;

const copy = {
  tr: {
    title: 'Bölgesel haber asistanları',
    intro:
      'Her asistan ortak API adresini ve anahtarını kullanır. Kaynak, bölge, yayıncı, modeller ve kurallar ayrı ayarlanır.',
    source: 'Haber sitesinin, bölümünün veya RSS akışının adresi',
    start:
      'Asistan, etkinleştirildiği saatten sonra yayımlanmış haberleri tarar. Yayın tarihi doğrulanabilen haberleri seçer.',
    add: 'Asistan ekle',
    edit: 'Düzenle',
    refresh: 'Durumu yenile',
    listEmpty: 'Henüz bölgesel haber asistanı yok.',
    name: 'Asistan adı',
    province: 'İl',
    district: 'İlçe',
    allDistricts: 'İl geneli',
    allProvinces: 'Tüm iller',
    category: 'Haber kategorisi',
    authorHint: 'Seçtiğin bölgede kayıtlı ve e-postası doğrulanmış kullanıcı adını gir.',
    cancel: 'Vazgeç',
    save: 'Asistanı kaydet',
    saved: 'Asistan kaydedildi.',
    loading: 'Asistanlar yükleniyor…',
    select: 'Seç',
    enableSelected: 'Seçilenleri etkinleştir',
    disableSelected: 'Seçilenleri pasifleştir',
    regionInvalid: 'Bu il ve ilçeyi birlikte kullanamazsın.',
    publisherRegion: 'Yayıncı hesabının kayıtlı konumu seçtiğin il veya ilçeyle eşleşmeli.',
    providerMissing:
      'Asistanı etkinleştirmek için önce Yapay zekâ ayarlarında API anahtarını kaydet.',
    activated: 'Etkinleştiği zaman',
    lastScan: 'Son tarama',
    lastPost: 'Son yayın',
    waiting: 'Etkinleştirmeden sonra yayımlanmış uygun haber bekleniyor.',
    published: 'Haber yayımlandı.',
    review_rejected: 'İncelenen haberler yayın denetiminden geçmedi.',
    unreadable: 'Asistan kaynak sitesini okuyamadı.',
    failed: 'Tarama tamamlanamadı. Durumu yenileyerek tekrar kontrol et.',
  },
  en: {
    title: 'Regional news assistants',
    intro:
      'Assistants share the API address and key. Each has its own source, area, publisher, models and rules.',
    source: 'News site, section or RSS feed URL',
    start:
      'An assistant looks for articles originally published after activation and selects those with a verifiable publication time.',
    add: 'Add assistant',
    edit: 'Edit',
    refresh: 'Refresh status',
    listEmpty: 'There are no regional news assistants yet.',
    name: 'Assistant name',
    province: 'Province',
    district: 'District',
    allDistricts: 'Entire province',
    allProvinces: 'All provinces',
    category: 'Article category',
    authorHint: 'Enter a verified account username registered in the selected area.',
    cancel: 'Cancel',
    save: 'Save assistant',
    saved: 'Assistant saved.',
    loading: 'Loading assistants…',
    select: 'Select',
    enableSelected: 'Enable selected',
    disableSelected: 'Disable selected',
    regionInvalid: 'Choose a district in the selected province.',
    publisherRegion:
      'The publisher’s registered location must match the selected province or district.',
    providerMissing: 'Save an API key in AI settings before enabling an assistant.',
    activated: 'Activated',
    lastScan: 'Last scan',
    lastPost: 'Last publication',
    waiting: 'Waiting for eligible articles published after activation.',
    published: 'Article published.',
    review_rejected: 'The articles checked did not pass the publication review.',
    unreadable: 'The assistant could not read the source site.',
    failed: 'The scan failed. Refresh the status to check again.',
  },
  de: {
    title: 'Regionale Nachrichtenassistenten',
    intro:
      'Alle Assistenten nutzen dieselbe API-Adresse und denselben Schlüssel. Quelle, Gebiet, Konto, Modelle und Regeln sind separat einstellbar.',
    source: 'Adresse der Nachrichtenseite, Rubrik oder des RSS-Feeds',
    start:
      'Der Assistent sucht Beiträge, die nach der Aktivierung veröffentlicht wurden und ein überprüfbares Veröffentlichungsdatum haben.',
    add: 'Assistent hinzufügen',
    edit: 'Bearbeiten',
    refresh: 'Status aktualisieren',
    listEmpty: 'Es gibt noch keine regionalen Nachrichtenassistenten.',
    name: 'Name des Assistenten',
    province: 'Provinz',
    district: 'Bezirk',
    allDistricts: 'Gesamte Provinz',
    allProvinces: 'Alle Provinzen',
    category: 'Artikelkategorie',
    authorHint: 'Gib einen bestätigten Benutzernamen mit Wohnort im gewählten Gebiet ein.',
    cancel: 'Abbrechen',
    save: 'Assistent speichern',
    saved: 'Assistent gespeichert.',
    loading: 'Assistenten werden geladen…',
    select: 'Auswählen',
    enableSelected: 'Auswahl aktivieren',
    disableSelected: 'Auswahl deaktivieren',
    regionInvalid: 'Wähle einen Bezirk in der ausgewählten Provinz.',
    publisherRegion: 'Der registrierte Wohnort des Kontos muss zur Provinz oder zum Bezirk passen.',
    providerMissing: 'Speichere zuerst einen API-Schlüssel in den KI-Einstellungen.',
    activated: 'Aktiviert',
    lastScan: 'Letzter Scan',
    lastPost: 'Letzte Veröffentlichung',
    waiting: 'Wartet auf geeignete Beiträge, die nach der Aktivierung veröffentlicht wurden.',
    published: 'Artikel veröffentlicht.',
    review_rejected: 'Die geprüften Beiträge haben die Veröffentlichungskontrolle nicht bestanden.',
    unreadable: 'Der Assistent konnte die Quelle nicht lesen.',
    failed: 'Der Scan ist fehlgeschlagen. Aktualisiere den Status und prüfe ihn erneut.',
  },
} as const;

export function editorialAgentError(code: string, locale: Locale) {
  const t = copy[locale];
  const messages: Record<string, string> = {
    EDITORIAL_AGENT_REGION_INVALID: t.regionInvalid,
    EDITORIAL_AGENT_PUBLISHER_REGION: t.publisherRegion,
    EDITORIAL_AGENT_PROVIDER_REQUIRED: t.providerMissing,
    EDITORIAL_AGENT_SOURCE_UNREADABLE: t.unreadable,
    EDITORIAL_AGENT_SCAN_FAILED: t.failed,
  };
  return Object.hasOwn(messages, code) ? messages[code] : undefined;
}

export function EditorialAgentsPanel({
  locale,
  provinces,
  settings,
  modelCatalog,
  request,
  errorMessage,
}: {
  locale: Locale;
  provinces: Province[];
  settings: EditorialAiSettings;
  modelCatalog?: EditorialModelCatalog | undefined;
  request: Request;
  errorMessage: ErrorMessage;
}) {
  const t = copy[locale];
  const ai = editorialSettingsCopy[locale];
  const [agents, setAgents] = useState<EditorialAgent[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [form, setForm] = useState<EditorialAgent | 'new' | null>(null);
  const [province, setProvince] = useState('');
  const [waiting, setWaiting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = editorialAgentListSchema.parse(await request('/agents'));
      setAgents(result.agents);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setLoading(false);
    }
  }, [request, errorMessage]);
  useEffect(() => {
    void load();
  }, [load]);

  async function toggle(enabled: boolean, rows: EditorialAgent[]) {
    setWaiting(true);
    setError('');
    setSaved(false);
    try {
      const result = editorialAgentListSchema.parse(
        await request('/agents/status', 'POST', {
          enabled,
          agents: rows.map(({ id, version }) => ({ id, version })),
        }),
      );
      setAgents(result.agents);
      setSelected([]);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setWaiting(false);
    }
  }

  const listed = agents.filter((agent) => !province || agent.provinceId === province);
  const checked = listed.filter((agent) => selected.includes(agent.id));
  const date = (dateTime: string) =>
    new Date(dateTime).toLocaleString(locale, {
      dateStyle: 'short',
      timeStyle: 'short',
    });
  const scanStatus = (result: string) => {
    if (result === 'waiting' || result === 'published' || result === 'review_rejected')
      return t[result];
    return errorMessage(new Error(result));
  };

  return (
    <section className={styles.aiSettings} aria-labelledby="regional-editorial-assistants">
      <h3 id="regional-editorial-assistants">{t.title}</h3>
      <p className={styles.hint}>{t.intro}</p>
      <p className={styles.hint}>{t.start}</p>
      <div className="ss-cluster">
        <button
          type="button"
          className="ss-button ss-button--primary"
          onClick={() => setForm('new')}
        >
          {t.add}
        </button>
        <button
          type="button"
          className="ss-button ss-button--secondary"
          disabled={loading || waiting}
          onClick={() => void load()}
        >
          {t.refresh}
        </button>
      </div>
      {form !== null ? (
        <AgentForm
          key={form === 'new' ? 'new' : form.id}
          current={form === 'new' ? null : form}
          locale={locale}
          settings={settings}
          modelCatalog={modelCatalog}
          provinces={provinces}
          request={request}
          errorMessage={errorMessage}
          cancel={() => setForm(null)}
          onSaved={(agent) => {
            setAgents((previous) => [...previous.filter((row) => row.id !== agent.id), agent]);
            setForm(null);
            setSaved(true);
          }}
        />
      ) : null}
      {loading ? <p role="status">{t.loading}</p> : null}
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
      {agents.length > 0 ? (
        <>
          <label className={styles.field}>
            {t.province}
            <select
              value={province}
              onChange={(event) => {
                setProvince(event.target.value);
                setSelected([]);
              }}
            >
              <option value="">{t.allProvinces}</option>
              {provinces.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          {listed.length > 0 ? (
            <div className="ss-cluster">
              <label className={styles.check}>
                <input
                  type="checkbox"
                  checked={checked.length === listed.length}
                  onChange={(event) =>
                    setSelected(event.target.checked ? listed.map(({ id }) => id) : [])
                  }
                />
                {t.select}
              </label>
              <button
                className="ss-button ss-button--secondary"
                type="button"
                disabled={waiting || !checked.length}
                onClick={() => void toggle(true, checked)}
              >
                {t.enableSelected}
              </button>
              <button
                className="ss-button ss-button--secondary"
                type="button"
                disabled={waiting || !checked.length}
                onClick={() => void toggle(false, checked)}
              >
                {t.disableSelected}
              </button>
            </div>
          ) : null}
        </>
      ) : null}
      {!loading && !listed.length ? <p className={styles.hint}>{t.listEmpty}</p> : null}
      <div className={styles.aiAgentList}>
        {listed.map((agent) => (
          <article key={agent.id} className={styles.aiSettings}>
            <div className={styles.aiSettingsHead}>
              <label className={styles.check}>
                <input
                  type="checkbox"
                  checked={selected.includes(agent.id)}
                  onChange={(event) =>
                    setSelected(
                      event.target.checked
                        ? [...selected, agent.id]
                        : selected.filter((id) => id !== agent.id),
                    )
                  }
                />
                <strong>{agent.name}</strong>
              </label>
              <span className={agent.enabled ? 'ss-tag ss-tag--brand' : 'ss-tag'}>
                {agent.enabled ? ai.enabled : ai.disabled}
              </span>
            </div>
            <p>
              {agent.provinceName}
              {agent.districtName ? ` / ${agent.districtName}` : ''} · @{agent.publisherUsername}
            </p>
            <p className={styles.hint}>{agent.sourceUrl}</p>
            {agent.activatedAt ? (
              <p className={styles.hint}>
                {t.activated} · {date(agent.activatedAt)}
              </p>
            ) : null}
            {agent.lastScanAt ? (
              <p className={styles.hint}>
                {t.lastScan} · {date(agent.lastScanAt)}
              </p>
            ) : null}
            {agent.lastPublishedAt ? (
              <p className={styles.hint}>
                {t.lastPost} · {date(agent.lastPublishedAt)}
              </p>
            ) : null}
            {agent.lastResult ? <p>{scanStatus(agent.lastResult)}</p> : null}
            <div className="ss-cluster">
              <button
                type="button"
                className="ss-button ss-button--secondary"
                disabled={waiting || loading}
                onClick={() => setForm(agent)}
              >
                {t.edit}
              </button>
              <button
                type="button"
                className="ss-button ss-button--secondary"
                disabled={waiting || loading}
                onClick={() => void toggle(!agent.enabled, [agent])}
              >
                {agent.enabled ? ai.disable : ai.enable}
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function AgentForm({
  current,
  locale,
  settings,
  modelCatalog,
  provinces,
  request,
  errorMessage,
  cancel,
  onSaved,
}: {
  current: EditorialAgent | null;
  locale: Locale;
  settings: EditorialAiSettings;
  modelCatalog: EditorialModelCatalog | undefined;
  provinces: Province[];
  request: Request;
  errorMessage: ErrorMessage;
  cancel: () => void;
  onSaved: (agent: EditorialAgent) => void;
}) {
  const t = copy[locale];
  const ai = editorialSettingsCopy[locale];
  const [province, setProvince] = useState(current?.provinceId ?? '');
  const [district, setDistrict] = useState(current?.districtId ?? '');
  const [districts, setDistricts] = useState<District[]>([]);
  const [loadingDistricts, setLoadingDistricts] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState('');
  const [districtError, setDistrictError] = useState('');
  useEffect(() => {
    if (!province) return;
    let active = true;
    setLoadingDistricts(true);
    setDistrictError('');
    void listDistricts(province)
      .then(({ districts }) => {
        if (active) setDistricts(districts);
      })
      .catch((cause) => {
        if (active) setDistrictError(errorMessage(cause));
      })
      .finally(() => {
        if (active) setLoadingDistricts(false);
      });
    return () => {
      active = false;
    };
  }, [province, errorMessage]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setWaiting(true);
    setError('');
    try {
      const value = {
        name: fields.get('name'),
        sourceUrl: fields.get('sourceUrl'),
        provinceId: province,
        districtId: district || null,
        publisherUsername: String(fields.get('publisherUsername')).trim().replace(/^@/, ''),
        category: fields.get('category'),
        textModel: fields.get('textModel'),
        imageModel: fields.get('imageModel'),
        rules: fields.get('rules'),
        ...(current ? { expectedVersion: current.version } : {}),
      };
      const result = await request(
        current ? `/agents/${current.id}` : '/agents',
        current ? 'PATCH' : 'POST',
        value,
      );
      onSaved(editorialAgentSchema.parse(result));
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setWaiting(false);
    }
  }

  return (
    <form className={styles.aiSettings} onSubmit={submit}>
      <label className={styles.field}>
        {t.name}
        <input name="name" defaultValue={current?.name} minLength={2} maxLength={100} required />
      </label>
      <label className={styles.field}>
        {t.source}
        <input
          name="sourceUrl"
          inputMode="url"
          defaultValue={current?.sourceUrl}
          maxLength={2048}
          placeholder="https://example.org/haberler"
          required
        />
      </label>
      <div className={styles.aiSettingsModels}>
        <label className={styles.field}>
          {t.province}
          <select
            value={province}
            required
            onChange={(event) => {
              setProvince(event.target.value);
              setDistrict('');
              setDistricts([]);
            }}
          >
            <option value="">—</option>
            {provinces.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          {t.district}
          <select
            value={district}
            disabled={!province || loadingDistricts || Boolean(districtError)}
            onChange={(event) => setDistrict(event.target.value)}
          >
            <option value="">{t.allDistricts}</option>
            {districts.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className={styles.field}>
        {ai.publisher}
        <input
          name="publisherUsername"
          defaultValue={current?.publisherUsername}
          minLength={2}
          maxLength={64}
          required
        />
        <span className={styles.hint}>{t.authorHint}</span>
      </label>
      <label className={styles.field}>
        {t.category}
        <select name="category" defaultValue={current?.category ?? 'news'}>
          {editorialCategories.map((category) => (
            <option key={category} value={category}>
              {editorialCategoryNames[locale][category]}
            </option>
          ))}
        </select>
      </label>
      <div className={styles.aiSettingsModels}>
        <EditorialModelField
          locale={locale}
          name="textModel"
          value={current?.textModel ?? modelCatalog?.selectedTextModel ?? settings.textModel}
          options={modelCatalog?.textModels}
        />
        <EditorialModelField
          locale={locale}
          name="imageModel"
          value={current?.imageModel ?? modelCatalog?.selectedImageModel ?? settings.imageModel}
          options={modelCatalog?.imageModels}
        />
      </div>
      <label className={styles.field}>
        {ai.rules}
        <textarea
          name="rules"
          defaultValue={current?.rules ?? settings.rules}
          maxLength={4000}
          rows={4}
        />
        <span className={styles.hint}>{ai.rulesHint}</span>
      </label>
      {error || districtError ? (
        <p className={styles.error} role="alert">
          {error || districtError}
        </p>
      ) : null}
      <div className="ss-cluster">
        <button
          type="submit"
          className="ss-button ss-button--primary"
          disabled={waiting || loadingDistricts || Boolean(districtError)}
        >
          {t.save}
        </button>
        <button
          type="button"
          className="ss-button ss-button--secondary"
          disabled={waiting}
          onClick={cancel}
        >
          {t.cancel}
        </button>
      </div>
    </form>
  );
}
