import base from '../../jest.config.js';
export default {
  ...base,
  rootDir: '../..',
  setupFiles: ['<rootDir>/tools/api-health/stashFetch.ts'],
  testMatch: ['<rootDir>/tools/api-health/*.live.ts'],
  testTimeout: 120000,
};
