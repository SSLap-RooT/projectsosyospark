'use client';

import * as DialogPrimitive from '@radix-ui/react-dialog';
import type { ReactNode } from 'react';
import { cn } from '../utils/cn.js';
import { omitUndefined } from '../utils/defined.js';
import { IconButton } from './IconButton.js';

export interface BottomSheetProps {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  trigger?: ReactNode;
  closeLabel?: string;
  className?: string;
}

export function BottomSheet({
  open,
  defaultOpen,
  onOpenChange,
  title,
  description,
  children,
  trigger,
  closeLabel = 'Kapat',
  className,
}: BottomSheetProps) {
  return (
    <DialogPrimitive.Root {...omitUndefined({ open, defaultOpen, onOpenChange })}>
      {trigger ? <DialogPrimitive.Trigger asChild>{trigger}</DialogPrimitive.Trigger> : null}
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="ss-overlay" />
        <DialogPrimitive.Content className={cn('ss-bottom-sheet', className)}>
          <div className="ss-bottom-sheet__handle" aria-hidden="true" />
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.75rem' }}>
            <DialogPrimitive.Title className="ss-bottom-sheet__title">
              {title}
            </DialogPrimitive.Title>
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
            <DialogPrimitive.Description className="ss-bottom-sheet__description">
              {description}
            </DialogPrimitive.Description>
          ) : null}
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
