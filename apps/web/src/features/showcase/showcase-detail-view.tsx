'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ShowcaseItemDetail } from '@sosyospark/contracts';
import {
  IconArrowLeft,
  IconClose,
  IconMapPin,
  IconSend,
  IconShoppingBag,
  IconSparkle,
} from '../../components/icons';
import { InlineAlert, PageContainer, Panel, PanelBody, PanelHead } from '../../components/ui';
import { myShowcasePath, publicUserPath, showcaseConversationsPath } from '../auth/routes';
import type { Locale } from '../locale';
import type { Messages } from '../locale/messages';
import { createShowcaseConversation, ShowcaseApiError } from './showcase-api';
import { formatPriceKurus } from './showcase-card';

export function ShowcaseDetailView({
  locale,
  messages,
  item: initialItem,
  username,
}: {
  locale: Locale;
  messages: Messages;
  item: ShowcaseItemDetail;
  username: string;
}) {
  const router = useRouter();
  const [item] = useState<ShowcaseItemDetail>(initialItem);
  const [selectedImgIndex, setSelectedImgIndex] = useState(0);
  const [msgDialogOpen, setMsgDialogOpen] = useState(false);
  const [messageBody, setMessageBody] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const images = item.images.length > 0 ? item.images : [];
  const currentImg = images[selectedImgIndex]?.imageUrl || item.images[0]?.imageUrl || null;

  const statusLabel =
    item.status === 'active'
      ? messages.showcase.statusActive
      : item.status === 'reserved'
        ? messages.showcase.statusReserved
        : item.status === 'sold'
          ? messages.showcase.statusSold
          : item.status === 'draft'
            ? messages.showcase.statusDraft
            : messages.showcase.statusArchived;

  const itemTypeLabel =
    item.itemType === 'second_hand'
      ? messages.showcase.itemTypeSecondHand
      : messages.showcase.itemTypeHandmade;

  const deliveryLabel =
    item.deliveryMethod === 'in_person'
      ? messages.showcase.deliveryHandDelivery
      : item.deliveryMethod === 'shipping'
        ? messages.showcase.deliveryShipping
        : messages.showcase.deliveryHandDelivery;

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!messageBody.trim() || sendingMsg) return;
    setSendingMsg(true);
    setError(null);
    try {
      const res = await createShowcaseConversation({
        itemPublicId: item.publicId,
        initialMessage: messageBody.trim(),
      });
      setMsgDialogOpen(false);
      router.push(showcaseConversationsPath(locale, res.conversation.publicId));
    } catch (err) {
      if (err instanceof ShowcaseApiError) {
        if (err.code === 'SHOWCASE_PROHIBITED_CONTENT') {
          setError(messages.showcase.prohibitedContentError);
        } else if (err.code === 'CHAT_COOLDOWN') {
          setError(messages.showcase.submitError);
        } else {
          setError(err.message || messages.showcase.submitError);
        }
      } else {
        setError(messages.showcase.submitError);
      }
    } finally {
      setSendingMsg(false);
    }
  }

  return (
    <PageContainer>
      <div style={{ marginBottom: '1rem' }}>
        <Link
          className="ss-button ss-button--ghost ss-button--sm showcase-detail__back"
          href={publicUserPath(locale, username)}
        >
          <IconArrowLeft size={16} />
          {item.owner.displayName} (@{username})
        </Link>
      </div>

      {error ? <InlineAlert>{error}</InlineAlert> : null}

      <div className="showcase-detail">
        {/* Left: Gallery & Description */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div className="showcase-gallery">
            <div className="showcase-gallery__main">
              {currentImg ? (
                <img className="showcase-gallery__main-img" src={currentImg} alt={item.title} />
              ) : (
                <div className="showcase-card__placeholder">
                  <IconShoppingBag size={48} />
                </div>
              )}
            </div>

            {images.length > 1 ? (
              <div className="showcase-gallery__thumbs">
                {images.map((img, idx) => (
                  <button
                    key={img.id}
                    type="button"
                    className={`showcase-gallery__thumb-btn ${
                      selectedImgIndex === idx ? 'showcase-gallery__thumb-btn--active' : ''
                    }`}
                    onClick={() => setSelectedImgIndex(idx)}
                    aria-label={`Görsel ${idx + 1}`}
                  >
                    <img className="showcase-gallery__thumb-img" src={img.imageUrl} alt="" />
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <Panel>
            <PanelHead title={messages.showcase.productDetails} />
            <PanelBody>
              <p style={{ whiteSpace: 'pre-line', lineHeight: 1.6, fontSize: '0.95rem' }}>
                {item.description}
              </p>
            </PanelBody>
          </Panel>
        </div>

        {/* Right: Info Panel & Actions */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div className="showcase-info-panel">
            <div className="showcase-info__summary">
              <div className="showcase-info__price">{formatPriceKurus(item.priceKurus)}</div>
              <span
                className={`showcase-card__status-badge showcase-card__status-badge--${item.status}`}
              >
                {statusLabel}
              </span>
            </div>

            <h1 className="showcase-info__title">{item.title}</h1>
            <p>Son güncelleme · {new Date(item.updatedAt).toLocaleString(locale)}</p>

            <div className="showcase-info__tags">
              <span className="showcase-info__tag">
                <IconSparkle size={14} />
                {itemTypeLabel}
              </span>
              <span className="showcase-info__tag">{deliveryLabel}</span>
              {item.location ? (
                <span className="showcase-info__tag">
                  <IconMapPin size={14} />
                  {item.location.districtName}, {item.location.provinceName}
                </span>
              ) : null}
            </div>

            {/* Seller Info Card */}
            <div style={{ marginTop: '0.5rem' }}>
              <span
                style={{
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  color: 'var(--ss-color-text-secondary)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                }}
              >
                {messages.showcase.sellerTitle}
              </span>
              <Link
                className="showcase-seller-card"
                href={publicUserPath(locale, item.owner.username)}
              >
                {item.owner.avatarUrl ? (
                  <img className="showcase-seller-card__avatar" src={item.owner.avatarUrl} alt="" />
                ) : (
                  <div
                    className="showcase-seller-card__avatar"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background: 'var(--ss-color-bg-subtle)',
                      fontWeight: 600,
                    }}
                  >
                    {item.owner.avatarInitials}
                  </div>
                )}
                <div className="showcase-seller-card__info">
                  <span className="showcase-seller-card__name">{item.owner.displayName}</span>
                  <span className="showcase-seller-card__sub">@{item.owner.username}</span>
                </div>
              </Link>
            </div>

            {/* Actions */}
            <div
              style={{
                marginTop: '0.5rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.625rem',
              }}
            >
              {item.isOwner ? (
                <Link className="ss-button ss-button--secondary" href={myShowcasePath(locale)}>
                  {messages.showcase.myShowcase}
                </Link>
              ) : item.conversationPublicId ? (
                <Link
                  className="ss-button ss-button--primary"
                  href={showcaseConversationsPath(locale, item.conversationPublicId)}
                >
                  <IconSend size={16} />
                  {messages.showcase.messagesTitle}
                </Link>
              ) : item.canMessage ? (
                <button
                  type="button"
                  className="ss-button ss-button--primary"
                  onClick={() => setMsgDialogOpen(true)}
                >
                  <IconSend size={16} />
                  {messages.showcase.contactSeller}
                </button>
              ) : item.status === 'reserved' ? (
                <div className="showcase-chat-banner showcase-chat-banner--warning">
                  {messages.showcase.conversationReservedBanner}
                </div>
              ) : item.status === 'sold' ? (
                <div className="showcase-chat-banner showcase-chat-banner--info">
                  {messages.showcase.conversationClosedBanner}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      {/* Message Modal */}
      {msgDialogOpen ? (
        <div className="ss-modal-overlay">
          <div className="ss-modal" style={{ maxWidth: '480px' }}>
            <div className="ss-modal__head">
              <h2 className="ss-modal__title">{messages.showcase.contactSeller}</h2>
              <button
                type="button"
                className="ss-button ss-button--ghost ss-button--icon"
                onClick={() => setMsgDialogOpen(false)}
                aria-label="Kapat"
              >
                <IconClose size={20} />
              </button>
            </div>

            <form onSubmit={handleSendMessage}>
              <div
                className="ss-modal__body"
                style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.75rem',
                    padding: '0.5rem',
                    background: 'var(--ss-color-bg-subtle)',
                    borderRadius: 'var(--ss-radius-md)',
                  }}
                >
                  {item.images[0]?.imageUrl ? (
                    <img
                      src={item.images[0].imageUrl}
                      alt=""
                      style={{
                        width: '40px',
                        height: '40px',
                        objectFit: 'cover',
                        borderRadius: 'var(--ss-radius-sm)',
                      }}
                    />
                  ) : null}
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{item.title}</div>
                    <div
                      style={{
                        color: 'var(--ss-color-brand)',
                        fontWeight: 700,
                        fontSize: '0.85rem',
                      }}
                    >
                      {formatPriceKurus(item.priceKurus)}
                    </div>
                  </div>
                </div>

                <div className="ss-field">
                  <label htmlFor="initial-msg" className="ss-label">
                    {messages.showcase.messagePlaceholder}
                  </label>
                  <textarea
                    id="initial-msg"
                    className="ss-textarea"
                    rows={4}
                    value={messageBody}
                    onChange={(e) => setMessageBody(e.target.value)}
                    placeholder="Merhaba, ürün hala satılık mı? ..."
                    required
                    maxLength={2000}
                  />
                </div>
              </div>

              <div
                className="ss-modal__foot"
                style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}
              >
                <button
                  type="button"
                  className="ss-button ss-button--secondary"
                  onClick={() => setMsgDialogOpen(false)}
                >
                  İptal
                </button>
                <button
                  type="submit"
                  className="ss-button ss-button--primary"
                  disabled={!messageBody.trim() || sendingMsg}
                >
                  <IconSend size={16} />
                  {sendingMsg ? 'Gönderiliyor…' : messages.showcase.sendMessage}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </PageContainer>
  );
}
