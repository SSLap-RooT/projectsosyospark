import nextConfig from '@sosyospark/eslint-config/next';

export default [
  ...nextConfig,
  {
    ignores: ['next-env.d.ts', '.next/**', '.smoke/**', 'public/sw.js', 'scripts/**'],
  },
];
