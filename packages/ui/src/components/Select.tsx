'use client';

import * as SelectPrimitive from '@radix-ui/react-select';
import { useId, type ReactNode } from 'react';
import { cn } from '../utils/cn.js';
import { omitUndefined } from '../utils/defined.js';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps {
  label: ReactNode;
  options: SelectOption[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  hint?: ReactNode;
  error?: ReactNode;
  disabled?: boolean;
  required?: boolean;
  name?: string;
  id?: string;
  className?: string;
}

export function Select({
  label,
  options,
  value,
  defaultValue,
  onValueChange,
  placeholder = 'Seçin',
  hint,
  error,
  disabled,
  required,
  name,
  id,
  className,
}: SelectProps) {
  const generatedId = useId();
  const selectId = id ?? generatedId;
  const hintId = `${selectId}-hint`;
  const errorId = `${selectId}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ');

  return (
    <div className={cn('ss-field', className)}>
      <label className="ss-field__label" htmlFor={selectId}>
        {label}
        {required ? <span aria-hidden="true"> *</span> : null}
      </label>
      <SelectPrimitive.Root
        {...omitUndefined({
          value,
          defaultValue,
          onValueChange,
          disabled,
          name,
          required,
        })}
      >
        <SelectPrimitive.Trigger
          id={selectId}
          className="ss-select-trigger"
          suppressHydrationWarning
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          data-invalid={error ? 'true' : undefined}
        >
          <SelectPrimitive.Value placeholder={placeholder} />
        </SelectPrimitive.Trigger>
        <SelectPrimitive.Portal>
          <SelectPrimitive.Content className="ss-select-content" position="popper" sideOffset={4}>
            <SelectPrimitive.Viewport>
              {options.map((option) => (
                <SelectPrimitive.Item
                  key={option.value}
                  className="ss-select-item"
                  value={option.value}
                  {...omitUndefined({ disabled: option.disabled })}
                >
                  <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
                </SelectPrimitive.Item>
              ))}
            </SelectPrimitive.Viewport>
          </SelectPrimitive.Content>
        </SelectPrimitive.Portal>
      </SelectPrimitive.Root>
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
