/**
 * The downloaded background tiers, kept quick: the disk is read with one
 * listing, a failed file is tried once more, and six run at a time.
 */
import fs from 'fs';
import path from 'path';
import { POOL, TRIES, createBackgroundStore, tierFiles, type ManifestItem, type StoreDeps } from '../src/daily/backgroundStore';
import manifest from '../assets/backgrounds/manifest.json';

const item = (id: string, tier: ManifestItem['tier']): ManifestItem => ({
  id,
  category: 'night',
  tier,
  crops: {
    portrait: { file: `${id}-p.webp`, sha256: `sha-${id}-p`, bytes: 100 },
    landscape: { file: `${id}-l.webp`, sha256: `sha-${id}-l`, bytes: 200 },
  },
});
const ITEMS = [item('e1', 'extended'), item('e2', 'extended'), item('f1', 'full')];
const ALL = ITEMS.flatMap(i => [i.crops.portrait, i.crops.landscape]);

function fake(opts: { failFirst?: Set<string>; list?: boolean } = {}) {
  const disk = new Map<string, { sha: string; bytes: number }>();
  const asked = { exists: 0, size: 0, list: 0 };
  const fetched: string[] = [];
  const deps: StoreDeps = {
    root: '/bg',
    exists: async p => (asked.exists++, disk.has(p)),
    size: async p => (asked.size++, disk.get(p)?.bytes ?? 0),
    ...(opts.list === false
      ? {}
      : {
          list: async () => (
            asked.list++, [...disk].filter(([p]) => !p.endsWith('.part')).map(([p, v]) => ({ name: p.slice('/bg/'.length), size: v.bytes }))
          ),
        }),
    sha256: async p => disk.get(p)!.sha,
    mkdir: async () => undefined,
    url: f => `https://mirror/${f}`,
    fetchTo: async (url, p) => {
      const file = url.slice('https://mirror/'.length);
      const first = !fetched.includes(file);
      fetched.push(file);
      if (first && opts.failFirst?.has(file)) throw new Error('dropped');
      const c = ALL.find(x => x.file === file)!;
      disk.set(p, { sha: c.sha256, bytes: c.bytes });
      return 200;
    },
    mv: async (a, b) => {
      disk.set(b, disk.get(a)!);
      disk.delete(a);
    },
    unlink: async p => {
      disk.delete(p);
    },
  };
  return { deps, disk, fetched, asked };
}

describe('what is on disk is read with one listing', () => {
  it('for a tier\'s status, however many files it has', async () => {
    const { deps, asked } = fake();
    const store = createBackgroundStore(deps);
    await store.download(ITEMS, 'full');
    asked.exists = asked.size = asked.list = 0;
    expect(await store.status(ITEMS, 'full')).toEqual({ files: 6, present: 6, bytes: 900, presentBytes: 900 });
    expect(asked).toEqual({ exists: 0, size: 0, list: 1 });
  });

  it('for many photos\' paths at once, as the editor asks', async () => {
    const { deps, asked } = fake();
    const store = createBackgroundStore(deps);
    await store.download(ITEMS, 'extended');
    asked.exists = asked.size = asked.list = 0;
    expect(await store.localPaths(ALL)).toEqual(['/bg/e1-p.webp', '/bg/e1-l.webp', '/bg/e2-p.webp', '/bg/e2-l.webp', null, null]);
    expect(asked).toEqual({ exists: 0, size: 0, list: 1 });
  });

  it('a file of the wrong size is not there', async () => {
    const { deps, disk } = fake();
    const store = createBackgroundStore(deps);
    disk.set('/bg/e1-p.webp', { sha: 'x', bytes: 7 });
    expect(await store.localPaths([ALL[0]])).toEqual([null]);
  });

  it('a device with no listing is asked file by file, with the same answer', async () => {
    const { deps } = fake({ list: false });
    const store = createBackgroundStore(deps);
    await store.download(ITEMS, 'extended');
    expect((await store.status(ITEMS, 'full')).present).toBe(4);
    expect((await store.localPaths(ALL)).filter(Boolean)).toHaveLength(4);
  });

  it('a folder that cannot be listed is an empty one', async () => {
    const { deps } = fake();
    deps.list = async () => {
      throw new Error('no such folder');
    };
    expect((await createBackgroundStore(deps).status(ITEMS, 'full')).present).toBe(0);
  });
});

describe('a dropped file', () => {
  it('is tried once more before it counts, and the tier comes out whole', async () => {
    const { deps, fetched } = fake({ failFirst: new Set(['e2-p.webp']) });
    const r = await createBackgroundStore(deps).download(ITEMS, 'extended');
    expect(r).toEqual({ done: 4, failed: [], stopped: 'complete' });
    expect(fetched.filter(f => f === 'e2-p.webp')).toHaveLength(TRIES);
  });
});

describe('the numbers', () => {
  it('six at a time, two tries', () => {
    expect(POOL).toBe(6);
    expect(TRIES).toBe(2);
  });

  it('the phone gives the store a listing', () => {
    const src = fs.readFileSync(path.join(__dirname, '../src/daily/backgroundStoreDevice.ts'), 'utf8');
    expect(src).toContain('list: async p =>');
    expect(src).toContain('fs.lstat(p)');
  });

  it('the editor and the downloads page ask once, not once a file', () => {
    const editor = fs.readFileSync(path.join(__dirname, '../src/daily/card/CardEditorScreen.tsx'), 'utf8');
    const section = fs.readFileSync(path.join(__dirname, '../src/daily/BackgroundDownloadsSection.tsx'), 'utf8');
    expect(editor).toContain('backgroundStore.localPaths(');
    expect(editor).not.toContain('backgroundStore.localPath(');
    expect(section).toContain('backgroundStore.localPaths(own)');
  });

  it('what the two tiers come to, so a change in them is seen', () => {
    const items = (manifest as unknown as { items: ManifestItem[] }).items;
    const mb = (tier: 'extended' | 'full') => tierFiles(items, tier).reduce((s, f) => s + f.bytes, 0) / 1e6;
    expect(tierFiles(items, 'extended')).toHaveLength(132);
    expect(tierFiles(items, 'full')).toHaveLength(378);
    expect(mb('extended')).toBeLessThan(40);
    expect(mb('full')).toBeLessThan(125);
  });
});
