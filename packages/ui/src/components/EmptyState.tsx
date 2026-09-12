import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../utils/cn.js';

export interface EmptyStateProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
}

export function EmptyState({
  title,
  description,
  action,
  icon,
  className,
  ...props
}: EmptyStateProps) {
  return (
    <div className={cn('ss-empty-state', className)} {...props}>
      {icon}
      <h2 className="ss-empty-state__title">{title}</h2>
      {description ? <p className="ss-empty-state__description">{description}</p> : null}
      {action}
    </div>
  );
}
