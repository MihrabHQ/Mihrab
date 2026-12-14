/**
 * A release cut while the last one is still waiting for App Review
 * (scripts/release/replacePending.ts), against a fake App Store Connect.
 * 2.45.0 did this by hand. Held here: nothing is cancelled until the new
 * build is VALID, the submission cancelled is the one that holds the
 * waiting version, the version is renamed only once Apple has let go of
 * it, and a version someone at Apple has open is left alone.
 */
import { generateKeyPairSync } from 'crypto';
import { Asc } from '../scripts/release/asc.ts';
import type { MetaCtx } from '../scripts/release/appstoreMetadata.ts';
import { NOT_VALID_YET, replacePendingMain } from '../scripts/release/replacePending.ts';
import { HOME, ROOT, World } from './fixtures/releaseWorld';

const BASE = 'https://api.appstoreconnect.apple.com';
const PEM = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ type: 'pkcs8', format: 'pem' }) as string;
const json = (data: unknown) => ({ text: JSON.stringify(data) });

function connect(opts: { state?: string; builds?: string[][]; afterCancel?: string; twin?: boolean; renameRefused?: boolean } = {}) {
  const w = new World();
  w.file(`${HOME}/.config/mihrab/asc.json`, JSON.stringify({ keyPath: '/k.p8', keyId: 'K', issuerId: 'I' }));
  w.file('/k.p8', PEM);
  w.url(`${BASE}/v1/apps?limit=10`, json({ data: [{ id: 'APP', attributes: { bundleId: 'com.hassan.prayerapp' } }] }));
  let state = opts.state ?? 'WAITING_FOR_REVIEW';
  w.url(`${BASE}/v1/apps/APP/appStoreVersions?limit=5`, () =>
    json({
      data: [
        { id: 'OLD', attributes: { platform: 'IOS', versionString: '2.27.1', appStoreState: state } },
        { id: 'SHIPPED', attributes: { platform: 'IOS', versionString: '2.27.0', appStoreState: 'READY_FOR_SALE' } },
        ...(opts.twin ? [{ id: 'TWIN', attributes: { platform: 'IOS', versionString: '2.28.0', appStoreState: 'PREPARE_FOR_SUBMISSION' } }] : []),
      ],
    }),
  );
  // One answer per ask; the last repeats.
  const builds = opts.builds ?? [['VALID']];
  let asked = 0;
  w.url(`${BASE}/v1/builds?filter[app]=APP&filter[preReleaseVersion.version]=2.28.0&limit=10`, () => {
    const now = builds[Math.min(asked++, builds.length - 1)];
    return json({ data: now.map(s => ({ attributes: { version: '301', processingState: s } })) });
  });
  // Two waiting submissions; only the second holds the version.
  w.url(
    `${BASE}/v1/reviewSubmissions?filter[app]=APP&filter[platform]=IOS&filter[state]=WAITING_FOR_REVIEW&limit=5`,
    json({ data: [{ id: 'OTHER' }, { id: 'HOLDS' }] }),
  );
  w.url(`${BASE}/v1/reviewSubmissions/OTHER/items?include=appStoreVersion&limit=20`, json({ data: [] }));
  w.url(
    `${BASE}/v1/reviewSubmissions/HOLDS/items?include=appStoreVersion&limit=20`,
    json({ data: [{ relationships: { appStoreVersion: { data: { id: 'OLD' } } } }] }),
  );
  w.url(`${BASE}/v1/reviewSubmissions/HOLDS`, req => {
    if (req.method === 'PATCH') state = opts.afterCancel ?? 'DEVELOPER_REJECTED';
    return json({ data: {} });
  });
  w.url(`${BASE}/v1/appStoreVersions/OLD`, req =>
    req.method === 'PATCH' && opts.renameRefused
      ? { status: 409, text: '{"errors":[{"detail":"version string must be greater"}]}' }
      : json({ data: { attributes: { appStoreState: state } } }),
  );
  const said: string[] = [];
  const m: MetaCtx = { asc: new Asc(w.io(), HOME), io: w.io(), root: ROOT, say: l => said.push(l) };
  const writes = () =>
    w.requests
      .filter(r => r.method === 'PATCH')
      .map(r => `${r.url.replace(BASE, '')} ${JSON.stringify(JSON.parse(String(r.body)).data.attributes)}`);
  return { w, m, said, writes };
}

describe('appstore-replace-pending', () => {
  it('with a VALID build: cancels the submission that holds the version, then renames that version', async () => {
    const { m, said, writes } = connect();
    expect(await replacePendingMain(m, ['2.28.0'])).toBe(0);
    expect(writes()).toEqual([
      '/v1/reviewSubmissions/HOLDS {"canceled":true}',
      '/v1/appStoreVersions/OLD {"versionString":"2.28.0"}',
    ]);
    expect(said.join('\n')).toContain('renamed 2.27.1 to 2.28.0');
    // The old What's New was never shown: said, so it is not lost twice.
    expect(said.join('\n')).toContain("2.27.1's What's New was never shown");
  });

  it('cancels nothing while the build is not VALID, and gives up when the wait runs out', async () => {
    const { w, m, writes } = connect({ builds: [['PROCESSING']] });
    expect(await replacePendingMain(m, ['2.28.0', '--wait-min', '5'])).toBe(NOT_VALID_YET);
    expect(writes()).toEqual([]);
    expect(w.slept).toBe(5 * 60_000);
    expect(w.err.join('\n')).toContain('2.27.1 stays in review, untouched');
  });

  it('waits for the build, a minute at a time, and goes on when it is VALID', async () => {
    const { w, m, writes } = connect({ builds: [[], ['PROCESSING'], ['VALID']] });
    expect(await replacePendingMain(m, ['2.28.0', '--wait-min', '60'])).toBe(0);
    expect(w.slept).toBe(2 * 60_000);
    expect(writes()).toHaveLength(2);
  });

  it('nothing waiting for review: nothing to do', async () => {
    const { m, said, writes } = connect({ state: 'READY_FOR_SALE' });
    expect(await replacePendingMain(m, ['2.28.0'])).toBe(0);
    expect(writes()).toEqual([]);
    expect(said).toEqual(['nothing waiting for review to replace']);
  });

  it('a version in review right now is left to a person', async () => {
    const { w, m, writes } = connect({ state: 'IN_REVIEW' });
    expect(await replacePendingMain(m, ['2.28.0'])).toBe(1);
    expect(writes()).toEqual([]);
    expect(w.err.join('\n')).toContain('not pulled from under the reviewer');
  });

  it('--dry-run says what it would do and writes nothing', async () => {
    const { m, said, writes } = connect();
    expect(await replacePendingMain(m, ['2.28.0', '--dry-run'])).toBe(0);
    expect(writes()).toEqual([]);
    expect(said).toEqual(['would cancel review submission HOLDS (2.27.1) and rename that version 2.28.0']);
  });

  it('a version Apple does not let go of is not renamed, and the message says what is left', async () => {
    const { w, m, writes } = connect({ afterCancel: 'WAITING_FOR_REVIEW' });
    expect(await replacePendingMain(m, ['2.28.0'])).toBe(1);
    expect(writes()).toEqual(['/v1/reviewSubmissions/HOLDS {"canceled":true}']);
    expect(w.err.join('\n')).toContain('rename it to 2.28.0 in App Store Connect');
  });

  it('a version already named X.Y.Z: refused before anything is cancelled', async () => {
    const { w, m, writes } = connect({ twin: true });
    expect(await replacePendingMain(m, ['2.28.0'])).toBe(1);
    expect(writes()).toEqual([]);
    expect(w.err.join('\n')).toContain('2.27.1 stays in review');
  });

  it('a rename Apple refuses says that the old one is already out of the queue', async () => {
    const { w, m, writes } = connect({ renameRefused: true });
    expect(await replacePendingMain(m, ['2.28.0'])).toBe(1);
    expect(writes()[0]).toBe('/v1/reviewSubmissions/HOLDS {"canceled":true}');
    expect(w.err.join('\n')).toMatch(/submission IS cancelled, and the rename to 2\.28\.0 was refused .*nothing is in review now/);
  });

  it('refuses a version that is not X.Y.Z', async () => {
    const { m, writes } = connect();
    expect(await replacePendingMain(m, ['v2.28'])).toBe(1);
    expect(writes()).toEqual([]);
  });
});
