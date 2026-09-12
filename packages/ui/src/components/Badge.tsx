import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../utils/cn.js';

export type BadgeTone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  children: ReactNode;
}

export function Badge({ tone = 'neutral', className, children, ...props }: BadgeProps) {
  return (
    <span
      className={cn('ss-badge', tone !== 'neutral' ? `ss-badge--${tone}` : undefined, className)}
      {...props}
    >
      {children}
    </span>
  );
}
