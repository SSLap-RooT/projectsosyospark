import type { HTMLAttributes } from 'react';
import { cn } from '../utils/cn.js';

export type StatusDotTone = 'neutral' | 'success' | 'warning' | 'danger' | 'pending';

export interface StatusDotProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: StatusDotTone;
  label: string;
  showLabel?: boolean;
}

export function StatusDot({
  tone = 'neutral',
  label,
  showLabel = true,
  className,
  ...props
}: StatusDotProps) {
  return (
    <span
      className={cn(
        'ss-status-dot',
        tone !== 'neutral' ? `ss-status-dot--${tone}` : undefined,
        className,
      )}
      {...props}
    >
      <span className="ss-status-dot__indicator" aria-hidden="true" />
      {showLabel ? <span>{label}</span> : <span className="ss-visually-hidden">{label}</span>}
    </span>
  );
}
