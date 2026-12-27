import base from '../../jest.config.js';
export default {
  ...base,
  rootDir: '../..',
  testMatch: ['<rootDir>/tools/app-vs-methods/app.check.ts'],
  testTimeout: 3600000,
};
