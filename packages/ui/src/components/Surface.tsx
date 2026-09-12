import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../utils/cn.js';

export interface SurfaceProps extends HTMLAttributes<HTMLDivElement> {
  elevated?: boolean;
  muted?: boolean;
  as?: 'div' | 'section' | 'article' | 'aside';
  children: ReactNode;
}

export function Surface({
  elevated = false,
  muted = false,
  as: Comp = 'div',
  className,
  children,
  ...props
}: SurfaceProps) {
  return (
    <Comp
      className={cn(
        'ss-surface',
        elevated ? 'ss-surface--elevated' : undefined,
        muted ? 'ss-surface--muted' : undefined,
        className,
      )}
      {...props}
    >
      {children}
    </Comp>
  );
}
