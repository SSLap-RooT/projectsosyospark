'use client';

import { POST_BODY_MAX_LENGTH, type Post } from '@sosyospark/contracts';
import { useState, type FormEvent } from 'react';
import { InlineAlert } from '../../components/ui';
import type { Locale } from '../locale';
import { updateOrganizationPost } from '../organizations/organizations-api';

const copy = {
  tr: {
    title: 'Gönderiyi düzenle',
    text: 'Gönderi metni',
    save: 'Değişiklikleri kaydet',
    cancel: 'Vazgeç',
    error: 'Gönderi kaydedilemedi. Tekrar deneyin.',
    empty: 'Metin veya en az bir görsel gerekli.',
    media: 'Gönderiye eklediğiniz görseller korunur.',
  },
  en: {
    title: 'Edit post',
    text: 'Post text',
    save: 'Save changes',
    cancel: 'Cancel',
    error: 'Could not save the post. Please try again.',
    empty: 'Text or at least one photo is required.',
    media: 'Photos already attached to this post are kept.',
  },
  de: {
    title: 'Beitrag bearbeiten',
    text: 'Beitragstext',
    save: 'Änderungen speichern',
    cancel: 'Abbrechen',
    error: 'Beitrag konnte nicht gespeichert werden. Bitte erneut versuchen.',
    empty: 'Text oder mindestens ein Foto ist erforderlich.',
    media: 'Die Fotos dieses Beitrags bleiben erhalten.',
  },
} as const;

export function BusinessPostEdit({
  locale,
  publicId,
  post,
  onSave,
  onCancel,
}: {
  locale: Locale;
  publicId: string;
  post: Post;
  onSave: (post: Post) => void;
  onCancel: () => void;
}) {
  const t = copy[locale];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const body = String(new FormData(event.currentTarget).get('body') ?? '').trim();
    if (!body && !post.media.length) {
      setError(t.empty);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      onSave(await updateOrganizationPost(publicId, post.publicId, { body: body || null }));
    } catch {
      setError(t.error);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className="ss-form biz-post-editor"
      onSubmit={(event) => void save(event)}
      aria-label={t.title}
    >
      <h2>{t.title}</h2>
      {error ? <InlineAlert>{error}</InlineAlert> : null}
      <label className="ss-label">
        {t.text}
        <textarea
          name="body"
          defaultValue={post.body ?? ''}
          maxLength={POST_BODY_MAX_LENGTH}
          rows={5}
          disabled={busy}
        />
      </label>
      {post.media.length > 0 ? <p className="ss-form__note">{t.media}</p> : null}
      <div className="ss-btn-row">
        <button type="submit" className="ss-button ss-button--primary" disabled={busy}>
          {t.save}
        </button>
        <button
          type="button"
          className="ss-button ss-button--ghost"
          onClick={onCancel}
          disabled={busy}
        >
          {t.cancel}
        </button>
      </div>
    </form>
  );
}
