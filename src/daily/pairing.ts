/**
 * Which backgrounds are recommended for which card (docs/daily-cards-plan.md §2.5).
 *
 * One table. A pick's own `scene` comes first, then its area's categories,
 * then the calm textures, which suit everything. In the picker these come
 * first, labelled Recommended; every category stays open to choose. There is
 * no code path here, or anywhere, that loads an image from outside the
 * manifest.
 */

export const BACKGROUND_CATEGORIES = ['night', 'dawn', 'sea', 'green', 'mountains', 'fields', 'space', 'textures'] as const;
export type BackgroundCategory = (typeof BACKGROUND_CATEGORIES)[number];

/** The ayah-of-the-day areas (scripts/quran/daily-list.js `AREAS`). */
export const AYAH_AREAS = ['mercy', 'gratitude', 'patience', 'trust', 'character', 'justice', 'signs', 'remembrance', 'knowledge', 'hope'] as const;
export type AyahArea = (typeof AYAH_AREAS)[number];

/**
 * §2.5's table, read by area. Justice is not in the table as first written:
 * it gets mountains (steadfastness, the scales set up like the mountains
 * set firm) and fields, decided 2026-12-15 (D39).
 */
export const AREA_CATEGORIES: Readonly<Record<AyahArea, readonly BackgroundCategory[]>> = {
  mercy: ['sea', 'green'],
  gratitude: ['green', 'fields'],
  patience: ['mountains'],
  trust: ['dawn', 'mountains'],
  character: ['fields'],
  justice: ['mountains', 'fields'],
  signs: ['night', 'sea', 'space'],
  remembrance: ['night'],
  knowledge: ['space'],
  hope: ['dawn'],
};

export function isBackgroundCategory(c: unknown): c is BackgroundCategory {
  return typeof c === 'string' && (BACKGROUND_CATEGORIES as readonly string[]).includes(c);
}

/**
 * The recommended categories for a card, in order, without repeats: the
 * pick's scene, its area's categories, and textures last. An unknown area or
 * scene contributes nothing (a list from a newer build than the app), so the
 * answer is never empty.
 */
export function recommendedCategories(area: string | undefined, scene?: string): BackgroundCategory[] {
  const out: BackgroundCategory[] = [];
  const add = (c: unknown) => {
    if (isBackgroundCategory(c) && !out.includes(c)) out.push(c);
  };
  add(scene);
  for (const c of (area && (AREA_CATEGORIES as Record<string, readonly BackgroundCategory[]>)[area]) || []) add(c);
  add('textures');
  return out;
}
