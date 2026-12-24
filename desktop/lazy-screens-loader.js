/**
 * The screens as pieces of their own.
 *
 * The app names its screens by a function that requires them when they are
 * first opened (src/navigation, src/screens/settings/subpages.tsx). On a
 * phone that is enough: the bundle is there, and a screen's code runs when it
 * is wanted. In a browser the code still came with the first visit. Here each
 * of those requires becomes a piece fetched apart, and a component that shows
 * it when it is there (web/lazyScreen.js).
 *
 * It reads the one shape the app writes them in. A screen written another way
 * stays in the main piece, which works, and __tests__/webPieces.test.ts says so.
 */
const path = require('path');

const RUNTIME = JSON.stringify(path.join(__dirname, 'web', 'lazyScreen.js'));
const SCREEN = /\(\s*require\('([^']+)'\)\s+as\s+typeof\s+import\('\1'\)\s*\)\s*\.(\w+)/g;

module.exports = function lazyScreensLoader(source) {
  let n = 0;
  const out = source.replace(SCREEN, (_all, from, name) => {
    n++;
    return `lazyScreen('${from}#${name}', () => import(/* webpackChunkName: "${path.basename(from)}" */ '${from}').then(m => m.${name}))`;
  });
  return n ? `import { lazyScreen } from ${RUNTIME};\n${out}` : source;
};
module.exports.SCREEN = SCREEN;
