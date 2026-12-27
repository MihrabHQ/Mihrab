/**
 * The lit word's colour, and how the words round it rest (Dec 2026).
 *
 * The word being recited was a fixed gold over white text: darker than the
 * words beside it (201 against 241, measured in a 29:69 video), so it stood
 * out by hue alone, and over a warm or green picture not by much. Now the
 * Arabic rests a little dimmed while a video plays (`INK.restingWord`),
 * what has been recited returns to full ink, and the word being recited is
 * the brightest thing on the card:
 *
 *   light text, cool picture (night, sea, space)   a bright gold
 *   light text, warm or green picture              a pale, warm yellow — gold
 *                                                  blends into amber and leaf,
 *                                                  and a near-white was hard
 *                                                  to tell from the recited
 *                                                  words beside it
 *   dark text (Paper's cream page, a pale photo)   a deep amber-brown
 */
export const HIGHLIGHT = { gold: '#FFD97A', warmWhite: '#FFF1B8', deep: '#8A5A00' } as const;

/** Hue in degrees (0–360) and saturation (0–1) of a #rrggbb colour. */
function hueOf(hex: string): { h: number; s: number } {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  if (!m) return { h: 0, s: 0 };
  const at = (x = '') => parseInt(x, 16) / 255;
  const r = at(m[1]), g = at(m[2]), b = at(m[3]);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d === 0) return { h: 0, s: 0 };
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s: d / max };
}

/**
 * `lightText`: the card's tone is on the white side. `ground`: the
 * picture's own dark hue (a background's `scrim`), which is the colour the
 * text sits over.
 */
export function highlightFor(lightText: boolean, ground: string | undefined): string {
  if (!lightText) return HIGHLIGHT.deep;
  const { h, s } = hueOf(ground ?? '');
  // Reds through greens (345°…170°), where there is colour to speak of.
  const warm = s > 0.18 && (h >= 345 || h <= 170);
  return warm ? HIGHLIGHT.warmWhite : HIGHLIGHT.gold;
}

/** A word comes up over this long and goes over that, so the light moves with the voice and does not blink. */
export const WORD_FADE = { inMs: 90, outMs: 160 } as const;
