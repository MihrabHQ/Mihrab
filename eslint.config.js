// The folders the React Compiler is on for, as globs (babel.reactCompiler.js).
const COMPILED_GLOBS = require('./babel.reactCompiler').COMPILED.map(p =>
  p.endsWith('/') ? `${p}**/*.{ts,tsx}` : p,
);

/**
 * ONLY THE COMPILER'S OWN RULES. Everything else is oxlint's
 * (.oxlintrc.json, `npm run lint:errors`), which reads the whole repository
 * in half a second where this took forty.
 *
 * These stay with ESLint because they are the compiler itself, run at the
 * line: this component reads a ref, calls an impure function or changes a
 * value while rendering, so the compiler leaves it as written. That is safe
 * (it is what the component was before the compiler), and worth knowing while
 * the file is open: warnings, in the editor and in `npm run lint`. What is NOT
 * safe — a read the compiler cannot see, through a helper — is not these
 * rules' to find: tools/compiler-impure.js and tools/compiler-differential.js
 * do, and they fail the tests.
 */
module.exports = [
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: {
      parser: require('@typescript-eslint/parser'),
      parserOptions: { ecmaFeatures: { jsx: true }, sourceType: 'module' },
    },
    plugins: { 'react-hooks': require('eslint-plugin-react-hooks') },
    // The comments that quiet a rule are written for oxlint too.
    linterOptions: { reportUnusedDisableDirectives: 'off' },
  },
  {
    files: COMPILED_GLOBS,
    rules: {
      'react-hooks/purity': 'warn',
      'react-hooks/refs': 'warn',
      'react-hooks/immutability': 'warn',
      'react-hooks/globals': 'warn',
      'react-hooks/set-state-in-render': 'warn',
    },
  },
];
