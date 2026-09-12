'use client';

import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '../utils/cn.js';
import { Button, type ButtonSize, type ButtonVariant } from './Button.js';
import { VisuallyHidden } from './VisuallyHidden.js';

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Accessible name required for icon-only controls */
  'aria-label': string;
  label?: string;
  icon: ReactNode;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

export function IconButton({
  icon,
  label,
  className,
  'aria-label': ariaLabel,
  ...props
}: IconButtonProps) {
  return (
    <Button className={cn('ss-button--icon', className)} aria-label={ariaLabel} {...props}>
      {icon}
      {label ? <VisuallyHidden>{label}</VisuallyHidden> : null}
    </Button>
  );
}
