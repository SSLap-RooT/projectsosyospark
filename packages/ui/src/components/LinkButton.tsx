'use client';

import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { cn } from '../utils/cn.js';
import type { ButtonSize, ButtonVariant } from './Button.js';

export interface LinkButtonProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  children: ReactNode;
  disabled?: boolean;
}

export function LinkButton({
  variant = 'primary',
  size = 'md',
  disabled = false,
  className,
  children,
  href,
  onClick,
  ...props
}: LinkButtonProps) {
  return (
    <a
      className={cn(
        'ss-button',
        `ss-button--${variant}`,
        size !== 'md' ? `ss-button--${size}` : undefined,
        className,
      )}
      href={disabled ? undefined : href}
      aria-disabled={disabled || undefined}
      tabIndex={disabled ? -1 : undefined}
      onClick={(event) => {
        if (disabled) {
          event.preventDefault();
          return;
        }
        onClick?.(event);
      }}
      {...props}
    >
      {children}
    </a>
  );
}
