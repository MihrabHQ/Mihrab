/**
 * The daily cards' numbers, in one place (docs/daily-cards-plan.md §12.2).
 *
 * Starting values. The fit sweep may tune the type sizes, but never loosens
 * a cap without Hassan seeing the change.
 */

/** D1: the longest unit an ayah card holds. */
export const MAX_UNIT_AYAT = 5;

export const CARD_FORMATS = {
  '9:16': { w: 1080, h: 1920 },
  '4:5': { w: 1080, h: 1350 },
  '1:1': { w: 1080, h: 1080 },
  '16:9': { w: 1920, h: 1080 },
} as const;
export type CardFormat = keyof typeof CARD_FORMATS;

export const MAX_PAGES = 6;

/** The text block's share of the canvas: what it aims for, and where it stops. */
export const TEXT_BLOCK_AIM = 0.6;
export const TEXT_BLOCK_MAX = 0.72;

export const ARABIC_TO_TRANSLATION = 2.0;
export const ARABIC_LINE_HEIGHT = 2.0;

/** Type floors, px at export size. */
export const TYPE_FLOOR = { arabic: 44, translation: 26, tafsir: 24, credits: 20 } as const;

/** Ink (opacity) of each layer before §5's check. */
export const INK = { arabic: 1, translation: 0.88, tafsir: 0.88, surahName: 0.7, wordmark: 0.58, credits: 1, restingWord: 0.78 } as const;

/** WCAG contrast each kind of text must reach against what is behind it. */
export const CONTRAST = { body: 4.5, arabic: 3 } as const;

export const DIM_MAX = 0.85;
export const DIM_DEFAULT = 0.35;
/** Blur, px at export size (the export is 1080 px on its short side). */
export const BLUR_MAX = 24;
export const BLUR_DEFAULT = 0;

/** At the card's edges the shaped scrim is this fraction of its strength behind the text. */
export const SCRIM_EDGE = 0.45;

export const GRAIN = { opacity: 0.025, tile: 128, seed: 0x4d696872 } as const;
