'use client';

import { UploadGuidance } from '../uploads/upload-guidance';

import type { OrganizationMenuCategory } from '@sosyospark/contracts';
import { useState, type FormEvent } from 'react';
import { InlineAlert } from '../../components/ui';
import type { Locale } from '../locale';
import {
  createMenuItem,
  updateMenuItem,
  uploadMenuItemImage,
} from '../organizations/organizations-api';

const copy = {
  tr: {
    name: 'Ürün adı',
    description: 'Açıklama',
    price: 'Fiyat (₺)',
    image: 'Ürün görseli',
    hint: 'JPEG, PNG veya WebP; en fazla 5 MB. Görsel WebP olarak kaydedilir ve en fazla 960 piksele küçültülür.',
    save: 'Ürünü kaydet',
    cancel: 'Vazgeç',
    error: 'Ürün kaydedilemedi. Bilgileri kontrol edip tekrar deneyin.',
    imageError: 'Ürün kaydedildi, ancak görsel yüklenemedi. Bu formdan yeniden deneyebilirsiniz.',
    invalidPrice: 'Geçerli bir fiyat girin. Örnek: 125,50.',
    invalidImage: 'En fazla 5 MB boyutunda JPEG, PNG veya WebP görsel seçin.',
  },
  en: {
    name: 'Item name',
    description: 'Description',
    price: 'Price (₺)',
    image: 'Item photo',
    hint: 'JPEG, PNG or WebP; up to 5 MB. Saved as WebP and resized to at most 960 pixels.',
    save: 'Save item',
    cancel: 'Cancel',
    error: 'Could not save the item. Check the details and try again.',
    imageError: 'The item was saved, but its photo failed to upload. Retry from this form.',
    invalidPrice: 'Enter a valid price, for example 125.50.',
    invalidImage: 'Choose a JPEG, PNG or WebP image up to 5 MB.',
  },
  de: {
    name: 'Produktname',
    description: 'Beschreibung',
    price: 'Preis (₺)',
    image: 'Produktfoto',
    hint: 'JPEG, PNG oder WebP; bis 5 MB. Als WebP mit höchstens 960 Pixeln gespeichert.',
    save: 'Produkt speichern',
    cancel: 'Abbrechen',
    error: 'Produkt konnte nicht gespeichert werden. Bitte Angaben prüfen.',
    imageError: 'Produkt gespeichert, Foto nicht hochgeladen. Bitte hier erneut versuchen.',
    invalidPrice: 'Geben Sie einen gültigen Preis ein, zum Beispiel 125,50.',
    invalidImage: 'Wählen Sie ein JPEG-, PNG- oder WebP-Bild bis 5 MB.',
  },
} as const;

type Item = OrganizationMenuCategory['items'][number];

export function MenuItemForm({
  locale,
  publicId,
  category,
  item,
  onChange,
  onClose,
}: {
  locale: Locale;
  publicId: string;
  category: OrganizationMenuCategory;
  item?: Item;
  onChange: (categories: OrganizationMenuCategory[]) => void;
  onClose: () => void;
}) {
  const t = copy[locale];
  const [savedId, setSavedId] = useState(item?.publicId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const price = String(data.get('price') ?? '')
      .trim()
      .replace(',', '.');
    if (!/^\d{1,6}(?:\.\d{1,2})?$/.test(price)) {
      setError(t.invalidPrice);
      return;
    }
    const [whole = '0', fraction = ''] = price.split('.');
    const field = event.currentTarget.elements.namedItem('image');
    const file = field instanceof HTMLInputElement ? field.files?.[0] : null;
    const image = file instanceof File && file.size > 0 ? file : null;
    if (
      image &&
      (image.size > 5 * 1024 * 1024 || !['image/jpeg', 'image/png'].includes(image.type))
    ) {
      setError(t.invalidImage);
      return;
    }
    setBusy(true);
    setError(null);
    let persisted = false;
    try {
      const input = {
        name: String(data.get('name') ?? '').trim(),
        description: String(data.get('description') ?? '').trim(),
        priceKurus: Number(whole) * 100 + Number(fraction.padEnd(2, '0')),
      };
      const result = savedId
        ? { categories: await updateMenuItem(publicId, savedId, input), itemPublicId: savedId }
        : await createMenuItem(publicId, category.publicId, input);
      let next = result.categories;
      const id = result.itemPublicId;
      setSavedId(id);
      persisted = true;
      onChange(next);
      if (image) {
        next = await uploadMenuItemImage(publicId, id, image);
        onChange(next);
      }
      onClose();
    } catch {
      setError(persisted ? t.imageError : t.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="ss-form biz-menu-editor" onSubmit={(event) => void save(event)}>
      {error ? <InlineAlert>{error}</InlineAlert> : null}
      <label className="ss-label">
        {t.name}
        <input
          name="name"
          defaultValue={item?.name ?? ''}
          required
          maxLength={120}
          disabled={busy}
        />
      </label>
      <label className="ss-label">
        {t.description}
        <textarea
          name="description"
          defaultValue={item?.description ?? ''}
          maxLength={400}
          rows={3}
          disabled={busy}
        />
      </label>
      <label className="ss-label">
        {t.price}
        <input
          name="price"
          inputMode="decimal"
          required
          defaultValue={
            item
              ? `${Math.floor(item.priceKurus / 100)},${String(item.priceKurus % 100).padStart(2, '0')}`
              : ''
          }
          placeholder="0,00"
          disabled={busy}
        />
      </label>
      <label className="ss-label">
        {t.image}
        <input
          name="image"
          type="file"
          accept="image/jpeg,image/png,.jpg,.jpeg,.png"
          disabled={busy}
        />
      </label>
      <UploadGuidance kind="menu" locale={locale} />
      <div className="ss-btn-row">
        <button className="ss-button ss-button--primary" type="submit" disabled={busy}>
          {t.save}
        </button>
        <button
          className="ss-button ss-button--ghost"
          type="button"
          onClick={onClose}
          disabled={busy}
        >
          {t.cancel}
        </button>
      </div>
    </form>
  );
}
