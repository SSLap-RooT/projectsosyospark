'use client';

import * as SwitchPrimitive from '@radix-ui/react-switch';
import { useId, type ReactNode } from 'react';
import { cn } from '../utils/cn.js';
import { omitUndefined } from '../utils/defined.js';

export interface SwitchProps {
  label: ReactNode;
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  disabled?: boolean;
  name?: string;
  id?: string;
  className?: string;
}

export function Switch({
  label,
  checked,
  defaultChecked,
  onCheckedChange,
  disabled,
  name,
  id,
  className,
}: SwitchProps) {
  const generatedId = useId();
  const switchId = id ?? generatedId;

  return (
    <label className={cn('ss-checkbox', className)} htmlFor={switchId}>
      <SwitchPrimitive.Root
        id={switchId}
        className="ss-switch-root"
        {...omitUndefined({
          checked,
          defaultChecked,
          onCheckedChange,
          disabled,
          name,
        })}
      >
        <SwitchPrimitive.Thumb className="ss-switch-thumb" />
      </SwitchPrimitive.Root>
      <span>{label}</span>
    </label>
  );
}
