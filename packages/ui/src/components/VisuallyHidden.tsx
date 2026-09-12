'use client';

import * as RadixVisuallyHidden from '@radix-ui/react-visually-hidden';
import type { ComponentPropsWithoutRef, ReactNode } from 'react';

export interface VisuallyHiddenProps extends ComponentPropsWithoutRef<'span'> {
  children: ReactNode;
}

export function VisuallyHidden({ children, ...props }: VisuallyHiddenProps) {
  return <RadixVisuallyHidden.Root {...props}>{children}</RadixVisuallyHidden.Root>;
}
