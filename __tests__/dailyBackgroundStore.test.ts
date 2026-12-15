/**
 * The background tiers' download store (docs/daily-cards-plan.md §2.4,
 * §11): resume, hash refusal, cumulative tiers, giving up on a dead
 * connection, against a fake file system and server.
 */
import { createBackgroundStore, tierFiles, tiersOf, GIVE_UP_AFTER, type ManifestItem, type StoreDeps } from '../src/daily/backgroundStore';

const crop = (file: string) => ({ file, sha256: `h-${file}`, bytes: file.length * 10 });
const item = (id: string, tier: ManifestItem['tier']): ManifestItem => ({
  id,
  category: 'sea',
  tier,
  crops: { portrait: crop(`${id}-p.webp`), landscape: crop(`${id}-l.webp`) },
});
const ITEMS = [item('s1', 'standard'), item('e1', 'extended'), item('e2', 'extended'), item('f1', 'full')];

function fake(opts: { bad?: Set<string>; down?: boolean } = {}) {
  const disk = new Map<string, { sha: string; bytes: number }>();
  const fetched: string[] = [];
  const deps: StoreDeps = {
    root: '/bg',
    exists: async p => disk.has(p),
    size: async p => disk.get(p)?.bytes ?? 0,
    sha256: async p => disk.get(p)!.sha,
    mkdir: async () => undefined,
    url: f => `https://mirror/${f}`,
    fetchTo: async (url, p) => {
      const file = url.slice('https://mirror/'.length);
      fetched.push(file);
      if (opts.down) throw new Error('offline');
      const c = ITEMS.flatMap(i => [i.crops.portrait, i.crops.landscape]).find(x => x.file === file)!;
      disk.set(p, { sha: opts.bad?.has(file) ? 'wrong' : c.sha256, bytes: c.bytes });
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
  return { deps, disk, fetched };
}

describe('the tiers', () => {
  it('are cumulative, and Standard downloads nothing', () => {
    expect(tiersOf('standard')).toEqual([]);
    expect(tiersOf('extended')).toEqual(['extended']);
    expect(tiersOf('full')).toEqual(['extended', 'full']);
    expect(tierFiles(ITEMS, 'extended').map(f => f.file)).toEqual(['e1-p.webp', 'e1-l.webp', 'e2-p.webp', 'e2-l.webp']);
    expect(tierFiles(ITEMS, 'full')).toHaveLength(6);
  });
});

describe('downloading a tier', () => {
  it('fetches each file once, checks its hash, and moves it into place', async () => {
    const { deps, disk, fetched } = fake();
    const store = createBackgroundStore(deps);
    const r = await store.download(ITEMS, 'extended');
    expect(r).toEqual({ done: 4, failed: [], stopped: 'complete' });
    expect(fetched.sort()).toEqual(['e1-l.webp', 'e1-p.webp', 'e2-l.webp', 'e2-p.webp']);
    expect([...disk.keys()].some(k => k.endsWith('.part'))).toBe(false);
    expect((await store.status(ITEMS, 'extended')).present).toBe(4);
  });

  it('resumes: what is on disk is not fetched again, and moving up fetches only what is new', async () => {
    const { deps, fetched } = fake();
    const store = createBackgroundStore(deps);
    await store.download(ITEMS, 'extended');
    fetched.length = 0;
    await store.download(ITEMS, 'extended');
    expect(fetched).toEqual([]);
    await store.download(ITEMS, 'full');
    expect(fetched.sort()).toEqual(['f1-l.webp', 'f1-p.webp']);
  });

  it('refuses a file whose hash does not match, and keeps nothing of it', async () => {
    const { deps, disk } = fake({ bad: new Set(['e2-p.webp']) });
    const r = await createBackgroundStore(deps).download(ITEMS, 'extended');
    expect(r.failed).toEqual(['e2-p.webp']);
    expect(r.done).toBe(3);
    expect(disk.has('/bg/e2-p.webp')).toBe(false);
    expect(disk.has('/bg/e2-p.webp.part')).toBe(false);
  });

  it('stops when the connection is gone rather than failing every file', async () => {
    const many = Array.from({ length: 20 }, (_, i) => item(`x${i}`, 'extended'));
    const { deps, fetched } = fake({ down: true });
    const r = await createBackgroundStore(deps).download(many, 'extended');
    expect(r.stopped).toBe('connection');
    expect(fetched.length).toBeLessThan(many.length * 2);
    expect(fetched.length).toBeGreaterThanOrEqual(GIVE_UP_AFTER);
  });

  it('deleting Full keeps Extended', async () => {
    const { deps } = fake();
    const store = createBackgroundStore(deps);
    await store.download(ITEMS, 'full');
    await store.remove(ITEMS, 'full');
    expect((await store.status(ITEMS, 'extended')).present).toBe(4);
    expect((await store.status(ITEMS, 'full')).present).toBe(4);
  });
});
