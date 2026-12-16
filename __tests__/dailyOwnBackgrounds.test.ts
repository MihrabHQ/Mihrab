/**
 * Mihrab's own background pictures (scripts/backgrounds/generate): drawn, not
 * fetched, so each must be in the app whole — both crops, measured — and say
 * where it came from.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { STANDARD, THUMBS } from '../src/daily/backgroundAssets.generated';
import { BACKGROUND_CATEGORIES } from '../src/daily/pairing';

type Item = {
  id: string;
  category: string;
  tier: string;
  crops: Record<'portrait' | 'landscape' | 'thumb', { file: string; bytes: number; sha256: string }>;
  source: { url: string; author: string; licence: string; licenceEvidence: string };
  lum: Record<'portrait' | 'landscape', number[][]>;
  busy: Record<'portrait' | 'landscape', number[][]>;
};

const root = join(__dirname, '..');
const manifest = JSON.parse(readFileSync(join(root, 'assets/backgrounds/manifest.json'), 'utf8')) as { items: Item[] };
const sources = JSON.parse(readFileSync(join(root, 'scripts/backgrounds/sources.json'), 'utf8')) as { items: { id: string; keep: boolean | null; source?: { licence?: string } }[] };
const own = manifest.items.filter(i => i.source.licence === 'Mihrab');

describe("Mihrab's own backgrounds", () => {
  it('there are some, and every one sources.json keeps is built', () => {
    expect(own.length).toBeGreaterThanOrEqual(12);
    const kept = sources.items.filter(i => i.source?.licence === 'Mihrab' && i.keep === true).map(i => i.id).sort();
    expect(own.map(i => i.id).sort()).toEqual(kept);
  });

  it.each(own.map(i => [i.id, i] as const))('%s is in the app, both crops, with its measurements', (_id, item) => {
    expect(item.id).toMatch(/^m-[a-z-]+$/);
    expect(item.tier).toBe('standard');
    expect(BACKGROUND_CATEGORIES).toContain(item.category);
    expect(STANDARD[item.id]?.portrait).toBeDefined();
    expect(STANDARD[item.id]?.landscape).toBeDefined();
    expect(THUMBS[item.id]).toBeDefined();
    for (const o of ['portrait', 'landscape'] as const) {
      expect(item.crops[o].file).toBe(`${item.id}-${o[0]}.webp`);
      expect(readFileSync(join(root, 'assets/backgrounds/standard', item.crops[o].file)).length).toBe(item.crops[o].bytes);
      expect(item.lum[o]).toHaveLength(8);
      expect(item.busy[o].every(row => row.length === 8)).toBe(true);
    }
  });

  it.each(own.map(i => [i.id, i] as const))('%s says which drawing made it', (_id, item) => {
    expect(item.source.author).toBe('Mihrab');
    expect(item.source.url).toMatch(/^https:\/\/github\.com\/MihrabHQ\/Mihrab\/blob\/main\/scripts\/backgrounds\/generate\/[a-z0-9]+\.py$/);
    const file = item.source.url.split('/').pop() as string;
    const scene = /\(([a-z_]+)\)/.exec(item.source.licenceEvidence)?.[1];
    expect(scene).toBeDefined();
    expect(readFileSync(join(root, 'scripts/backgrounds/generate', file), 'utf8')).toContain(`def ${scene}(cv)`);
  });
});
