export default {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  testMatch: ['**/*.spec.ts'],
  // prefer .ts over the stale compiled .js files that sit next to shared-types sources
  moduleFileExtensions: ['ts', 'tsx', 'js', 'json'],
  // resolve workspace types from source so tests don't depend on a built dist/
  moduleNameMapper: {
    '^@carpenters-mate/shared-types$': '<rootDir>/../shared-types/src/index.ts',
    '^@carpenters-mate/shared-types/(.*)$': '<rootDir>/../shared-types/src/$1',
  },
  // ignore macOS AppleDouble resource-fork files (._*)
  testPathIgnorePatterns: ['/node_modules/', '/\\._'],
};
