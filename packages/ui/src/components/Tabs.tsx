'use client';

import * as TabsPrimitive from '@radix-ui/react-tabs';
import type { ReactNode } from 'react';
import { cn } from '../utils/cn.js';

export interface TabItem {
  value: string;
  label: ReactNode;
  content: ReactNode;
  disabled?: boolean;
}

export interface TabsProps {
  items: TabItem[];
  defaultValue?: string;
  value?: string;
  onValueChange?: (value: string) => void;
  className?: string;
  'aria-label'?: string;
}

export function Tabs({
  items,
  defaultValue,
  value,
  onValueChange,
  className,
  'aria-label': ariaLabel,
}: TabsProps) {
  const initial = defaultValue ?? items[0]?.value;
  const rootProps =
    value !== undefined
      ? { value, ...(onValueChange ? { onValueChange } : {}) }
      : {
          ...(initial !== undefined ? { defaultValue: initial } : {}),
          ...(onValueChange ? { onValueChange } : {}),
        };

  return (
    <TabsPrimitive.Root className={cn(className)} {...rootProps}>
      <TabsPrimitive.List className="ss-tabs__list" aria-label={ariaLabel}>
        {items.map((item) => (
          <TabsPrimitive.Trigger
            key={item.value}
            className="ss-tabs__trigger"
            value={item.value}
            {...(item.disabled ? { disabled: true as const } : {})}
          >
            {item.label}
          </TabsPrimitive.Trigger>
        ))}
      </TabsPrimitive.List>
      {items.map((item) => (
        <TabsPrimitive.Content key={item.value} className="ss-tabs__content" value={item.value}>
          {item.content}
        </TabsPrimitive.Content>
      ))}
    </TabsPrimitive.Root>
  );
}
