import type { HTMLAttributes } from 'react';

export interface BrandMarkProps extends HTMLAttributes<HTMLImageElement> {
  title?: string;
  width?: number;
  height?: number;
}
