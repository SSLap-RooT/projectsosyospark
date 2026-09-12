'use client';

import { useId, type ReactNode, type TextareaHTMLAttributes } from 'react';
import { cn } from '../utils/cn.js';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
}

export function Textarea({ label, hint, error, className, id, required, ...props }: TextareaProps) {
  const generatedId = useId();
  const areaId = id ?? generatedId;
  const hintId = `${areaId}-hint`;
  const errorId = `${areaId}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ');

  return (
    <div className={cn('ss-field', className)}>
      <label className="ss-field__label" htmlFor={areaId}>
        {label}
        {required ? <span aria-hidden="true"> *</span> : null}
      </label>
      <textarea
        id={areaId}
        className="ss-textarea"
        suppressHydrationWarning
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        {...props}
      />
      {hint && !error ? (
        <p id={hintId} className="ss-field__hint">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="ss-field__error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
