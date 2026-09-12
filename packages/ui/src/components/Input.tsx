'use client';

import { useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '../utils/cn.js';

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  success?: ReactNode;
}

export function Input({
  label,
  hint,
  error,
  success,
  className,
  id,
  disabled,
  required,
  ...props
}: InputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const successId = `${inputId}-success`;
  const describedBy = [hint ? hintId : null, error ? errorId : null, success ? successId : null]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={cn('ss-field', className)}>
      <label className="ss-field__label" htmlFor={inputId}>
        {label}
        {required ? <span aria-hidden="true"> *</span> : null}
      </label>
      <input
        id={inputId}
        className="ss-input"
        suppressHydrationWarning
        disabled={disabled}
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
      {success && !error ? (
        <p id={successId} className="ss-field__hint">
          {success}
        </p>
      ) : null}
    </div>
  );
}
