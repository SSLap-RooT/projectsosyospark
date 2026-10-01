'use client';

import type { BadgeDefinition } from '@sosyospark/contracts';
import { useCallback, useEffect, useState } from 'react';
import {
  EmptyBlock,
  ErrorBlock,
  ForbiddenBlock,
  InlineAlert,
  Panel,
  PanelBody,
  PanelHead,
  RetryButton,
  RowSkeleton,
  StatusTag,
} from '../../components/ui';
import { getMessages, type Locale } from '../locale';
import { adminLabels } from './admin-nav';
import { AdminApiError, fetchAdminBadges } from './admin-api';
import { AdminBadgeForm, AdminBadgeIconForm } from './admin-badge-form';
import { badgeDisplayText, badgeFormCopy, badgeGoal } from './admin-badges-copy';
import styles from './admin-badges.module.css';

export function AdminBadgesPage({ locale }: { locale: Locale }) {
  const t = badgeFormCopy[locale];
  const messages = getMessages(locale);
  const [items, setItems] = useState<BadgeDefinition[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    // Önceki hata temizlenmezse başarılı yeniden denemeden sonra da görünür kalır.
    setError(null);
    try {
      setItems(await fetchAdminBadges());
      setForbidden(false);
    } catch (err) {
      setItems([]);
      if (err instanceof AdminApiError && err.status === 403) setForbidden(true);
      else setError(t.loadError);
    }
  }, [t.loadError]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function run(action: () => Promise<unknown>, success: string) {
    if (busy) return false;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
      setNotice(success);
      await refresh();
      return true;
    } catch (err) {
      setError(badgeErrorLabel(locale, err));
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (forbidden) {
    return <ForbiddenBlock title={adminLabels(locale).nav.badges} description={t.forbidden} />;
  }

  return (
    <div className="ss-stack">
      {notice ? <InlineAlert tone="success">{notice}</InlineAlert> : null}
      <Panel aria-label={t.add}>
        <PanelHead title={t.add} description={t.createHelp} />
        <PanelBody>
          <AdminBadgeForm locale={locale} busy={busy} run={run} />
        </PanelBody>
      </Panel>
      {error ? (
        <Panel>
          <PanelBody>
            <ErrorBlock
              title={error}
              actions={<RetryButton label={messages.shell.retry} onClick={() => void refresh()} />}
            />
          </PanelBody>
        </Panel>
      ) : items === null ? (
        <Panel>
          <RowSkeleton count={3} />
        </Panel>
      ) : items.length === 0 ? (
        <EmptyBlock title={t.empty} description={t.emptyHelp} />
      ) : (
        items.map((badge) => (
          <Panel key={badge.publicId} aria-label={badgeDisplayText(badge, locale, 'name')}>
            <PanelHead
              title={badgeDisplayText(badge, locale, 'name')}
              description={badgeGoal(locale, badge.requirementType, badge.requirementThreshold)}
            />
            <PanelBody>
              <div className={styles.status}>
                {badge.iconUrl ? (
                  <img
                    src={badge.iconUrl}
                    alt=""
                    width={48}
                    height={48}
                    loading="lazy"
                    decoding="async"
                  />
                ) : null}
                <StatusTag plain>{badge.active ? t.active : t.inactive}</StatusTag>
              </div>
              <AdminBadgeForm
                key={`${badge.updatedAt}:${locale}`}
                badge={badge}
                locale={locale}
                busy={busy}
                run={run}
              />
              <AdminBadgeIconForm badge={badge} locale={locale} busy={busy} run={run} />
            </PanelBody>
          </Panel>
        ))
      )}
    </div>
  );
}

function badgeErrorLabel(locale: Locale, error: unknown): string {
  const t = badgeFormCopy[locale];
  if (!(error instanceof AdminApiError)) return t.error;
  if (error.status === 403) return t.forbidden;
  const messages: Record<string, string> = {
    BADGE_SLUG_TAKEN: t.duplicate,
    BADGE_NOT_FOUND: t.notFound,
    BADGE_ICON_EMPTY: t.chooseImage,
    BADGE_ICON_TOO_LARGE: t.largeImage,
    BADGE_ICON_UNSUPPORTED_TYPE: t.invalidImage,
    BADGE_ICON_INVALID_IMAGE: t.invalidImage,
    BADGE_ICON_CONTENT_TYPE_MISMATCH: t.invalidImage,
  };
  return messages[error.code] ?? t.error;
}
