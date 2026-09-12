'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { IconInbox } from '../../components/icons';
import { conversationPath } from '../auth/routes';
import type { Locale } from '../locale';
import { openConversation } from './dm-api';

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
  const [busy, setBusy] = useState(false);

  async function open() {
    if (busy) return;
    setBusy(true);
    try {
      const conversation = await openConversation(username);
      router.push(conversationPath(locale, conversation.publicId));
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      className="ss-button ss-button--primary ss-button--sm"
      disabled={busy}
      onClick={() => void open()}
    >
      <IconInbox size={16} />
      {label}
    </button>
  );
}
