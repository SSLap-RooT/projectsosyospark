import type { HTMLAttributes } from 'react';

/**
 * Temporary SosyoSpark monogram. Replace with the final logo asset later
 * without touching navigation layout.
 */
export function BrandMark({
  title = 'SosyoSpark brand mark',
  ...props
}: HTMLAttributes<SVGSVGElement> & { title?: string }) {
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" role="img" aria-label={title} {...props}>
      <title>{title}</title>
      <rect x="1" y="1" width="26" height="26" rx="8" fill="var(--ss-color-brand-600)" />
      <path
        d="M9 9.5h10v2.2H11.4v1.7H17.8v2.2H11.4v1.9H19V20H9V9.5Z"
        fill="var(--ss-color-text-inverse)"
      />
    </svg>
  );
}
