module.exports = {
  preset: 'jest-expo',
  testMatch: ['<rootDir>/tests/components/**/*.test.tsx', '<rootDir>/tests/native/**/*.test.ts'],
  transformIgnorePatterns: [
    'node_modules/(?!(.pnpm|@sosyospark/|(jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|react-native-svg|test-renderer|@testing-library))',
  ],
  moduleNameMapper: {
    '^@sosyospark/contracts(.*)$': '<rootDir>/node_modules/@sosyospark/contracts/dist$1',
  },
  clearMocks: true,
  testTimeout: 60000,
};
