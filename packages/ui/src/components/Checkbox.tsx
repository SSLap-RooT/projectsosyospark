'use client';

import * as CheckboxPrimitive from '@radix-ui/react-checkbox';
import { useId, type ReactNode } from 'react';
import { cn } from '../utils/cn.js';
import { omitUndefined } from '../utils/defined.js';

export interface CheckboxProps {
  label: ReactNode;
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  disabled?: boolean;
  required?: boolean;
  name?: string;
  value?: string;
  id?: string;
  className?: string;
  error?: ReactNode;
}

export function Checkbox({
  label,
  checked,
  defaultChecked,
  onCheckedChange,
  disabled,
  required,
  name,
  value,
  id,
  className,
  error,
}: CheckboxProps) {
  const generatedId = useId();
  const checkboxId = id ?? generatedId;

  return (
    <div className={cn('ss-field', className)}>
      <label className="ss-checkbox" htmlFor={checkboxId}>
        <CheckboxPrimitive.Root
          id={checkboxId}
          className="ss-checkbox__control"
          {...omitUndefined({
            checked,
            defaultChecked,
            disabled,
            required,
            name,
            value,
          })}
          onCheckedChange={(state) => onCheckedChange?.(state === true)}
          aria-invalid={error ? true : undefined}
        >
          <CheckboxPrimitive.Indicator aria-hidden="true">✓</CheckboxPrimitive.Indicator>
        </CheckboxPrimitive.Root>
        <span>{label}</span>
      </label>
      {error ? (
        <p className="ss-field__error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
