// Author: RAUSHAN KUMAR CHAUDHARY
/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  testMatch: ['**/*.test.ts', '**/*.test.tsx'],
  // A first run transforms React Native and Expo: beside the other packages' tests (CI) one test took 13 s.
  testTimeout: 20_000,
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    '^@/assets/(.*)$': '<rootDir>/assets/$1',
  },
  transformIgnorePatterns: [
    'node_modules/(?!(\\.pnpm/.+/node_modules/)?((jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|react-native-svg|lucide-react-native|@gorhom/.*|@shopify/.*|react-native-reanimated|react-native-gesture-handler|react-native-safe-area-context|react-native-screens|react-native-mmkv|react-native-marked|react-native-worklets|react-native-keyboard-controller|openapi-fetch|@servix/.*))',
  ],
};
