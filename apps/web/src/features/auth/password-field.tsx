'use client';

import { useState, type ReactNode } from 'react';
import { Button, Input } from '@sosyospark/ui';
import { IconEye, IconEyeOff } from '../../components/icons';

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
  compact?: boolean;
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
  compact = false,
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div className={`auth-form__password${compact ? ' auth-form__password--compact' : ''}`}>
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
        aria-label={compact ? (visible ? hideLabel : showLabel) : undefined}
        onClick={() => setVisible((prev) => !prev)}
      >
        {compact ? (
          visible ? (
            <IconEyeOff size={19} />
          ) : (
            <IconEye size={19} />
          )
        ) : visible ? (
          hideLabel
        ) : (
          showLabel
        )}
      </Button>
    </div>
  );
}
