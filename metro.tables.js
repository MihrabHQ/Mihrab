/**
 * Metro's transformer, with one thing added: on a phone, a JSON file named in
 * src/native/tables.txt is read from a file of the app when it is asked for,
 * and is not in the bundle. Whoever requires it does not know. The browser's
 * build does the same in its own way (desktop/lazy-data-loader.js).
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const metro = require('metro-transform-worker');

const LIST = path.join(__dirname, 'src', 'native', 'tables.txt');
const patterns = fs
  .readFileSync(LIST, 'utf8')
  .split('\n')
  .filter(l => l && !l.startsWith('#'))
  .map(l => new RegExp(`^${l.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace('*', '[^/]+')}$`));

const isTable = file => patterns.some(p => p.test(file.split(path.sep).join('/')));

function stand(file) {
  const tables = path.relative(path.dirname(file), 'src/native/Tables').split(path.sep).join('/');
  return `module.exports = require('${tables.startsWith('.') ? tables : `./${tables}`}').tableModule('${path.basename(file, '.json')}');\n`;
}

module.exports = {
  ...metro,
  isTable,
  stand,
  transform(config, root, file, data, options) {
    const phone = options.platform === 'android' || options.platform === 'ios';
    return phone && isTable(file)
      ? metro.transform(config, root, `${file}.js`, Buffer.from(stand(file)), options)
      : metro.transform(config, root, file, data, options);
  },
  getCacheKey(...args) {
    const own = [LIST, __filename].map(f => fs.readFileSync(f)).reduce((h, b) => h.update(b), crypto.createHash('sha1')).digest('hex');
    return `${metro.getCacheKey(...args)}$${own}`;
  },
};
