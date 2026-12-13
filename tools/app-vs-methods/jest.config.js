const base = require('../../jest.config.js');
module.exports = {
  ...base,
  rootDir: '../..',
  testMatch: ['<rootDir>/tools/app-vs-methods/app.check.ts'],
  testTimeout: 3600000,
};
