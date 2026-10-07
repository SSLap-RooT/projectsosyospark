'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { MyShowcaseItemSummary, ShowcaseItemDetail } from '@sosyospark/contracts';
import type { DropdownMenuItem } from '@sosyospark/ui';
import {
  IconBookmark,
  IconCheck,
  IconEdit,
  IconPlus,
  IconShoppingBag,
  IconSparkle,
  IconTrash,
} from '../../components/icons';
import {
  ActionMenu,
  EmptyBlock,
  InlineAlert,
  PageContainer,
  Panel,
  RowSkeleton,
  TabStrip,
} from '../../components/ui';
import { authPath, showcaseItemPath } from '../auth/routes';
import type { Locale } from '../locale';
import type { Messages } from '../locale/messages';
import {
  archiveShowcaseItem,
  fetchMyShowcase,
  fetchShowcaseItem,
  publishShowcaseItem,
  reserveShowcaseItem,
  ShowcaseApiError,
  soldShowcaseItem,
} from './showcase-api';
import { formatPriceKurus } from './showcase-card';
import { ShowcaseItemFormModal } from './showcase-item-form-modal';

type FilterTab = 'all' | 'active' | 'reserved' | 'draft' | 'sold' | 'archived';

export function MyShowcaseManager({
  locale,
  messages,
  username = 'me',
}: {
  locale: Locale;
  messages: Messages;
  username?: string;
}) {
  const [items, setItems] = useState<MyShowcaseItemSummary[]>([]);
  const [activeCount, setActiveCount] = useState(0);
  const [maxActive, setMaxActive] = useState(10);
  const [accessState, setAccessState] = useState<'active' | 'grace' | 'expired'>('active');
  const [loading, setLoading] = useState(true);
  const [filterTab, setFilterTab] = useState<FilterTab>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [itemToEdit, setItemToEdit] = useState<ShowcaseItemDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  async function load() {
    setError(null);
    try {
      const res = await fetchMyShowcase();
      setItems(res.items);
      setActiveCount(res.activeCount);
      setMaxActive(res.maxActiveAllowed ?? 10);
      setAccessState(res.accessState);
    } catch (err: unknown) {
      if (
        err instanceof ShowcaseApiError &&
        (err.code === 'SHOWCASE_PREMIUM_REQUIRED' || err.status === 403)
      ) {
        setAccessState('expired');
      } else {
        setError(messages.showcase.loadError);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handlePublish(publicId: string) {
    setActionBusyId(publicId);
    try {
      await publishShowcaseItem(publicId);
      await load();
    } catch (err: unknown) {
      setError((err as { message?: string })?.message || messages.showcase.submitError);
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleReserve(publicId: string) {
    setActionBusyId(publicId);
    try {
      await reserveShowcaseItem(publicId);
      await load();
    } catch (err: unknown) {
      setError((err as { message?: string })?.message || messages.showcase.submitError);
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleSold(publicId: string) {
    setActionBusyId(publicId);
    try {
      await soldShowcaseItem(publicId);
      await load();
    } catch (err: unknown) {
      setError((err as { message?: string })?.message || messages.showcase.submitError);
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleArchive(publicId: string) {
    setActionBusyId(publicId);
    try {
      await archiveShowcaseItem(publicId);
      await load();
    } catch (err: unknown) {
      setError((err as { message?: string })?.message || messages.showcase.submitError);
    } finally {
      setActionBusyId(null);
    }
  }

  async function openEditModal(publicId: string) {
    try {
      const detail = await fetchShowcaseItem(publicId);
      setItemToEdit(detail);
      setModalOpen(true);
    } catch {
      setError(messages.showcase.loadError);
    }
  }

  const isFull = activeCount >= maxActive;
  const isExpired = accessState === 'expired';
  const isGrace = accessState === 'grace';

  const tabCounts = {
    all: items.length,
    active: items.filter((i) => i.status === 'active').length,
    reserved: items.filter((i) => i.status === 'reserved').length,
    draft: items.filter((i) => i.status === 'draft').length,
    sold: items.filter((i) => i.status === 'sold').length,
    archived: items.filter((i) => i.status === 'archived').length,
  };

  const filterTabs: { id: FilterTab; label: string; count: number }[] = [
    {
      id: 'all',
      label: locale === 'tr' ? 'Tümü' : locale === 'de' ? 'Alle' : 'All',
      count: tabCounts.all,
    },
    {
      id: 'active',
      label: locale === 'tr' ? 'Yayında' : messages.showcase.statusActive,
      count: tabCounts.active,
    },
    {
      id: 'reserved',
      label: messages.showcase.statusReserved,
      count: tabCounts.reserved,
    },
    {
      id: 'draft',
      label: messages.showcase.statusDraft,
      count: tabCounts.draft,
    },
    {
      id: 'sold',
      label: messages.showcase.statusSold,
      count: tabCounts.sold,
    },
    {
      id: 'archived',
      label: locale === 'tr' ? 'Arşiv' : messages.showcase.statusArchived,
      count: tabCounts.archived,
    },
  ];

  const filteredItems = items.filter((item) => {
    if (filterTab === 'all') return true;
    return item.status === filterTab;
  });

  function getStatusLabel(status: MyShowcaseItemSummary['status']) {
    switch (status) {
      case 'active':
        return locale === 'tr' ? 'Yayında' : messages.showcase.statusActive;
      case 'reserved':
        return messages.showcase.statusReserved;
      case 'sold':
        return messages.showcase.statusSold;
      case 'draft':
        return messages.showcase.statusDraft;
      case 'archived':
        return locale === 'tr' ? 'Arşiv' : messages.showcase.statusArchived;
      default:
        return '';
    }
  }

  function getActionMenuItems(item: MyShowcaseItemSummary): DropdownMenuItem[] {
    const menuItems: DropdownMenuItem[] = [];
    const isBusy = actionBusyId === item.publicId;

    if (item.status === 'active') {
      menuItems.push({
        key: 'reserve',
        label: (
          <span className="ss-cluster ss-cluster--tight">
            <IconBookmark size={15} />
            {messages.showcase.reserveAction}
          </span>
        ),
        disabled: isBusy || isExpired || isGrace,
        onSelect: () => handleReserve(item.publicId),
      });
      menuItems.push({
        key: 'sold',
        label: (
          <span className="ss-cluster ss-cluster--tight">
            <IconCheck size={15} />
            {messages.showcase.soldAction}
          </span>
        ),
        disabled: isBusy,
        onSelect: () => handleSold(item.publicId),
      });
    } else if (item.status === 'reserved') {
      menuItems.push({
        key: 'unreserve',
        label: (
          <span className="ss-cluster ss-cluster--tight">
            <IconSparkle size={15} />
            {locale === 'tr' ? 'Rezerveyi Kaldır (Yayına Al)' : messages.showcase.publishAction}
          </span>
        ),
        disabled: isBusy || isExpired || isGrace,
        onSelect: () => handlePublish(item.publicId),
      });
      menuItems.push({
        key: 'sold',
        label: (
          <span className="ss-cluster ss-cluster--tight">
            <IconCheck size={15} />
            {messages.showcase.soldAction}
          </span>
        ),
        disabled: isBusy,
        onSelect: () => handleSold(item.publicId),
      });
    }

    if (item.status === 'draft' || item.status === 'archived') {
      if (!isExpired && !isGrace) {
        menuItems.push({
          key: 'edit',
          label: (
            <span className="ss-cluster ss-cluster--tight">
              <IconEdit size={15} />
              {messages.showcase.editAction}
            </span>
          ),
          disabled: isBusy,
          onSelect: () => void openEditModal(item.publicId),
        });
      }
    }

    if (item.status !== 'archived') {
      menuItems.push({
        key: 'archive',
        label: (
          <span className="ss-cluster ss-cluster--tight">
            <IconTrash size={15} />
            {messages.showcase.archiveAction}
          </span>
        ),
        disabled: isBusy,
        danger: true,
        onSelect: () => handleArchive(item.publicId),
      });
    }

    return menuItems;
  }

  if (loading) {
    return (
      <PageContainer>
        <Panel>
          <RowSkeleton count={4} />
        </Panel>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      {/* Header & Quota */}
      <header className="showcase-manage-header">
        <div className="showcase-manage-header__info">
          <h1 className="showcase-manage-header__title">{messages.showcase.myShowcase}</h1>
          <div className="showcase-manage-header__quota">
            <span className={`showcase-manage-header__quota-text ${isFull ? 'is-full' : ''}`}>
              {activeCount} / {maxActive} aktif ürün
            </span>
            <div className="showcase-manage-header__quota-track" aria-hidden="true">
              <div
                className={`showcase-manage-header__quota-bar ${isFull ? 'is-full' : ''}`}
                style={{ width: `${Math.min(100, (activeCount / maxActive) * 100)}%` }}
              />
            </div>
          </div>
        </div>

        <div className="showcase-manage-header__actions">
          <button
            type="button"
            className="ss-button ss-button--primary"
            onClick={() => {
              setItemToEdit(null);
              setModalOpen(true);
            }}
            disabled={isExpired || isGrace || isFull}
          >
            <IconPlus size={18} />
            <span>{messages.showcase.createTitle}</span>
          </button>
        </div>
      </header>

      {error ? <InlineAlert>{error}</InlineAlert> : null}

      {/* Grace period banner */}
      {isGrace ? (
        <div
          className="showcase-chat-banner showcase-chat-banner--warning"
          style={{ margin: '0 0 1.25rem' }}
        >
          {messages.showcase.premiumGraceBanner}
        </div>
      ) : null}

      {/* Premium Expired banner */}
      {isExpired ? (
        <div
          className="showcase-chat-banner showcase-chat-banner--warning"
          style={{
            margin: '0 0 1.25rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span>{messages.showcase.premiumRequiredDescription}</span>
          <Link
            className="ss-button ss-button--primary ss-button--sm"
            href={authPath(locale, 'premium')}
          >
            <IconSparkle size={14} />
            Premium’a Geç
          </Link>
        </div>
      ) : null}

      {/* Filter Navigation */}
      <div className="showcase-manage-nav">
        <TabStrip
          label={messages.showcase.tabShowcase}
          items={filterTabs.map((tab) => ({
            id: tab.id,
            label: tab.label,
            ...(tab.count > 0 ? { count: tab.count } : {}),
            active: filterTab === tab.id,
            onSelect: () => setFilterTab(tab.id),
          }))}
        />
      </div>

      {/* Items List */}
      {isExpired && items.length === 0 ? (
        <EmptyBlock
          icon={<IconShoppingBag size={28} />}
          title={messages.showcase.premiumRequiredTitle}
          description={messages.showcase.premiumRequiredDescription}
          actions={
            <Link
              className="ss-button ss-button--primary ss-button--sm"
              href={authPath(locale, 'premium')}
            >
              <IconSparkle size={16} />
              Premium’a Geç
            </Link>
          }
        />
      ) : filteredItems.length === 0 ? (
        <EmptyBlock
          icon={<IconShoppingBag size={28} />}
          title={messages.showcase.emptyTitle}
          description={messages.showcase.emptyDescription}
        />
      ) : (
        <div className="showcase-manage-list">
          {filteredItems.map((item) => {
            const isBusy = actionBusyId === item.publicId;
            const menuItems = getActionMenuItems(item);

            return (
              <div key={item.publicId} className="showcase-manage-item">
                {/* Cover Thumbnail */}
                <Link
                  href={showcaseItemPath(locale, username, item.publicId)}
                  className="showcase-manage-item__thumb"
                  aria-label={item.title}
                >
                  {item.coverImageUrl ? (
                    <img
                      src={item.coverImageUrl}
                      alt={item.title}
                      className="showcase-manage-item__img"
                      loading="lazy"
                    />
                  ) : (
                    <IconShoppingBag size={28} />
                  )}
                </Link>

                {/* Details */}
                <div className="showcase-manage-item__content">
                  <div className="showcase-manage-item__top">
                    <Link
                      href={showcaseItemPath(locale, username, item.publicId)}
                      className="showcase-manage-item__title"
                    >
                      {item.title}
                    </Link>
                    <span
                      className={`showcase-card__status-badge showcase-card__status-badge--${item.status}`}
                    >
                      {getStatusLabel(item.status)}
                    </span>
                  </div>

                  <div className="showcase-manage-item__meta">
                    <span className="showcase-manage-item__price">
                      {formatPriceKurus(item.priceKurus)}
                    </span>
                    <span className="showcase-manage-item__badge">
                      {item.itemType === 'second_hand'
                        ? messages.showcase.itemTypeSecondHand
                        : messages.showcase.itemTypeHandmade}
                    </span>
                    <span className="showcase-manage-item__badge">• {item.imageCount} Görsel</span>
                  </div>
                </div>

                {/* Compact Actions */}
                <div className="showcase-manage-item__actions">
                  {/* Primary context action */}
                  {item.status === 'draft' || item.status === 'archived' ? (
                    <button
                      type="button"
                      className="ss-button ss-button--primary ss-button--sm"
                      onClick={() => handlePublish(item.publicId)}
                      disabled={isBusy || isFull || isExpired || isGrace}
                    >
                      <IconSparkle size={14} />
                      <span>{messages.showcase.publishAction}</span>
                    </button>
                  ) : item.status === 'active' || item.status === 'reserved' ? (
                    <button
                      type="button"
                      className="ss-button ss-button--secondary ss-button--sm"
                      onClick={() => void openEditModal(item.publicId)}
                      disabled={isBusy || isExpired || isGrace}
                    >
                      <IconEdit size={14} />
                      <span>{messages.showcase.editAction}</span>
                    </button>
                  ) : item.status === 'sold' ? (
                    <button
                      type="button"
                      className="ss-button ss-button--ghost ss-button--sm"
                      onClick={() => handleArchive(item.publicId)}
                      disabled={isBusy}
                    >
                      <IconTrash size={14} />
                      <span>{messages.showcase.archiveAction}</span>
                    </button>
                  ) : null}

                  {/* Overflow Action Menu */}
                  {menuItems.length > 0 ? (
                    <ActionMenu
                      label={messages.shell?.more ?? 'İşlemler'}
                      items={menuItems}
                      align="end"
                    />
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Item Form Modal */}
      {modalOpen ? (
        <ShowcaseItemFormModal
          locale={locale}
          messages={messages}
          itemToEdit={itemToEdit}
          onClose={() => {
            setModalOpen(false);
            setItemToEdit(null);
          }}
          onSaved={() => {
            setModalOpen(false);
            setItemToEdit(null);
            void load();
          }}
        />
      ) : null}
    </PageContainer>
  );
}
