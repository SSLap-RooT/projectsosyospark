import * as SeparatorPrimitive from '@radix-ui/react-separator';
import { cn } from '../utils/cn.js';

export interface SeparatorProps {
  orientation?: 'horizontal' | 'vertical';
  decorative?: boolean;
  className?: string;
}

export function Separator({
  orientation = 'horizontal',
  decorative = true,
  className,
}: SeparatorProps) {
  return (
    <SeparatorPrimitive.Root
      className={cn('ss-separator', className)}
      orientation={orientation}
      decorative={decorative}
    />
  );
}
