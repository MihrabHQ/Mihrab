/**
 * The app's large tables as files beside the bundle, not inside it.
 *
 * Two thirds of the bundle was data: both muṣḥaf layouts, the outlines of
 * countries, every authority's places and corrections, thirteen languages. A
 * phone reads its bundle from the app; a browser downloaded all of it before
 * the first prayer time could be drawn, for a reader who will use one
 * language and one authority.
 *
 * So a JSON file above a size becomes an asset of its own, and the module
 * that stood for it asks for the file the first time something reads it
 * (web/lazyData.js, where when it is fetched is decided). Nothing in src/
 * knows: it goes on importing its table and reading it.
 *
 * An `import` is answered by a getter, which the bundler's own live binding
 * calls at each use; a `require` — the app writes one inside the function
 * that wants the table — is answered when it runs.
 */
const crypto = require('crypto');
const path = require('path');
const vm = require('vm');

const REGISTRY = JSON.stringify(path.join(__dirname, 'web', 'lazyData.js'));

/** What stands after `export const <name>: … =`, to the end of the file. */
const literal = (source, name) => source.slice(source.indexOf('=', source.indexOf(`export const ${name}`)) + 1).trim().replace(/;$/, '');

module.exports = function lazyDataLoader(source) {
  const { esm, named } = this.getOptions();
  // `named`: a generated TypeScript file with one table in it.
  const table = named ? vm.runInNewContext(`(${literal(source, named)})`) : JSON.parse(source);
  const text = JSON.stringify(table);
  const hash = crypto.createHash('sha256').update(text).digest('hex').slice(0, 8);
  const file = `data/${path.basename(this.resourcePath).replace(/\..*$/, '')}.${hash}.json`;
  this.emitFile(file, text);
  const name = JSON.stringify(file);
  return esm
    ? `const { data } = require(${REGISTRY});\nObject.defineProperty(exports, '__esModule', { value: true });\nObject.defineProperty(exports, 'default', { enumerable: true, get: () => data(${name}) });\n`
    : named
    ? `exports.${named} = require(${REGISTRY}).data(${name});\n`
    : `module.exports = require(${REGISTRY}).data(${name});\n`;
};
module.exports.raw = false;

/** Writes `data/index.json`: every table and its size, for the page to fetch the rest by. */
module.exports.LazyDataIndex = class LazyDataIndex {
  apply(compiler) {
    const { Compilation, sources } = compiler.webpack;
    compiler.hooks.thisCompilation.tap('LazyDataIndex', compilation => {
      compilation.hooks.processAssets.tap({ name: 'LazyDataIndex', stage: Compilation.PROCESS_ASSETS_STAGE_SUMMARIZE }, assets => {
        const index = {};
        for (const [name, source] of Object.entries(assets)) if (/^data\/.*\.json$/.test(name)) index[name] = source.size();
        compilation.emitAsset('data/index.json', new sources.RawSource(JSON.stringify(index)));
      });
    });
  }
};
