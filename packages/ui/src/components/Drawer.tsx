'use client';

import * as DialogPrimitive from '@radix-ui/react-dialog';
import type { ReactNode } from 'react';
import { cn } from '../utils/cn.js';
import { omitUndefined } from '../utils/defined.js';
import { IconButton } from './IconButton.js';

export interface DrawerProps {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  trigger?: ReactNode;
  side?: 'left' | 'right';
  closeLabel?: string;
  className?: string;
  /**
   * Radix kapanışta odağı tetikleyiciye döndürür. Tetikleyici (ör. karar
   * verilince listeden düşen bir satır) artık yoksa çağıran taraf odağı
   * anlamlı bir yere taşıyabilir.
   */
  onCloseAutoFocus?: (event: Event) => void;
}

export function Drawer({
  open,
  defaultOpen,
  onOpenChange,
  title,
  description,
  children,
  trigger,
  side = 'left',
  closeLabel = 'Kapat',
  className,
  onCloseAutoFocus,
}: DrawerProps) {
  return (
    <DialogPrimitive.Root {...omitUndefined({ open, defaultOpen, onOpenChange })}>
      {trigger ? <DialogPrimitive.Trigger asChild>{trigger}</DialogPrimitive.Trigger> : null}
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="ss-overlay" />
        <DialogPrimitive.Content
          className={cn('ss-drawer', `ss-drawer--${side}`, className)}
          {...(onCloseAutoFocus ? { onCloseAutoFocus } : {})}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.75rem' }}>
            <DialogPrimitive.Title className="ss-drawer__title">{title}</DialogPrimitive.Title>
            <DialogPrimitive.Close asChild>
              <IconButton
                aria-label={closeLabel}
                variant="ghost"
                size="sm"
                icon={<span aria-hidden="true">×</span>}
              />
            </DialogPrimitive.Close>
          </div>
          {description ? (
            <DialogPrimitive.Description className="ss-drawer__description">
              {description}
            </DialogPrimitive.Description>
          ) : null}
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
