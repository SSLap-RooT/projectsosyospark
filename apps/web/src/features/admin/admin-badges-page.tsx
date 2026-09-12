'use client';

import type { BadgeDefinition, BadgeRequirementType } from '@sosyospark/contracts';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  EmptyBlock,
  ForbiddenBlock,
  InlineAlert,
  Panel,
  PanelBody,
  PanelHead,
  RowSkeleton,
  StatusTag,
} from '../../components/ui';
import type { Locale } from '../locale';
import { adminLabels } from './admin-nav';
import {
  AdminApiError,
  createAdminBadge,
  fetchAdminBadges,
  updateAdminBadge,
  uploadAdminBadgeIcon,
} from './admin-api';

const requirementTypes: BadgeRequirementType[] = [
  'event_attendance_count',
  'verified_attendance_count',
  'group_created_count',
  'group_membership_count',
  'post_count',
  'campaign_participation_count',
  'campaign_redeem_count',
  'friendship_count',
];

const copy = {
  tr: {
    lead: 'Rozet adı, açıklama, görsel ve sayısal gereksinimleri buradan yönet.',
    name: 'Rozet adı',
    description: 'Açıklama',
    requirement: 'Gereksinim',
    threshold: 'Eşik',
    add: 'Rozet oluştur',
    save: 'Kaydet',
    icon: 'Görsel',
    empty: 'Henüz rozet yok.',
    error: 'İşlem tamamlanamadı.',
    active: 'Aktif',
    inactive: 'Pasif',
  },
  en: {
    lead: 'Manage badge names, descriptions, images, and numeric requirements here.',
    name: 'Badge name',
    description: 'Description',
    requirement: 'Requirement',
    threshold: 'Threshold',
    add: 'Create badge',
    save: 'Save',
    icon: 'Image',
    empty: 'No badges yet.',
    error: 'The action could not be completed.',
    active: 'Active',
    inactive: 'Inactive',
  },
  de: {
    lead: 'Verwalte Abzeichennamen, Beschreibungen, Bilder und numerische Anforderungen hier.',
    name: 'Name',
    description: 'Beschreibung',
    requirement: 'Anforderung',
    threshold: 'Schwelle',
    add: 'Abzeichen erstellen',
    save: 'Speichern',
    icon: 'Bild',
    empty: 'Noch keine Abzeichen.',
    error: 'Die Aktion konnte nicht abgeschlossen werden.',
    active: 'Aktiv',
    inactive: 'Inaktiv',
  },
} as const;

export function AdminBadgesPage({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const labels = adminLabels(locale);
  const [items, setItems] = useState<BadgeDefinition[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setItems(await fetchAdminBadges());
      setForbidden(false);
    } catch (err) {
      setItems([]);
      if (err instanceof AdminApiError && err.status === 403) setForbidden(true);
      else setError(t.error);
    }
  }, [t.error]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function run(action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await action();
      await refresh();
    } catch {
      setError(t.error);
    } finally {
      setBusy(false);
    }
  }

  if (forbidden) {
    return <ForbiddenBlock title={labels.nav.badges} description={t.lead} />;
  }

  return (
    <div className="ss-stack">
      <p className="ss-head__lead">{t.lead}</p>
      {error ? <InlineAlert>{error}</InlineAlert> : null}
      <Panel>
        <PanelHead title={t.add} />
        <PanelBody>
          <form
            className="ss-form"
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              const name = String(data.get('name') ?? '');
              const description = String(data.get('description') ?? '');
              void run(() =>
                createAdminBadge({
                  slug: String(data.get('slug') ?? ''),
                  category: 'event',
                  name: { tr: name, en: name, de: name },
                  description: { tr: description, en: description, de: description },
                  requirementType: String(data.get('requirementType')) as BadgeRequirementType,
                  requirementThreshold: Number(data.get('threshold') ?? 1),
                }),
              );
            }}
          >
            <input name="slug" required placeholder="ten_events" />
            <input name="name" required placeholder={t.name} />
            <input name="description" required placeholder={t.description} />
            <select name="requirementType" defaultValue="event_attendance_count">
              {requirementTypes.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
            <input name="threshold" type="number" min={1} defaultValue={1} />
            <button type="submit" className="ss-button ss-button--primary" disabled={busy}>
              {t.add}
            </button>
          </form>
        </PanelBody>
      </Panel>
      {items === null ? (
        <Panel>
          <RowSkeleton count={3} />
        </Panel>
      ) : items.length === 0 ? (
        <EmptyBlock title={t.empty} />
      ) : (
        items.map((badge) => (
          <Panel key={badge.publicId}>
            <PanelHead
              title={badge.name[locale]}
              description={`${badge.requirementType} ≥ ${badge.requirementThreshold}`}
            />
            <PanelBody>
              <StatusTag plain>{badge.active ? t.active : t.inactive}</StatusTag>
              {badge.iconUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={badge.iconUrl} alt="" width={48} height={48} />
              ) : null}
              <form
                className="ss-form"
                onSubmit={(event: FormEvent<HTMLFormElement>) => {
                  event.preventDefault();
                  const data = new FormData(event.currentTarget);
                  const name = String(data.get('name') ?? badge.name[locale]);
                  const description = String(data.get('description') ?? badge.description[locale]);
                  void run(() =>
                    updateAdminBadge(badge.publicId, {
                      name: { ...badge.name, [locale]: name },
                      description: { ...badge.description, [locale]: description },
                      requirementType: String(data.get('requirementType')) as BadgeRequirementType,
                      requirementThreshold: Number(
                        data.get('threshold') ?? badge.requirementThreshold,
                      ),
                      active: data.get('active') === 'on',
                    }),
                  );
                }}
              >
                <input name="name" defaultValue={badge.name[locale]} />
                <input name="description" defaultValue={badge.description[locale]} />
                <select name="requirementType" defaultValue={badge.requirementType}>
                  {requirementTypes.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
                <input
                  name="threshold"
                  type="number"
                  min={1}
                  defaultValue={badge.requirementThreshold}
                />
                <label className="ss-label">
                  <input type="checkbox" name="active" defaultChecked={badge.active} /> {t.active}
                </label>
                <button type="submit" className="ss-button ss-button--secondary" disabled={busy}>
                  {t.save}
                </button>
              </form>
              <form
                className="ss-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  const file = new FormData(event.currentTarget).get('icon');
                  if (file instanceof File && file.size > 0) {
                    void run(() => uploadAdminBadgeIcon(badge.publicId, file));
                  }
                }}
              >
                <input name="icon" type="file" accept="image/jpeg,image/png,image/webp" />
                <button type="submit" className="ss-button ss-button--secondary" disabled={busy}>
                  {t.icon}
                </button>
              </form>
            </PanelBody>
          </Panel>
        ))
      )}
    </div>
  );
}
