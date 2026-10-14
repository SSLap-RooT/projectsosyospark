import type { HTMLAttributes } from 'react';
import { cn } from '../utils/cn.js';

export interface AvatarProps extends HTMLAttributes<HTMLSpanElement> {
  name: string;
  src?: string | undefined;
  size?: 'sm' | 'md' | 'lg';
  alt?: string;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0]?.[0] ?? '';
  const second = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '';
  return `${first}${second}`.toUpperCase() || '?';
}

export function Avatar({ name, src, size = 'md', alt, className, ...props }: AvatarProps) {
  return (
    <span className={cn('ss-avatar', `ss-avatar--${size}`, className)} {...props}>
      {src ? (
        <img
          src={src}
          alt={alt ?? name}
          style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit' }}
        />
      ) : (
        <span aria-hidden="true">{initials(name)}</span>
      )}
    </span>
  );
}
