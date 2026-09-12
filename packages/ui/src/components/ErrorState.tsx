import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../utils/cn.js';

export interface ErrorStateProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
}

export function ErrorState({ title, description, action, className, ...props }: ErrorStateProps) {
  return (
    <div className={cn('ss-error-state', className)} role="alert" {...props}>
      <h2 className="ss-error-state__title">{title}</h2>
      {description ? <p className="ss-error-state__description">{description}</p> : null}
      {action}
    </div>
  );
}
