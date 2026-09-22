'use client';

import { Button, Dialog } from '@sosyospark/ui';
import { useState, type ReactNode } from 'react';
import { InlineAlert } from './ui';

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus?: (event: Event) => void;
  title: string;
  description?: string;
  /** Optional free-text reason, required by moderation and rejection flows. */
  reason?: { label: string; placeholder?: string; required?: boolean };
  confirmLabel: string;
  cancelLabel: string;
  closeLabel?: string;
  danger?: boolean;
  error?: string | null;
  pending?: boolean;
  children?: ReactNode;
  onConfirm: (reason?: string) => void | Promise<void>;
}

/**
 * Single confirmation surface for destructive and moderation actions so no
 * feature falls back to window.confirm or an inline "are you sure" row.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  onCloseAutoFocus,
  title,
  description,
  reason,
  confirmLabel,
  cancelLabel,
  closeLabel,
  danger = false,
  error,
  pending = false,
  children,
  onConfirm,
}: ConfirmDialogProps) {
  const [text, setText] = useState('');
  const blocked = Boolean(reason?.required) && text.trim().length === 0;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setText('');
        onOpenChange(next);
      }}
      title={title}
      {...(onCloseAutoFocus ? { onCloseAutoFocus } : {})}
      {...(description ? { description } : {})}
      {...(closeLabel ? { closeLabel } : {})}
    >
      <div className="ss-stack">
        {children}
        {reason ? (
          <label className="ss-label">
            {reason.label}
            <textarea
              className="ss-control"
              rows={3}
              value={text}
              placeholder={reason.placeholder}
              onChange={(event) => setText(event.target.value)}
            />
          </label>
        ) : null}
        {error ? <InlineAlert>{error}</InlineAlert> : null}
        <div className="ss-btn-row ss-btn-row--end">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {cancelLabel}
          </Button>
          <Button
            variant={danger ? 'danger' : 'primary'}
            loading={pending}
            disabled={blocked}
            onClick={() => {
              void onConfirm(reason ? text.trim() : undefined);
            }}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
