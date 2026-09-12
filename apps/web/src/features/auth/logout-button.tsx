'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@sosyospark/ui';
import type { Locale, Messages } from '../locale';
import { logout } from './api';
import { authPath } from './routes';

export interface LogoutButtonProps {
  locale: Locale;
  messages: Messages;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  className?: string;
}

export function LogoutButton({
  locale,
  messages,
  variant = 'danger',
  className,
}: LogoutButtonProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  return (
    <Button
      type="button"
      variant={variant}
      className={className}
      loading={loading}
      disabled={loading}
      onClick={async () => {
        if (loading) return;
        setLoading(true);
        try {
          await logout();
          router.replace(authPath(locale, 'login'));
          router.refresh();
        } catch {
          setLoading(false);
        }
      }}
    >
      {messages.auth.logout}
    </Button>
  );
}
