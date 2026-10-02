'use client';

import type { BadgeDefinition } from '@sosyospark/contracts';
import { useCallback, useEffect, useId, useState } from 'react';
import { DetailDrawer, DetailTrigger } from '../../components/detail-drawer';
import { IconImage } from '../../components/icons';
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
  TabStrip,
} from '../../components/ui';
import { getMessages, type Locale } from '../locale';
import { adminLabels } from './admin-nav';
import { AdminApiError, fetchAdminBadges } from './admin-api';
import { AdminBadgeForm, AdminBadgeIconForm } from './admin-badge-form';
import { badgeDisplayText, badgeFormCopy, badgeGoal } from './admin-badges-copy';

/*
 * Rozet yönetimi iki işi birlikte yapıyordu: tanım düzenlemek ve görsel
 * yüklemek. Her rozetin altında iki form üst üste yığıldığı için liste
 * okunamıyordu. Sayfa sekmelere ayrıldı; her sekmede tek liste ve her kayıt
 * için tek form, yandan açılan panelde durur.
 */

type BadgeTab = 'definitions' | 'images';

export function AdminBadgesPage({ locale }: { locale: Locale }) {
  const t = badgeFormCopy[locale];
  const messages = getMessages(locale);
  const [items, setItems] = useState<BadgeDefinition[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<BadgeTab>('definitions');
  const [openId, setOpenId] = useState<string | null>(null);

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

  /**
   * Çekmece açılırken önceki işlemin bildirimi taşınmaz; aksi hâlde başka bir
   * rozetin panelinde yanlış sonuç mesajı görünürdü.
   */
  const clearFeedback = useCallback(() => {
    setError(null);
    setNotice(null);
  }, []);

  if (forbidden) {
    return <ForbiddenBlock title={adminLabels(locale).nav.badges} description={t.forbidden} />;
  }

  const open = openId !== null;
  const list = items ?? [];

  return (
    <div className="ss-stack">
      {/* Çekmece açıkken geri bildirim panelin içinde gösterilir; modal
          arkasında kalan bir uyarı erişilebilirlik ağacında görünmez. */}
      {!open && notice ? <InlineAlert tone="success">{notice}</InlineAlert> : null}
      {!open && error ? (
        <Panel>
          <PanelBody>
            <ErrorBlock
              title={error}
              actions={<RetryButton label={messages.shell.retry} onClick={() => void refresh()} />}
            />
          </PanelBody>
        </Panel>
      ) : null}
      <TabStrip
        label={adminLabels(locale).nav.badges}
        items={[
          {
            id: 'definitions',
            label: t.tabDefinitions,
            ...(items ? { count: list.length } : {}),
            active: tab === 'definitions',
            onSelect: () => {
              clearFeedback();
              setOpenId(null);
              setTab('definitions');
            },
          },
          {
            id: 'images',
            label: t.tabImages,
            ...(items ? { count: list.filter((badge) => badge.iconUrl).length } : {}),
            active: tab === 'images',
            onSelect: () => {
              clearFeedback();
              setOpenId(null);
              setTab('images');
            },
          },
        ]}
      />
      {tab === 'definitions' ? (
        <>
          <Panel aria-label={t.add}>
            <PanelHead title={t.add} description={t.createHelp} />
            <PanelBody>
              <AdminBadgeForm locale={locale} busy={busy} run={run} />
            </PanelBody>
          </Panel>
          {items === null ? (
            <Panel>
              <RowSkeleton count={3} />
            </Panel>
          ) : items.length === 0 ? (
            <EmptyBlock title={t.empty} description={t.emptyHelp} />
          ) : (
            <Panel>
              <PanelHead
                level={2}
                title={t.definitionsSection}
                description={`${items.length} ${t.badgeCount}`}
              />
              <ul className="ss-rows">
                {items.map((badge) => (
                  <li key={badge.publicId}>
                    <BadgeDrawer
                      badge={badge}
                      locale={locale}
                      busy={busy}
                      run={run}
                      mode="definitions"
                      error={error}
                      notice={notice}
                      open={openId === badge.publicId}
                      onOpenChange={setOpenId}
                      onTrigger={clearFeedback}
                    />
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </>
      ) : items === null ? (
        <Panel>
          <RowSkeleton count={3} />
        </Panel>
      ) : items.length === 0 ? (
        <EmptyBlock title={t.empty} description={t.emptyHelp} />
      ) : (
        <Panel>
          <PanelHead level={2} title={t.imagesSection} description={t.imagesHelp} />
          <ul className="ss-rows">
            {items.map((badge) => (
              <li key={badge.publicId}>
                <BadgeDrawer
                  badge={badge}
                  locale={locale}
                  busy={busy}
                  run={run}
                  mode="images"
                  error={error}
                  notice={notice}
                  open={openId === badge.publicId}
                  onOpenChange={setOpenId}
                  onTrigger={clearFeedback}
                />
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}

/**
 * Tek bir rozetin satırı ve yandan açılan paneli. `mode` panelin hangi formu
 * barındırdığını belirler: tanım düzenleme ya da görsel yükleme.
 */
function BadgeDrawer({
  badge,
  locale,
  busy,
  run,
  mode,
  error,
  notice,
  open,
  onOpenChange,
  onTrigger,
}: {
  badge: BadgeDefinition;
  locale: Locale;
  busy: boolean;
  run: (action: () => Promise<unknown>, success: string) => Promise<boolean>;
  mode: BadgeTab;
  error: string | null;
  notice: string | null;
  open: boolean;
  onOpenChange: (id: string | null) => void;
  onTrigger: () => void;
}) {
  const t = badgeFormCopy[locale];
  const formId = useId();
  const name = badgeDisplayText(badge, locale, 'name');
  const goal = badgeGoal(locale, badge.requirementType, badge.requirementThreshold);
  // Görseller sekmesinde asıl soru "bu rozetin görseli var mı?"; eksik olan
  // kayıtlar kazanma koşuluyla değil bu bilgiyle işaretlenir.
  const meta = mode === 'images' && !badge.iconUrl ? t.noIcon : goal;

  return (
    <DetailDrawer
      open={open}
      onOpenChange={(value) => {
        onTrigger();
        onOpenChange(value ? badge.publicId : null);
      }}
      wide
      title={name}
      description={goal}
      closeLabel={t.close}
      trigger={
        <DetailTrigger
          aria-label={`${t.openDetails}: ${name}`}
          onClick={() => {
            onTrigger();
          }}
        >
          <span className="adm-row-trigger__icon">
            {badge.iconUrl ? (
              <img
                src={badge.iconUrl}
                alt=""
                width={40}
                height={40}
                loading="lazy"
                decoding="async"
              />
            ) : (
              <IconImage size={18} />
            )}
          </span>
          <span className="adm-resource-row">
            <span className="adm-resource-row__title">{name}</span>
            <span className="adm-resource-row__meta">{meta}</span>
          </span>
          <StatusTag plain tone={badge.active ? 'success' : 'neutral'}>
            {badge.active ? t.active : t.inactive}
          </StatusTag>
        </DetailTrigger>
      }
      footer={
        <>
          {error ? <InlineAlert>{error}</InlineAlert> : null}
          {notice ? <InlineAlert tone="success">{notice}</InlineAlert> : null}
          <div className="ss-btn-row">
            <button
              type="submit"
              form={formId}
              className={
                mode === 'definitions'
                  ? 'ss-button ss-button--primary'
                  : 'ss-button ss-button--secondary'
              }
              disabled={busy}
            >
              {mode === 'definitions' ? (busy ? t.saving : t.save) : t.upload}
            </button>
          </div>
        </>
      }
    >
      {mode === 'definitions' ? (
        <AdminBadgeForm
          key={`${badge.updatedAt}:${locale}`}
          badge={badge}
          locale={locale}
          busy={busy}
          run={run}
          formId={formId}
          showActions={false}
        />
      ) : (
        <AdminBadgeIconForm
          badge={badge}
          locale={locale}
          busy={busy}
          run={run}
          formId={formId}
          showActions={false}
        />
      )}
    </DetailDrawer>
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
