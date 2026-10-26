'use client';

import { UploadGuidance } from '../uploads/upload-guidance';

import { useEffect, useRef, useState } from 'react';
import { Dialog } from '@sosyospark/ui';
import { kurusToTl, tlToKurus } from '../finance/finance-api';
import type {
  CreateShowcaseItemRequest,
  ShowcaseDeliveryMethod,
  ShowcaseItemDetail,
  ShowcaseItemType,
  UpdateShowcaseItemRequest,
} from '@sosyospark/contracts';
import { IconClose, IconPlus } from '../../components/icons';
import { InlineAlert } from '../../components/ui';
import type { Messages } from '../locale/messages';
import type { Locale } from '../locale';
import {
  createShowcaseItem,
  deleteShowcaseImage,
  ShowcaseApiError,
  updateShowcaseItem,
  uploadShowcaseImage,
} from './showcase-api';

interface UploadedImg {
  id: string;
  url: string;
}

export function ShowcaseItemFormModal({
  locale,
  messages,
  itemToEdit,
  onClose,
  onSaved,
}: {
  locale: Locale;
  messages: Messages;
  itemToEdit?: ShowcaseItemDetail | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEditing = !!itemToEdit;
  const returnFocus = useRef<HTMLElement | null>(
    typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null,
  );
  const [title, setTitle] = useState(itemToEdit?.title ?? '');
  const [description, setDescription] = useState(itemToEdit?.description ?? '');
  const [priceLira, setPriceLira] = useState(
    itemToEdit ? kurusToTl(itemToEdit.priceKurus).replace(' TL', '') : '',
  );
  const [itemType, setItemType] = useState<ShowcaseItemType>(itemToEdit?.itemType ?? 'second_hand');
  const [deliveryMethod, setDeliveryMethod] = useState<ShowcaseDeliveryMethod>(
    itemToEdit?.deliveryMethod ?? 'in_person',
  );

  const [images, setImages] = useState<UploadedImg[]>(
    itemToEdit?.images.map((img) => ({ id: img.id, url: img.imageUrl })) ?? [],
  );
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [pendingPreviews, setPendingPreviews] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const urls = pendingFiles.map((file) => URL.createObjectURL(file));
    setPendingPreviews(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [pendingFiles]);

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;

    const totalCount = images.length + pendingFiles.length + files.length;
    if (totalCount > 5) {
      setError(messages.showcase.imageLimitError);
      return;
    }

    const newFiles = [...pendingFiles, ...files].slice(0, 5 - images.length);
    setPendingFiles(newFiles);

    setError(null);
  }

  function removePendingFile(index: number) {
    const nextFiles = pendingFiles.filter((_, i) => i !== index);
    setPendingFiles(nextFiles);
  }

  async function handleDeleteExistingImage(imageId: string) {
    if (!itemToEdit || busy) return;
    setBusy(true);
    setError(null);
    try {
      await deleteShowcaseImage(itemToEdit.publicId, imageId);
      setImages((prev) => prev.filter((img) => img.id !== imageId));
    } catch {
      setError(messages.showcase.submitError);
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;

    const priceKurus = tlToKurus(priceLira);
    if (!priceKurus || priceKurus === '0') {
      setError(messages.showcase.priceRequired);
      return;
    }

    setBusy(true);
    setError(null);

    try {
      let publicId = itemToEdit?.publicId;

      if (isEditing && publicId) {
        const updateInput: UpdateShowcaseItemRequest = {
          title: title.trim(),
          description: description.trim(),
          priceKurus,
          itemType,
          deliveryMethod,
        };
        await updateShowcaseItem(publicId, updateInput);
      } else {
        const createInput: CreateShowcaseItemRequest = {
          title: title.trim(),
          description: description.trim(),
          priceKurus,
          itemType,
          deliveryMethod,
        };
        const created = await createShowcaseItem(createInput);
        publicId = created.publicId;
      }

      // Upload pending files if any
      if (publicId && pendingFiles.length > 0) {
        for (const file of pendingFiles) {
          await uploadShowcaseImage(publicId, file);
        }
      }

      onSaved();
    } catch (err) {
      if (err instanceof ShowcaseApiError) {
        if (err.code === 'SHOWCASE_PROHIBITED_CONTENT') {
          setError(messages.showcase.prohibitedContentError);
        } else if (err.code === 'SHOWCASE_QUOTA_EXCEEDED') {
          setError(messages.showcase.quotaFull);
        } else if (err.code === 'SHOWCASE_PREMIUM_REQUIRED') {
          setError(messages.showcase.premiumRequiredDescription);
        } else if (err.code === 'SHOWCASE_IMAGE_LIMIT') {
          setError(messages.showcase.imageLimitError);
        } else {
          setError(err.message || messages.showcase.submitError);
        }
      } else {
        setError(messages.showcase.submitError);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
      title={isEditing ? messages.showcase.editTitle : messages.showcase.createTitle}
      description={
        locale === 'tr'
          ? 'Ürün bilgilerini, fiyatını ve görsellerini ekle.'
          : locale === 'en'
            ? 'Add the item details, price and photos.'
            : 'Ergänze Produktdetails, Preis und Fotos.'
      }
      closeLabel={messages.shell.close}
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        if (returnFocus.current?.isConnected) returnFocus.current.focus();
      }}
      className="showcase-editor"
    >
      <form className="ss-form" onSubmit={handleSubmit}>
        <fieldset
          disabled={busy}
          className="ss-fieldset showcase-editor__body"
          style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}
        >
          {error ? <InlineAlert>{error}</InlineAlert> : null}

          {/* Title */}
          <div className="ss-field">
            <label htmlFor="item-title" className="ss-label">
              {messages.showcase.formTitleLabel}
            </label>
            <input
              id="item-title"
              className="ss-input"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={messages.showcase.formTitlePlaceholder}
              minLength={3}
              maxLength={120}
              required
            />
          </div>

          {/* Price */}
          <div className="ss-field">
            <label htmlFor="item-price" className="ss-label">
              {messages.showcase.formPriceLabel}
            </label>
            <input
              id="item-price"
              className="ss-input"
              type="text"
              inputMode="decimal"
              value={priceLira}
              onChange={(e) => setPriceLira(e.target.value)}
              placeholder={messages.showcase.formPricePlaceholder}
              required
            />
          </div>

          {/* Item Type & Delivery Method */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.875rem' }}>
            <div className="ss-field">
              <label htmlFor="item-type" className="ss-label">
                {messages.showcase.formItemTypeLabel}
              </label>
              <select
                id="item-type"
                className="ss-select"
                value={itemType}
                onChange={(e) => setItemType(e.target.value as ShowcaseItemType)}
              >
                <option value="second_hand">{messages.showcase.itemTypeSecondHand}</option>
                <option value="handmade">{messages.showcase.itemTypeHandmade}</option>
              </select>
            </div>

            <div className="ss-field">
              <label htmlFor="item-delivery" className="ss-label">
                {messages.showcase.formDeliveryMethodLabel}
              </label>
              <select
                id="item-delivery"
                className="ss-select"
                value={deliveryMethod}
                onChange={(e) => setDeliveryMethod(e.target.value as ShowcaseDeliveryMethod)}
              >
                <option value="in_person">{messages.showcase.deliveryHandDelivery}</option>
                <option value="shipping">{messages.showcase.deliveryShipping}</option>
              </select>
            </div>
          </div>

          {/* Description */}
          <div className="ss-field">
            <label htmlFor="item-desc" className="ss-label">
              {messages.showcase.formDescriptionLabel}
            </label>
            <textarea
              id="item-desc"
              className="ss-textarea"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={messages.showcase.formDescriptionPlaceholder}
              minLength={10}
              maxLength={2000}
              required
            />
          </div>

          {/* Image Upload Gallery */}
          <div className="ss-field">
            <label className="ss-label">{messages.showcase.imagesLabel}</label>
            <p
              style={{
                fontSize: '0.8rem',
                color: 'var(--ss-color-text-secondary)',
                margin: '0 0 0.5rem',
              }}
            >
              {messages.showcase.imagesHint}
            </p>

            <div
              className="showcase-editor__images"
              style={{ display: 'flex', flexWrap: 'wrap', gap: '0.625rem', alignItems: 'center' }}
            >
              {/* Existing Images */}
              {images.map((img) => (
                <div
                  key={img.id}
                  style={{
                    position: 'relative',
                    width: '72px',
                    height: '72px',
                    borderRadius: 'var(--ss-radius-md)',
                    overflow: 'hidden',
                    border: '1px solid var(--ss-color-border-subtle)',
                  }}
                >
                  <img
                    src={img.url}
                    alt=""
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                  <button
                    type="button"
                    onClick={() => handleDeleteExistingImage(img.id)}
                    style={{
                      position: 'absolute',
                      top: '2px',
                      right: '2px',
                      background: 'rgba(0,0,0,0.65)',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '50%',
                      width: '20px',
                      height: '20px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                    }}
                    aria-label="Görseli sil"
                  >
                    <IconClose size={12} />
                  </button>
                </div>
              ))}

              {/* Pending Previews */}
              {pendingPreviews.map((url, idx) => (
                <div
                  key={url}
                  style={{
                    position: 'relative',
                    width: '72px',
                    height: '72px',
                    borderRadius: 'var(--ss-radius-md)',
                    overflow: 'hidden',
                    border: '2px dashed var(--ss-color-brand)',
                  }}
                >
                  <img
                    src={url}
                    alt=""
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                  <button
                    type="button"
                    onClick={() => removePendingFile(idx)}
                    style={{
                      position: 'absolute',
                      top: '2px',
                      right: '2px',
                      background: 'rgba(0,0,0,0.65)',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '50%',
                      width: '20px',
                      height: '20px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                    }}
                    aria-label="Görseli kaldır"
                  >
                    <IconClose size={12} />
                  </button>
                </div>
              ))}

              {/* Upload Button */}
              {images.length + pendingFiles.length < 5 ? (
                <label
                  style={{
                    width: '72px',
                    height: '72px',
                    borderRadius: 'var(--ss-radius-md)',
                    border: '2px dashed var(--ss-color-border-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    color: 'var(--ss-color-text-secondary)',
                    fontSize: '0.75rem',
                    gap: '0.25rem',
                  }}
                >
                  <IconPlus size={20} />
                  <span>Ekle</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,.jpg,.jpeg,.png"
                    multiple
                    onChange={handleFileSelect}
                    style={{
                      position: 'absolute',
                      inset: 0,
                      width: '100%',
                      height: '100%',
                      opacity: 0,
                      cursor: 'pointer',
                    }}
                  />
                </label>
              ) : null}
            </div>
            <UploadGuidance kind="showcase" locale={locale} />
          </div>
        </fieldset>

        <div
          className="showcase-editor__actions"
          style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}
        >
          <button
            type="button"
            className="ss-button ss-button--secondary"
            onClick={onClose}
            disabled={busy}
          >
            {messages.shell.cancel}
          </button>
          <button
            type="submit"
            className="ss-button ss-button--primary"
            disabled={busy || !title.trim() || !description.trim() || !priceLira}
          >
            {busy ? messages.shell.saving : messages.shell.save}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
