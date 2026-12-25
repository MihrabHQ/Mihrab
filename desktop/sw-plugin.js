/**
 * Writes Mihrab Web's service worker (web/webapp/sw.js) with the build's own
 * file names in it: the page and the scripts it starts from, and the pieces
 * that are kept once it is up.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

/** The files whose `import()` is the start of the app, not a piece of it. */
const START = /[\\/]web[\\/](webapp[\\/])?(index|start)\.js$/;

/** Every file the first screen's code is in: the entry, and what the start imports. */
function startFiles(entry) {
  const files = new Set();
  const walk = group => {
    for (const f of group.getFiles()) files.add(f);
    for (const child of group.childrenIterable) {
      if (child.origins.some(o => START.test(o.module?.resource ?? ''))) walk(child);
    }
  };
  walk(entry);
  return files;
}

module.exports = class ServiceWorkerPlugin {
  apply(compiler) {
    const { Compilation, sources } = compiler.webpack;
    compiler.hooks.thisCompilation.tap('ServiceWorkerPlugin', compilation => {
      // Last of all: the pages are written by then, and the tables' index.
      const stage = Compilation.PROCESS_ASSETS_STAGE_REPORT;
      compilation.hooks.processAssets.tap({ name: 'ServiceWorkerPlugin', stage }, assets => {
        const names = Object.keys(assets).filter(n => !/\.(map|txt)$/.test(n) && n !== '404.html');
        const first = new Set(['index.html', 'data/index.json']);
        for (const [, entry] of compilation.entrypoints) for (const f of startFiles(entry)) first.add(f);
        const shell = names.filter(n => first.has(n)).sort();
        const pieces = names.filter(n => !first.has(n)).sort();
        const build = crypto.createHash('sha256').update([...shell, ...pieces].join('\n')).digest('hex').slice(0, 12);
        const source = fs
          .readFileSync(path.join(__dirname, 'web', 'webapp', 'sw.js'), 'utf8')
          .replace('/* global __BUILD__, __SHELL__, __PIECES__ */\n', '')
          .replace('${__BUILD__}', build)
          .replace('__SHELL__', JSON.stringify(shell))
          .replace('__PIECES__', JSON.stringify(pieces));
        compilation.emitAsset('sw.js', new sources.RawSource(source));
      });
    });
  }
};
