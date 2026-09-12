/**
 * Design token names for documentation and typed references.
 * Runtime values live in CSS custom properties (`src/styles/tokens.css`).
 */
export const tokenCategories = [
  'color',
  'radius',
  'shadow',
  'spacing',
  'typography',
  'zIndex',
  'motion',
  'layout',
  'safeArea',
] as const;

export type TokenCategory = (typeof tokenCategories)[number];

export const breakpoints = {
  xs: 320,
  sm: 360,
  md: 768,
  lg: 1024,
  xl: 1440,
} as const;
