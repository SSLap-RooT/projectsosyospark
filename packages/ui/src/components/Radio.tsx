'use client';

import * as RadioGroupPrimitive from '@radix-ui/react-radio-group';
import { useId, type ReactNode } from 'react';
import { cn } from '../utils/cn.js';
import { omitUndefined } from '../utils/defined.js';

export interface RadioOption {
  value: string;
  label: ReactNode;
  disabled?: boolean;
}

export interface RadioGroupProps {
  label: ReactNode;
  options: RadioOption[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  name?: string;
  disabled?: boolean;
  required?: boolean;
  error?: ReactNode;
  className?: string;
}

export function RadioGroup({
  label,
  options,
  value,
  defaultValue,
  onValueChange,
  name,
  disabled,
  required,
  error,
  className,
}: RadioGroupProps) {
  const groupId = useId();

  return (
    <fieldset className={cn('ss-field', className)} disabled={disabled}>
      <legend className="ss-field__label">{label}</legend>
      <RadioGroupPrimitive.Root
        {...omitUndefined({
          value,
          defaultValue,
          onValueChange,
          name,
          required,
        })}
        aria-invalid={error ? true : undefined}
      >
        {options.map((option) => {
          const optionId = `${groupId}-${option.value}`;
          return (
            <label key={option.value} className="ss-radio" htmlFor={optionId}>
              <RadioGroupPrimitive.Item
                id={optionId}
                className="ss-radio__control"
                value={option.value}
                {...omitUndefined({ disabled: option.disabled })}
              >
                <RadioGroupPrimitive.Indicator aria-hidden="true">•</RadioGroupPrimitive.Indicator>
              </RadioGroupPrimitive.Item>
              <span>{option.label}</span>
            </label>
          );
        })}
      </RadioGroupPrimitive.Root>
      {error ? (
        <p className="ss-field__error" role="alert">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

/** Alias matching the Phase 03 component checklist name. */
export const Radio = RadioGroup;
