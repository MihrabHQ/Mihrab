/**
 * When the Arabic and the translation do not fit (docs/daily-cards-plan.md
 * §4.3; Hassan's rule, 2026-12-16):
 *
 *   1. The card is offered only in the shapes where it fits. The shape
 *      asked for is tried first, then the others from the most room to the
 *      least; a shape found too long is shown, but cannot be chosen.
 *   2. Only when no shape holds it (26:78–82 in Turkish, of 8,996 daily
 *      cards) is it split over two cards, between ayat, in the shape asked
 *      for. The text is never cut or shortened: a range is a unit chosen
 *      for every language, and the translation is shown as published.
 *
 * The fit sweep counted, per shape, the cards that did not fit: 1:1 the
 * most (10), then 4:5 (2), 16:9 and 9:16 (1 each). That is the order here.
 */
import type { CardFormat } from '../constants';
import type { CardType } from './CardView';

export const SHAPE_ORDER: readonly CardFormat[] = ['9:16', '16:9', '4:5', '1:1'];

/** The shape to lay out: the one asked for, unless it was found too long, then the next that was not. */
export function shapeFor(wanted: CardFormat, tooLong: readonly CardFormat[]): { format: CardFormat; noShapeFits: boolean } {
  if (!tooLong.includes(wanted)) return { format: wanted, noShapeFits: false };
  const next = SHAPE_ORDER.find(f => !tooLong.includes(f));
  return next ? { format: next, noShapeFits: false } : { format: wanted, noShapeFits: true };
}

/**
 * Where the second card begins: the ayah that splits the Arabic most
 * evenly by length, never leaving a card empty. Null for a single ayah,
 * which cannot be split between ayat.
 */
export function splitPoint(arabic: readonly { ayah: number; text: string }[]): number | null {
  if (arabic.length < 2) return null;
  const total = arabic.reduce((n, a) => n + a.text.length, 0);
  let run = 0;
  let best = 1;
  let bestGap = Infinity;
  for (let i = 1; i < arabic.length; i++) {
    run += arabic[i - 1]!.text.length;
    const gap = Math.abs(total / 2 - run);
    if (gap < bestGap) {
      bestGap = gap;
      best = i;
    }
  }
  return arabic[best]!.ayah;
}

/** The two cards of a split share one type size, the smaller at each layer, so they read as a pair. */
export function smallerType(a: CardType, b: CardType): CardType {
  return {
    arabic: Math.min(a.arabic, b.arabic),
    translation: Math.min(a.translation, b.translation),
    tafsir: Math.min(a.tafsir, b.tafsir),
    credits: Math.min(a.credits, b.credits),
    // Two halves of one card stand alike.
    ...(a.framed && b.framed ? { framed: true } : {}),
  };
}
