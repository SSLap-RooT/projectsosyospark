'use client';

import { STORY_TEXT_MAX_LENGTH, STORY_VIDEO_MAX_SECONDS } from '@sosyospark/contracts';
import { useEffect, useState } from 'react';
import { ConfirmDialog } from '../../components/confirm-dialog';
import type { Locale, Messages } from '../locale';
import { isVideoFile } from '../uploads/upload-mime';
import styles from './story-composer.module.css';

export function StoryComposer({
  file,
  locale,
  messages,
  pending,
  error,
  onClose,
  onPublish,
}: {
  file: File;
  locale: Locale;
  messages: Messages;
  pending: boolean;
  error: string | null;
  onClose: () => void;
  onPublish: (text: string) => Promise<void>;
}) {
  const [text, setText] = useState('');
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const copy = {
    tr: {
      hint: `Fotoğraf veya en fazla ${STORY_VIDEO_MAX_SECONDS} saniyelik video paylaş. İstersen ${STORY_TEXT_MAX_LENGTH} karakterlik bir yazı ekle.`,
      label: 'Hikâye yazısı (isteğe bağlı)',
      publish: 'Hikâyeyi paylaş',
    },
    en: {
      hint: `Share a photo or a video up to ${STORY_VIDEO_MAX_SECONDS} seconds. Add an optional ${STORY_TEXT_MAX_LENGTH}-character caption.`,
      label: 'Story caption (optional)',
      publish: 'Share story',
    },
    de: {
      hint: `Teile ein Foto oder ein Video bis ${STORY_VIDEO_MAX_SECONDS} Sekunden. Ergänze optional einen Text mit ${STORY_TEXT_MAX_LENGTH} Zeichen.`,
      label: 'Story-Text (optional)',
      publish: 'Story teilen',
    },
  }[locale];
  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
      title={messages.shell.addStory}
      description={copy.hint}
      confirmLabel={copy.publish}
      cancelLabel={messages.shell.cancel}
      pending={pending}
      error={error}
      onConfirm={() => onPublish(text.trim())}
    >
      {preview ? (
        isVideoFile(file) ? (
          <video className={styles.preview} src={preview} controls playsInline preload="metadata" />
        ) : (
          <img className={styles.preview} src={preview} alt="" />
        )
      ) : null}
      <label className="ss-label">
        {copy.label}
        <textarea
          className="ss-control"
          rows={2}
          maxLength={STORY_TEXT_MAX_LENGTH}
          value={text}
          disabled={pending}
          onChange={(event) => setText(event.target.value)}
        />
        <small aria-live="polite">
          {text.length}/{STORY_TEXT_MAX_LENGTH}
        </small>
      </label>
    </ConfirmDialog>
  );
}
