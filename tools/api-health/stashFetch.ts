// Runs before jest.setup.js, which replaces fetch with a no-network stub.
(global as any).__realFetch = global.fetch;
