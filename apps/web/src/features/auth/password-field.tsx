'use client';

import { useState, type ReactNode } from 'react';
import { Button, Input } from '@sosyospark/ui';

export interface PasswordFieldProps {
  id?: string;
  name: string;
  label: ReactNode;
  autoComplete: string;
  value: string;
  onChange: (value: string) => void;
  error?: ReactNode;
  hint?: ReactNode;
  required?: boolean;
  disabled?: boolean;
  showLabel: string;
  hideLabel: string;
}

export function PasswordField({
  id,
  name,
  label,
  autoComplete,
  value,
  onChange,
  error,
  hint,
  required,
  disabled,
  showLabel,
  hideLabel,
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="auth-form__password">
      <Input
        id={id}
        name={name}
        label={label}
        type={visible ? 'text' : 'password'}
        autoComplete={autoComplete}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        error={error}
        hint={hint}
        required={required}
        disabled={disabled}
      />
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="auth-form__password-toggle"
        disabled={disabled}
        aria-pressed={visible}
        onClick={() => setVisible((prev) => !prev)}
      >
        {visible ? hideLabel : showLabel}
      </Button>
    </div>
  );
}
