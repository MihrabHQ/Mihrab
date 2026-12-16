/**
 * What a card is of, and what the reader chose for it
 * (docs/daily-cards-plan.md §12.3).
 */
import { CARD_FORMATS, type CardFormat, DIM_DEFAULT, DIM_MAX, BLUR_MAX } from './constants';

export type CardSubject =
  | {
      kind: 'ayah';
      surah: number;
      /** The reader's own numbering (§1.7). */
      from: number;
      to: number;
      daily?: { area: string; scene?: string; anchor?: number };
    }
  | { kind: 'hadith'; id: string; daily?: { area: string; scene?: string } };

export type CardStyle = 'atmospheric' | 'paper' | 'glass';

/** Remembered between cards, additive, in `QuranPrefs.cardEditor`. The background is not: it is chosen fresh. */
export type CardChoices = {
  format: CardFormat | 'auto';
  style: CardStyle;
  /** 0 = black … 1 = white, or follow the background (§5). */
  tone: number | 'auto';
  dim: number;
  /** px at the export size. */
  blur: number;
  translation: boolean;
  tafsir: boolean;
  tafsirEdition?: string;
  mode: 'still' | 'video';
  reciter?: string;
  /** The language of an ayah card's translation and tafsir; absent: the reader's own (card/cardLanguage.ts). */
  language?: string;
  /** The same for a hadith card's translation and explanation: a different shelf, so a different choice. */
  hadithLanguage?: string;
  /** The picture last chosen, for ayah and hadith cards alike, and the picker row it was chosen from. */
  background?: string;
  backgroundCategory?: string;
};

export const DEFAULT_CARD_CHOICES: CardChoices = {
  format: 'auto',
  style: 'atmospheric',
  tone: 'auto',
  dim: DIM_DEFAULT,
  blur: 0,
  translation: true,
  tafsir: false,
  mode: 'still',
};

const num = (v: unknown, lo: number, hi: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fallback;

/**
 * Choices read back from storage, every field checked: a blob from another
 * build, or a value no build wrote, falls back field by field and never
 * breaks the editor.
 */
export function coerceCardChoices(v: unknown): CardChoices {
  const r = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const d = DEFAULT_CARD_CHOICES;
  return {
    format: r.format === 'auto' || (typeof r.format === 'string' && r.format in CARD_FORMATS) ? (r.format as CardChoices['format']) : d.format,
    style: r.style === 'paper' || r.style === 'glass' || r.style === 'atmospheric' ? r.style : d.style,
    tone: r.tone === 'auto' ? 'auto' : typeof r.tone === 'number' && Number.isFinite(r.tone) ? num(r.tone, 0, 1, 1) : d.tone,
    dim: num(r.dim, 0, DIM_MAX, d.dim),
    blur: num(r.blur, 0, BLUR_MAX, d.blur),
    translation: typeof r.translation === 'boolean' ? r.translation : d.translation,
    tafsir: typeof r.tafsir === 'boolean' ? r.tafsir : d.tafsir,
    ...(typeof r.tafsirEdition === 'string' && r.tafsirEdition ? { tafsirEdition: r.tafsirEdition } : {}),
    mode: r.mode === 'video' ? 'video' : 'still',
    ...(typeof r.reciter === 'string' && r.reciter ? { reciter: r.reciter } : {}),
    ...(typeof r.language === 'string' && /^[a-z]{2,3}$/.test(r.language) ? { language: r.language } : {}),
    ...(typeof r.hadithLanguage === 'string' && /^[a-z]{2,3}$/.test(r.hadithLanguage) ? { hadithLanguage: r.hadithLanguage } : {}),
    ...(typeof r.background === 'string' && /^[a-z0-9-]{3,40}$/.test(r.background) ? { background: r.background } : {}),
    ...(typeof r.backgroundCategory === 'string' && /^[a-z]{2,20}$/.test(r.backgroundCategory) ? { backgroundCategory: r.backgroundCategory } : {}),
  };
}
