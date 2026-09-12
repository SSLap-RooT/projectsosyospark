'use client';

import { useEffect, useState } from 'react';
import { clientChatCooldownRemaining, subscribeChatCooldown } from './chat-safety';

export function useChatCooldownRemaining(): number {
  const [remaining, setRemaining] = useState(clientChatCooldownRemaining);

  useEffect(() => {
    const sync = () => setRemaining(clientChatCooldownRemaining());
    sync();
    const unsubscribe = subscribeChatCooldown(sync);
    const timer = window.setInterval(sync, 200);
    return () => {
      unsubscribe();
      window.clearInterval(timer);
    };
  }, []);

  return remaining;
}
