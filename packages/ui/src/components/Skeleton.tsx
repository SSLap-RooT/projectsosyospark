import type { HTMLAttributes } from 'react';
import { cn } from '../utils/cn.js';

export interface SkeletonProps extends HTMLAttributes<HTMLDivElement> {
  width?: string | number;
  height?: string | number;
  radius?: string;
}

export function Skeleton({
  width = '100%',
  height = '1rem',
  radius,
  className,
  style,
  ...props
}: SkeletonProps) {
  return (
    <div
      className={cn('ss-skeleton', className)}
      aria-hidden="true"
      style={{
        width,
        height,
        borderRadius: radius,
        ...style,
      }}
      {...props}
    />
  );
}
