import nextConfig from '@sosyospark/eslint-config/next';

export default [
  ...nextConfig,
  {
    ignores: ['dist/**', 'scripts/**'],
  },
];
