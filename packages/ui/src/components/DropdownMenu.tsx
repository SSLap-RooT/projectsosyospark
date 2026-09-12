'use client';

import * as DropdownMenuPrimitive from '@radix-ui/react-dropdown-menu';
import type { ReactNode } from 'react';
import { omitUndefined } from '../utils/defined.js';

export interface DropdownMenuItem {
  key: string;
  label: ReactNode;
  disabled?: boolean;
  onSelect?: () => void;
  danger?: boolean;
}

export interface DropdownMenuProps {
  trigger: ReactNode;
  items: DropdownMenuItem[];
  align?: 'start' | 'center' | 'end';
  'aria-label'?: string;
}

export function DropdownMenu({
  trigger,
  items,
  align = 'end',
  'aria-label': ariaLabel,
}: DropdownMenuProps) {
  return (
    <DropdownMenuPrimitive.Root>
      <DropdownMenuPrimitive.Trigger asChild>{trigger}</DropdownMenuPrimitive.Trigger>
      <DropdownMenuPrimitive.Portal>
        <DropdownMenuPrimitive.Content
          className="ss-menu"
          align={align}
          sideOffset={6}
          aria-label={ariaLabel}
        >
          {items.map((item) => (
            <DropdownMenuPrimitive.Item
              key={item.key}
              className="ss-menu__item"
              {...omitUndefined({
                disabled: item.disabled,
                onSelect: item.onSelect,
              })}
              style={item.danger ? { color: 'var(--ss-color-text-danger)' } : undefined}
            >
              {item.label}
            </DropdownMenuPrimitive.Item>
          ))}
        </DropdownMenuPrimitive.Content>
      </DropdownMenuPrimitive.Portal>
    </DropdownMenuPrimitive.Root>
  );
}
