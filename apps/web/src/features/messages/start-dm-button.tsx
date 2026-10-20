'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { IconInbox } from '../../components/icons';
import { conversationPath } from '../auth/routes';
import type { Locale } from '../locale';
import { openConversation } from './dm-api';
import { useMessenger } from './messenger-dock';
import { messengerCopy } from './messenger-copy';

export function StartDmButton({
  locale,
  username,
  label,
}: {
  locale: Locale;
  username: string;
  label: string;
}) {
  const router = useRouter();
  const messenger = useMessenger();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function open() {
    if (busy) return;
    setBusy(true);
    setError(false);
    try {
      const conversation = await openConversation(username);
      if (!messenger?.open(conversation.publicId))
        router.push(conversationPath(locale, conversation.publicId));
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className="ss-button ss-button--primary ss-button--sm"
        disabled={busy}
        onClick={() => void open()}
      >
        <IconInbox size={16} />
        {label}
      </button>
      {error ? (
        <span role="alert" className="messenger-status">
          {messengerCopy[locale].error}
        </span>
      ) : null}
    </>
  );
}
