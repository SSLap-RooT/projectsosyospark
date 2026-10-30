'use client';

import * as DialogPrimitive from '@radix-ui/react-dialog';
import { useRef, type ReactNode } from 'react';
import { cn } from '../utils/cn.js';
import { omitUndefined } from '../utils/defined.js';
import { IconButton } from './IconButton.js';

export interface DialogProps {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  onCloseAutoFocus?: DialogPrimitive.DialogContentProps['onCloseAutoFocus'];
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  trigger?: ReactNode;
  closeLabel?: string;
  className?: string;
}

export function Dialog({
  open,
  defaultOpen,
  onOpenChange,
  onCloseAutoFocus,
  title,
  description,
  children,
  trigger,
  closeLabel = 'Kapat',
  className,
}: DialogProps) {
  const openerRef = useRef<HTMLElement | null>(null);
  return (
    <DialogPrimitive.Root {...omitUndefined({ open, defaultOpen, onOpenChange })}>
      {trigger ? <DialogPrimitive.Trigger asChild>{trigger}</DialogPrimitive.Trigger> : null}
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="ss-overlay" />
        <DialogPrimitive.Content
          className={cn('ss-dialog', className)}
          onOpenAutoFocus={() => {
            // Controlled dialogs can be opened by a form/action outside a Radix
            // Trigger. Remember that action before FocusScope moves focus in.
            openerRef.current =
              document.activeElement instanceof HTMLElement ? document.activeElement : null;
          }}
          onCloseAutoFocus={(event) => {
            onCloseAutoFocus?.(event);
            if (event.defaultPrevented || trigger) return;
            if (openerRef.current?.isConnected) {
              event.preventDefault();
              openerRef.current.focus();
            }
          }}
        >
          <div className="ss-dialog__head">
            <DialogPrimitive.Title className="ss-dialog__title">{title}</DialogPrimitive.Title>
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
            <DialogPrimitive.Description className="ss-dialog__description">
              {description}
            </DialogPrimitive.Description>
          ) : null}
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
