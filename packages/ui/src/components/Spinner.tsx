'use client';

import type { HTMLAttributes } from 'react';
import { cn } from '../utils/cn.js';
import { VisuallyHidden } from './VisuallyHidden.js';

export interface SpinnerProps extends HTMLAttributes<HTMLSpanElement> {
  label?: string;
  size?: 'sm' | 'md' | 'lg';
}

const sizeMap = {
  sm: '0.875rem',
  md: '1.25rem',
  lg: '1.75rem',
} as const;

export function Spinner({
  label = 'Yükleniyor',
  size = 'md',
  className,
  style,
  ...props
}: SpinnerProps) {
  return (
    <span
      className={cn('ss-spinner', className)}
      role="status"
      style={{ width: sizeMap[size], height: sizeMap[size], ...style }}
      {...props}
    >
      <VisuallyHidden>{label}</VisuallyHidden>
    </span>
  );
}
