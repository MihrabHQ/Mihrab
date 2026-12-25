/**
 * The muṣḥaf's line data as the phones read it — a file, a page out of its
 * line (mushafLayoutData.native.ts) — is the module's, page for page; and a
 * damaged file is an error, not a blank page.
 */
import fs from 'fs';
import path from 'path';

const DATA = path.join(__dirname, '../src/quran/data');
const NAMES = ['mushafLayoutV2', 'mushafLayoutV4'] as const;
let mockFile: (name: string) => string | null;
jest.mock('../src/native/Tables', () => ({ readTable: (name: string) => mockFile(name) }));

type Data = typeof import('../src/quran/mushafLayoutData');
const phone = (): Data => {
  let m!: Data;
  jest.isolateModules(() => { m = require('../src/quran/mushafLayoutData.native.ts'); });
  return m;
};
const onDisk = (name: string) => fs.readFileSync(path.join(DATA, `${name}.json`), 'utf8');

beforeEach(() => { mockFile = onDisk; });

it.each(NAMES)('%s: every page from the file is the module\'s', name => {
  const table = JSON.parse(onDisk(name)) as unknown[];
  expect(table).toHaveLength(604);
  const m = phone();
  for (let p = 1; p <= 604; p++) expect(m.layoutPage(name, p)).toEqual(table[p - 1]);
  expect(m.layoutPage(name, 0)).toBeNull();
  expect(m.layoutPage(name, 605)).toBeNull();
});

it('a file that is missing, cut short or changed is an error', () => {
  mockFile = () => null;
  expect(() => phone().layoutPage('mushafLayoutV2', 3)).toThrow('not in the app');
  mockFile = name => onDisk(name).slice(0, 40_000);
  expect(() => phone().warmLayoutTable('mushafLayoutV2')).toThrow('damaged');
  mockFile = name => onDisk(name).replace('"p":300', '"p":301');
  expect(() => phone().layoutPage('mushafLayoutV2', 300)).toThrow('page 300');
});

it('both prints are files of the Android and the iPhone app', () => {
  const gradle = fs.readFileSync(path.join(__dirname, '../android/app/build.gradle'), 'utf8');
  const xcode = fs.readFileSync(path.join(__dirname, '../ios/PrayerApp.xcodeproj/project.pbxproj'), 'utf8');
  for (const name of NAMES) {
    expect(gradle).toContain(`include '${name}.json'`);
    expect(xcode).toContain(`/* ${name}.json in Resources */,`);
  }
});
