import {
  AREA_CATEGORIES,
  AYAH_AREAS,
  BACKGROUND_CATEGORIES,
  HADITH_AREA_CATEGORIES,
  recommendedCategories,
} from '../src/daily/pairing';

const list = require('../src/quran/daily-list.json');
const draft = require('../scripts/quran/daily-draft.json');
const hadithList = require('../src/hadith/daily-list.json');
const hadithDraft = require('../scripts/hadith/daily-card-draft.json');

describe('background pairing (plan §2.5)', () => {
  it('pairs every ayah area the list tooling knows, and no other', () => {
    expect([...list.areas].sort()).toEqual([...AYAH_AREAS].sort());
    for (const a of AYAH_AREAS) expect(AREA_CATEGORIES[a].length).toBeGreaterThan(0);
  });

  it('names only real categories', () => {
    for (const cats of Object.values(AREA_CATEGORIES)) {
      for (const c of cats) expect(BACKGROUND_CATEGORIES).toContain(c);
    }
  });

  it('puts the scene first, then the area, then textures, without repeats', () => {
    expect(recommendedCategories('signs', 'space')).toEqual(['space', 'night', 'sea', 'textures']);
    expect(recommendedCategories('hope')).toEqual(['dawn', 'textures']);
  });

  it('never answers empty, whatever a newer list holds', () => {
    expect(recommendedCategories('a-new-area', 'a-new-scene')).toEqual(['textures']);
    expect(recommendedCategories(undefined)).toEqual(['textures']);
  });

  it('knows every scene and area the draft uses', () => {
    for (const p of draft.picks) {
      expect(AYAH_AREAS).toContain(p.area);
      if (p.scene) expect(BACKGROUND_CATEGORIES).toContain(p.scene);
    }
  });

  it('pairs every hadith area, today\u2019s list and the cards\u2019 candidates alike', () => {
    const areas = new Set<string>([...hadithList.areas, ...hadithDraft.candidates.map((c: { area: string }) => c.area)]);
    for (const a of areas) expect({ a, cats: HADITH_AREA_CATEGORIES[a]?.length ?? 0 }).toMatchObject({ cats: expect.any(Number) });
    expect([...areas].filter(a => !HADITH_AREA_CATEGORIES[a])).toEqual([]);
    for (const cats of Object.values(HADITH_AREA_CATEGORIES)) for (const c of cats) expect(BACKGROUND_CATEGORIES).toContain(c);
    expect(recommendedCategories('269')).toEqual(['mountains', 'sea', 'textures']);
  });
});
