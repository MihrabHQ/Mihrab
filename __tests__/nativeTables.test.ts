/**
 * The tables that are files beside the phones' code (src/native/tables.txt):
 * every name in the list is there, Metro puts a reader in each one's place,
 * and both apps take their files from the same list.
 */
import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const root = path.join(__dirname, '..');
const read = (f: string) => fs.readFileSync(path.join(root, f), 'utf8');
const lines = read('src/native/tables.txt').split('\n').filter(l => l && !l.startsWith('#'));
const files = lines.flatMap(l => {
  if (!l.includes('*')) return [l];
  expect(l).toMatch(/^[^*]+\/\*\.json$/);
  return fs.readdirSync(path.join(root, path.dirname(l))).filter(f => f.endsWith('.json')).map(f => path.join(path.dirname(l), f));
});
const name = (f: string) => path.basename(f, '.json');

const mockRead = jest.fn<string | null, [string]>();
jest.mock('../src/native/nativeModule', () => ({ nativeModule: () => ({ read: (n: string) => mockRead(n) }) }));

it('every file is there, and no two have one name on a disk that does not tell case', () => {
  expect(files.length).toBeGreaterThan(20);
  for (const f of files) JSON.parse(read(f));
  expect(new Set(files.map(f => name(f).toLowerCase())).size).toBe(files.length);
});

it('no table of the prayer times, and no language: those are in the code', () => {
  // Find's words are those of what it lists, in every language, for a search alone.
  expect(files.filter(f => !/^src\/(quran|polish)\//.test(f) && f !== 'src/screens/find/findWords.json')).toEqual([]);
});

it('Metro puts a reader in its place on a phone, which gives the same table', () => {
  const { isTable, stand } = require('../metro.tables');
  for (const f of files) {
    expect([f, isTable(f)]).toEqual([f, true]);
    const [, from, asked] = /require\('([^']+)'\)\.tableModule\('([^']+)'\)/.exec(stand(f))!;
    expect(path.join(path.dirname(f), from)).toBe('src/native/Tables');
    expect(asked).toBe(name(f));
  }
  expect(isTable('src/i18n/locales/ar.json')).toBe(false);
  expect(isTable('src/quran/data/pages.json')).toBe(false);
  expect(require('../metro.config').transformerPath).toBe(require.resolve('../metro.tables'));
  const { tableModule } = jest.requireActual('../src/native/Tables');
  mockRead.mockImplementation(n => read(files.find(f => name(f) === n)!));
  expect(tableModule('warshLines')).toEqual(require('../src/quran/data/warshLines.json'));
  mockRead.mockReturnValue(null);
  expect(() => tableModule('warshLines')).toThrow('not in the app');
});

it('Gradle and Xcode take them from the list', () => {
  expect(read('android/app/build.gradle')).toContain('file("$rootDir/../src/native/tables.txt")');
  expect(read('ios/PrayerApp.xcodeproj/project.pbxproj')).toContain('scripts/native-tables.sh');
});

const mac = process.platform === 'darwin' ? it : it.skip;
mac('the iPhone’s files open to what they were made of', () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'tables-'));
  execFileSync('sh', [path.join(root, 'scripts/native-tables.sh')], { env: { ...process.env, TARGET_BUILD_DIR: out, UNLOCALIZED_RESOURCES_FOLDER_PATH: 'App' } });
  expect(fs.readdirSync(path.join(out, 'App/tables')).sort()).toEqual(files.map(f => `${name(f)}.lzfse`).sort());
  const one = path.join(out, 'one.json');
  execFileSync('/usr/bin/compression_tool', ['-decode', '-a', 'lzfse', '-i', path.join(out, 'App/tables/warshLines.lzfse'), '-o', one]);
  expect(fs.readFileSync(one, 'utf8')).toBe(read('src/quran/data/warshLines.json'));
  fs.rmSync(out, { recursive: true, force: true });
});
