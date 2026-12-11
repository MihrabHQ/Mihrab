/**
 * scripts/appstore-metadata.py, folded into TypeScript
 * (scripts/release/appstoreMetadata.ts), against a fake App Store Connect:
 * it refuses a frozen listing, writes only what differs, creates a missing
 * locale, sets the categories, and under --dry-run writes nothing.
 */
import { generateKeyPairSync } from 'crypto';
import { readFileSync } from 'fs';
import path from 'path';
import { Asc } from '../scripts/release/asc.ts';
import { ASC_LOCALE, LOCALES, appstoreMetadataMain, ascLocale, forAppStore, whatsNew } from '../scripts/release/appstoreMetadata.ts';
import type { MetaCtx } from '../scripts/release/appstoreMetadata.ts';
import { GRADLE, HOME, ROOT, World } from './fixtures/releaseWorld';

const BASE = 'https://api.appstoreconnect.apple.com';
const PEM = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ type: 'pkcs8', format: 'pem' }) as string;

function listing(opts: { state?: string; haveLocales?: string[]; cats?: [string, string] } = {}) {
  const w = new World();
  w.file(`${HOME}/.config/mihrab/asc.json`, JSON.stringify({ keyPath: '/k.p8', keyId: 'K', issuerId: 'I' }));
  w.file('/k.p8', PEM);
  w.file(`${ROOT}/android/app/build.gradle`, GRADLE);
  w.file(`${ROOT}/fastlane/metadata/android/en-US/changelogs/282.txt`, 'English notes\n');
  w.file(`${ROOT}/fastlane/metadata/android/sv-SE/changelogs/282.txt`, 'Svenska\n');
  for (const loc of Object.keys(LOCALES)) {
    for (const f of ['name', 'subtitle', 'description', 'keywords', 'promotional_text']) {
      w.file(`${ROOT}/fastlane/metadata/ios/${loc}/${f}.txt`, `${loc} ${f}\n`);
    }
  }
  const json = (data: unknown) => ({ text: JSON.stringify(data) });
  const state = opts.state ?? 'PREPARE_FOR_SUBMISSION';
  w.url(`${BASE}/v1/apps?limit=10`, json({ data: [{ id: 'APP', attributes: { bundleId: 'com.hassan.prayerapp' } }] }));
  w.url(`${BASE}/v1/apps/APP/appStoreVersions?limit=5`, json({
    data: [{ id: 'VER', attributes: { appStoreState: state, platform: 'IOS', versionString: '2.28.0' } }],
  }));
  w.url(`${BASE}/v1/apps/APP/appInfos?limit=5`, json({ data: [{ id: 'INFO', attributes: { state } }] }));
  const [p, s] = opts.cats ?? ['LIFESTYLE', 'REFERENCE'];
  w.url(`${BASE}/v1/appInfos/INFO?include=primaryCategory,secondaryCategory`, req =>
    req.method === 'PATCH'
      ? json({})
      : json({ data: { relationships: { primaryCategory: { data: { id: p } }, secondaryCategory: { data: { id: s } } } } }),
  );
  const have = opts.haveLocales ?? Object.keys(LOCALES);
  // Everything already correct, except the English description.
  // Apple answers with its own codes: bn-BD and ur-PK, not the folders' bn and ur.
  const verLoc = (loc: string) => ({
    id: `V-${loc}`,
    attributes: {
      locale: ascLocale(loc),
      description: loc === 'en-US' ? 'old words' : `${loc} description`,
      keywords: `${loc} keywords`,
      promotionalText: `${loc} promotional_text`,
      marketingUrl: 'https://mihrab.elghamri.se/',
      supportUrl: 'https://github.com/MihrabHQ/Mihrab/issues',
      whatsNew: loc === 'sv' ? 'Svenska' : 'English notes',
    },
  });
  const infoLoc = (loc: string) => ({
    id: `I-${loc}`,
    attributes: {
      locale: ascLocale(loc),
      name: `${loc} name`,
      subtitle: `${loc} subtitle`,
      privacyPolicyUrl: 'https://github.com/MihrabHQ/Mihrab/blob/main/PRIVACY_POLICY.md',
    },
  });
  w.url(`${BASE}/v1/appInfos/INFO/appInfoLocalizations?limit=50`, json({ data: have.map(infoLoc) }));
  w.url(`${BASE}/v1/appStoreVersions/VER/appStoreVersionLocalizations?limit=50`, json({ data: have.map(verLoc) }));
  for (const kind of ['appInfoLocalizations', 'appStoreVersionLocalizations']) {
    w.url(`${BASE}/v1/${kind}`, json({ data: {} }));
    for (const loc of Object.keys(LOCALES)) w.url(`${BASE}/v1/${kind}/${kind === 'appInfoLocalizations' ? 'I' : 'V'}-${loc}`, json({ data: {} }));
  }
  const said: string[] = [];
  const m: MetaCtx = { asc: new Asc(w.io(), HOME), io: w.io(), root: ROOT, say: l => said.push(l) };
  const writes = () => w.requests.filter(r => r.method !== 'GET' && r.method !== undefined);
  return { w, m, said, writes };
}

describe('the listing writer', () => {
  it('refuses a frozen listing with exit 3', async () => {
    const { m, said, writes } = listing({ state: 'READY_FOR_SALE' });
    expect(await appstoreMetadataMain(m, [])).toBe(3);
    expect(said[0]).toBe('nothing to edit — the listing is frozen. Versions: READY_FOR_SALE');
    expect(writes()).toEqual([]);
  });

  it('PATCHes only the field that differs', async () => {
    const { m, writes, said } = listing();
    expect(await appstoreMetadataMain(m, [])).toBe(0);
    const w = writes();
    expect(w.map(r => `${r.method} ${r.url.replace(BASE, '')}`)).toEqual([
      'PATCH /v1/appStoreVersionLocalizations/V-en-US',
    ]);
    expect(JSON.parse(w[0].body ?? '').data.attributes).toEqual({ description: 'en-US description' });
    expect(said).toContain("  en-US description: 'old words' -> 'en-US description'");
  });

  it('takes What’s New from the locale’s changelog, or the English one', async () => {
    // Swedish has its own; Turkish falls back to English — both already
    // match in the fake, so neither is written.
    const { m, writes } = listing();
    await appstoreMetadataMain(m, []);
    expect(writes().some(r => r.url.includes('V-sv') || r.url.includes('V-tr'))).toBe(false);
  });

  it('creates a locale the listing does not have yet', async () => {
    const { m, writes } = listing({ haveLocales: Object.keys(LOCALES).filter(l => l !== 'ur') });
    await appstoreMetadataMain(m, []);
    const posts = writes().filter(r => r.method === 'POST');
    expect(posts.map(r => JSON.parse(r.body ?? '').data.attributes.locale)).toEqual(['ur-PK', 'ur-PK']);
    expect(JSON.parse(posts[0].body ?? '').data.relationships).toEqual({ appInfo: { data: { type: 'appInfos', id: 'INFO' } } });
  });

  it('files the app under Lifestyle, with Reference second', async () => {
    const { m, writes } = listing({ cats: ['UTILITIES', 'REFERENCE'] });
    await appstoreMetadataMain(m, []);
    const cat = writes().find(r => r.url.endsWith('/v1/appInfos/INFO'));
    expect(JSON.parse(cat?.body ?? '').data.relationships.primaryCategory.data.id).toBe('LIFESTYLE');
  });

  it('--dry-run says what it would change and writes nothing', async () => {
    const { m, writes, said } = listing({ cats: ['UTILITIES', 'REFERENCE'], haveLocales: ['en-US'] });
    expect(await appstoreMetadataMain(m, ['--dry-run'])).toBe(0);
    expect(writes()).toEqual([]);
    expect(said).toContain("  categories: ('UTILITIES', 'REFERENCE') -> ('LIFESTYLE', 'REFERENCE')");
    expect(said[said.length - 1]).toBe('\n--dry-run: nothing written.');
  });

  it('writes the same thirteen locales as the Python, mapped the same way', () => {
    const py = readFileSync(path.join(__dirname, '..', 'scripts', 'appstore-metadata.py'), 'utf8');
    for (const [appStore, play] of Object.entries(LOCALES)) expect(py).toContain(`"${appStore}": "${play}"`);
    expect(Object.keys(LOCALES)).toHaveLength(13);
  });

  it('names Bangla and Urdu to Apple as the Python does: bn-BD and ur-PK', () => {
    const py = readFileSync(path.join(__dirname, '..', 'scripts', 'appstore-metadata.py'), 'utf8');
    expect(ASC_LOCALE).toEqual({ bn: 'bn-BD', ur: 'ur-PK' });
    expect(py).toContain('ASC_LOCALE = {"bn": "bn-BD", "ur": "ur-PK"}');
  });

  it('finds Bangla and Urdu under Apple’s codes, so it does not create them twice', async () => {
    const { m, writes } = listing();
    await appstoreMetadataMain(m, []);
    expect(writes().filter(r => r.method === 'POST')).toEqual([]);
  });

  it('leaves Play’s lines about Android out of What’s New (App Review, 2.38.3)', () => {
    const play = [
      '• iPhone, iPad and Mac: the day bar moves one day a tap.',
      '• Android: no Live activity flash before "Show from".',
      '• أندرويد: لا يظهر النشاط المباشر.',
      '• Tunisia: 2025 dates match the Institute.',
    ].join('\n');
    expect(forAppStore(play, 'x.txt')).toBe(
      '• iPhone, iPad and Mac: the day bar moves one day a tap.\n• Tunisia: 2025 dates match the Institute.',
    );
  });

  it('drops a line that names Android anywhere, and stops when nothing is left', () => {
    expect(forAppStore('• Faster on iPhone and on Android.\n• Qatar offline.', 'x.txt')).toBe('• Qatar offline.');
    expect(() => forAppStore('• Android: one.\n• Android: two.', 'x.txt')).toThrow(/nothing left/);
    // Not Android alone: guideline 2.3.10 is any platform but Apple's.
    expect(forAppStore('• Windows: install with Scoop or winget.\n• Linux packages.\n• ويندوز: التثبيت.\n• Hadith.', 'x.txt')).toBe('• Hadith.');
    // A prayer's "time window" is not the platform.
    // Apple refuses ʿ and ʾ in What's New (2.42.0); Play does not.
    expect(forAppStore('• Excused days, and Jamʿ.\n• Qurʾan.', 'x.txt')).toBe('• Excused days, and Jam\u2019.\n• Qur\u2019an.');
    expect(forAppStore('• The preferred time window, shown.', 'x.txt')).toBe('• The preferred time window, shown.');
  });

  it("prefers the App Store's own note for the build: the locale's, Play's for the locale, then English", () => {
    const w = new World();
    w.file(`${ROOT}/android/app/build.gradle`, GRADLE);
    const android = (loc: string, t: string) => w.file(`${ROOT}/fastlane/metadata/android/${loc}/changelogs/282.txt`, t);
    const ios = (loc: string, t: string) => w.file(`${ROOT}/fastlane/metadata/ios/${loc}/changelogs/282.txt`, t);
    android('en-US', '• Qatar offline.\n• Android: choose the icon.');
    android('sv-SE', '• Qatar offline, på svenska.');
    ios('en-US', '• Qatar offline.\n• iPhone: the next prayer in the car.');
    ios('ar-SA', '• آيفون: الصلاة التالية.');
    const m = { io: w.io(), root: ROOT, say: () => undefined } as unknown as MetaCtx;
    expect(whatsNew(m, 'en-US')).toBe('• Qatar offline.\n• iPhone: the next prayer in the car.');
    expect(whatsNew(m, 'ar-SA')).toBe('• آيفون: الصلاة التالية.');
    // Swedish has no note of its own for the App Store: Play's Swedish one.
    expect(whatsNew(m, 'sv')).toBe('• Qatar offline, på svenska.');
    // Turkish has nothing at all: the App Store's English note, not Play's.
    expect(whatsNew(m, 'tr')).toBe('• Qatar offline.\n• iPhone: the next prayer in the car.');
  });

  it('sends the App Store the notes without the Android line', async () => {
    const { w, m, writes } = listing();
    w.file(`${ROOT}/fastlane/metadata/android/en-US/changelogs/282.txt`, 'English notes\n• Android: only there.\n');
    await appstoreMetadataMain(m, []);
    expect(writes().some(r => r.url.includes('V-en-US') && String(r.body).includes('Android'))).toBe(false);
  });
});
