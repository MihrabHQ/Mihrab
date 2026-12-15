/**
 * The card backgrounds' download tiers (docs/daily-cards-plan.md §2.4,
 * §12.7): Standard ships in the app; Extended and Full are downloaded,
 * photo by photo, from Mihrab's own GitHub release
 * (`data-backgrounds-v1`), the only host. Modelled on the per-ayah audio:
 *
 *   - a tier is not an archive but its photos' crop files (each about
 *     150–250 KB), fetched by a pool of four;
 *   - each file goes to `<name>.part`, its SHA-256 is checked against the
 *     manifest, and only then is it moved into place; a file whose hash
 *     does not match is deleted and counted as failed, never kept;
 *   - the files already on disk (and right) are the resume: a second run
 *     fetches only what is missing;
 *   - eight failures in a row stop the run (the connection is gone, not
 *     the files), as the audio store does.
 *
 * The tiers are cumulative: Full fetches Extended's files too, and moving up
 * from Extended fetches only what is new. Deleting Full keeps Extended.
 *
 * The file operations come in as `StoreDeps` so the logic is tested with a
 * fake (`__tests__/dailyBackgroundStore.test.ts`); `backgroundStore` below
 * is the real one, on react-native-blob-util.
 */
export type Tier = 'standard' | 'extended' | 'full';

export type ManifestCrop = { file: string; sha256: string; bytes: number };
export type ManifestItem = {
  id: string;
  category: string;
  tier: Tier;
  crops: { portrait: ManifestCrop; landscape: ManifestCrop; thumb?: ManifestCrop };
};

export type StoreDeps = {
  root: string;
  exists(path: string): Promise<boolean>;
  size(path: string): Promise<number>;
  sha256(path: string): Promise<string>;
  mkdir(path: string): Promise<void>;
  /** Fetch `url` to `path`; resolves the HTTP status. */
  fetchTo(url: string, path: string): Promise<number>;
  mv(from: string, to: string): Promise<void>;
  unlink(path: string): Promise<void>;
  url(file: string): string;
};

export const POOL = 4;
export const GIVE_UP_AFTER = 8;

/** The downloaded tiers a tier includes (Standard is in the app). */
export function tiersOf(tier: Tier): Tier[] {
  return tier === 'full' ? ['extended', 'full'] : tier === 'extended' ? ['extended'] : [];
}

/** The crop files a tier needs on disk, in manifest order. */
export function tierFiles(items: readonly ManifestItem[], tier: Tier): ManifestCrop[] {
  const want = new Set(tiersOf(tier));
  return items.filter(i => want.has(i.tier)).flatMap(i => [i.crops.portrait, i.crops.landscape]);
}

export type TierStatus = { files: number; present: number; bytes: number; presentBytes: number };
export type RunResult = { done: number; failed: string[]; stopped: 'complete' | 'cancelled' | 'connection' };

export function createBackgroundStore(deps: StoreDeps) {
  const pathOf = (f: ManifestCrop) => `${deps.root}/${f.file}`;
  /** In place and the right size: what is on disk is trusted after its hash was checked on the way in. */
  const present = async (f: ManifestCrop) => (await deps.exists(pathOf(f))) && (await deps.size(pathOf(f))) === f.bytes;
  let cancelled = false;

  async function status(items: readonly ManifestItem[], tier: Tier): Promise<TierStatus> {
    const files = tierFiles(items, tier);
    let n = 0;
    let b = 0;
    for (const f of files) {
      if (await present(f)) {
        n++;
        b += f.bytes;
      }
    }
    return { files: files.length, present: n, bytes: files.reduce((s, f) => s + f.bytes, 0), presentBytes: b };
  }

  async function fetchOne(f: ManifestCrop): Promise<boolean> {
    const to = pathOf(f);
    const part = `${to}.part`;
    try {
      const st = await deps.fetchTo(deps.url(f.file), part);
      if (st !== 200 || (await deps.sha256(part)) !== f.sha256) {
        await deps.unlink(part).catch(() => undefined);
        return false;
      }
      await deps.unlink(to).catch(() => undefined);
      await deps.mv(part, to);
      return true;
    } catch {
      await deps.unlink(part).catch(() => undefined);
      return false;
    }
  }

  async function download(items: readonly ManifestItem[], tier: Tier, onProgress?: (done: number, of: number) => void): Promise<RunResult> {
    cancelled = false;
    await deps.mkdir(deps.root);
    const all = tierFiles(items, tier);
    const todo: ManifestCrop[] = [];
    for (const f of all) if (!(await present(f))) todo.push(f);
    let done = all.length - todo.length;
    const failed: string[] = [];
    let streak = 0;
    let stopped: RunResult['stopped'] = 'complete';
    onProgress?.(done, all.length);
    let next = 0;
    const worker = async () => {
      while (next < todo.length) {
        if (cancelled) {
          stopped = 'cancelled';
          return;
        }
        if (streak >= GIVE_UP_AFTER) {
          stopped = 'connection';
          return;
        }
        const f = todo[next++];
        if (await fetchOne(f)) {
          streak = 0;
          done++;
          onProgress?.(done, all.length);
        } else {
          streak++;
          failed.push(f.file);
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(POOL, todo.length) }, worker));
    return { done, failed, stopped };
  }

  /** Delete what this tier adds over the one below it (Full keeps Extended's files). */
  async function remove(items: readonly ManifestItem[], tier: Tier): Promise<void> {
    const keep = new Set(tierFiles(items, tier === 'full' ? 'extended' : 'standard').map(f => f.file));
    for (const f of tierFiles(items, tier)) if (!keep.has(f.file)) await deps.unlink(pathOf(f)).catch(() => undefined);
  }

  /** The local file of a downloaded crop, or null. */
  async function localPath(f: ManifestCrop): Promise<string | null> {
    return (await present(f)) ? pathOf(f) : null;
  }

  return { status, download, remove, localPath, cancel: () => (cancelled = true) };
}
