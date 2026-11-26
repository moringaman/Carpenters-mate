export default {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  testMatch: ['**/*.spec.ts'],
  // ignore macOS AppleDouble resource-fork files (._*)
  testPathIgnorePatterns: ['/node_modules/', '/\\._'],
};
