/**
 * The recitation model's pins, manifest check and capability
 * (docs/quran-recite-build.md §3.6).
 */
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';
import { MIRROR_TAGS } from '../src/config/mirrors';
import { FOLLOWER_VERSION } from '../src/quran/recite/constants';
import {
  capabilityOf, manifestProblem, storeCapability, storedCapability,
} from '../src/quran/recite/reciteStore';
import { RECITE_FILES, reciteMirrorUrl } from '../src/quran/recite/reciteSource';

const FX = path.join(__dirname, 'fixtures/recite');
const read = (n: string) => fs.readFileSync(path.join(FX, n));

describe('the pins', () => {
  test.each(['recite-model.json', 'tokens.txt', 'NOTICE'])('%s is the pinned file', name => {
    const pin = RECITE_FILES.find(f => f.name === name)!;
    const bytes = read(name);
    expect(bytes.length).toBe(pin.bytes);
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(pin.sha256);
  });

  test("the manifest's model is the pinned model", () => {
    const m = JSON.parse(read('recite-model.json').toString('utf8'));
    const pin = RECITE_FILES.find(f => f.name === 'model.int8.onnx')!;
    expect(m.files['model.int8.onnx']).toEqual({ sha256: pin.sha256, bytes: pin.bytes });
  });

  test('every file comes from the recite mirror tag', () => {
    expect(MIRROR_TAGS.recite).toBe('data-recite-v1');
    for (const f of RECITE_FILES) expect(reciteMirrorUrl(f)).toContain(`/data-recite-v1/${f.name}`);
  });
});

describe('the manifest', () => {
  const manifest = JSON.parse(read('recite-model.json').toString('utf8'));
  const tokens = read('tokens.txt').toString('utf8');

  test('the published one is accepted', () => {
    expect(manifest.follower.version).toBe(FOLLOWER_VERSION);
    expect(manifestProblem(manifest, tokens)).toBeNull();
  });

  test('a newer follower, another model or other tokens are refused', () => {
    expect(manifestProblem({ ...manifest, follower: { version: 2 } }, tokens)).toMatch(/follower 2/);
    expect(manifestProblem({ ...manifest, id: 'other' }, tokens)).toBe('not this model');
    expect(manifestProblem(manifest, tokens.replace('ي 29', 'ى 29'))).toBe('tokens differ');
    expect(manifestProblem(null, tokens)).toBe('not this model');
  });
});

describe('what this phone can do', () => {
  test('the benchmark decides', () => {
    expect(capabilityOf(0.12)).toBe('live');
    expect(capabilityOf(0.25)).toBe('live');
    expect(capabilityOf(0.6)).toBe('per-pause');
    expect(capabilityOf(1.4)).toBe('no');
    expect(capabilityOf(NaN)).toBe('no');
  });

  test('kept per app version; an update measures again', async () => {
    expect(await storedCapability('2.43.0')).toBe('unknown');
    expect(await storeCapability('2.43.0', 0.6)).toBe('per-pause');
    expect(await storedCapability('2.43.0')).toBe('per-pause');
    expect(await storedCapability('2.44.0')).toBe('unknown');
  });
});
