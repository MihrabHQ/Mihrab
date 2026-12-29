/** How wide a word is before it is drawn, for deciding a layout: near enough, and never under. */
function charWidth(c: string): number {
  const code = c.codePointAt(0) ?? 0;
  if (code >= 0x2e80) return 1; // CJK
  // Written over, under or against the letter before: Bengali and Hindi vowels, Arabic vowel signs.
  if (/\p{Mn}/u.test(c)) return 0;
  if (/\p{Mc}/u.test(c)) return 0.34;
  if (code >= 0x0900 && code <= 0x0dff) return 0.66; // Devanagari, Bengali
  if (code >= 0x0600 && code <= 0x06ff) return 0.52; // Arabic, Urdu
  if (/[0-9]/.test(c)) return 0.6;
  if (/[ .,:'’ilIjtfr|]/.test(c)) return 0.34;
  if (/[mwMWЖШЩЮжшщюм]/.test(c)) return 0.88;
  if (c !== c.toLowerCase()) return 0.66;
  return 0.53;
}

/** A line of text's width, near enough and never under: letters are not measured before they are drawn. */
export function textWidth(text: string, size: number): number {
  let w = 0;
  for (const c of text) w += charWidth(c);
  return w * size * 1.04;
}

