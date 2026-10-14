import type { BrandMarkProps } from './brand-mark-props';

/**
 * Official SosyoSpark brand logo (WebP, 1254×1254, transparent background).
 */
export function BrandMark({
  title = 'SosyoSpark',
  width = 28,
  height = 28,
  ...props
}: BrandMarkProps) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/sosyospark-logo.webp" alt={title} width={width} height={height} {...props} />
  );
}
