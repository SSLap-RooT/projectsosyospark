'use client';

import type { SavedEntityType } from '@sosyospark/contracts';
import { useEffect, useState } from 'react';
import { IconBookmark } from '../../components/icons';
import type { Messages } from '../locale';
import { saveItem, unsaveItem } from './saved-api';
import { loadSavedStatus, peekSavedStatus, setSavedStatus } from './saved-status-store';

export function BookmarkButton({
  entityType,
  publicId,
  messages,
  compact = false,
}: {
  entityType: SavedEntityType;
  publicId: string;
  messages: Messages;
  compact?: boolean;
}) {
  const [saved, setSaved] = useState(() => peekSavedStatus(entityType, publicId) ?? false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void loadSavedStatus(entityType, publicId)
      .then((result) => {
        if (active) setSaved(result);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [entityType, publicId]);

  async function toggle() {
    if (busy) return;
    setBusy(true);
    const previous = saved;
    setSaved(!previous);
    try {
      const result = previous
        ? await unsaveItem(entityType, publicId)
        : await saveItem(entityType, publicId);
      setSaved(result.saved);
      setSavedStatus(entityType, publicId, result.saved);
    } catch {
      setSaved(previous);
    } finally {
      setBusy(false);
    }
  }

  const label = saved ? messages.saved.unsave : messages.saved.save;
  return (
    <button
      type="button"
      className={`ss-button ss-button--sm ${saved ? 'ss-button--secondary' : 'ss-button--ghost'} bookmark-btn${
        saved ? ' is-on' : ''
      }`}
      aria-pressed={saved}
      aria-label={label}
      disabled={busy}
      onClick={() => void toggle()}
    >
      <IconBookmark size={16} />
      {compact ? null : <span>{saved ? messages.saved.saved : messages.saved.save}</span>}
    </button>
  );
}
