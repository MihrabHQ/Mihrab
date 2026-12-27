/**
 * A text's lines as the browser laid them out, for the fitting (`fit.ts`).
 * react-native-web has no `onTextLayout`: the card waited for the tafsir's
 * lines for ever, and the editor on Windows and Linux stood empty with the
 * tafsir on (2026-12-26). Each word is asked where it stands; a word lower
 * than the one before it begins a line.
 */
import type { Line } from './fit';

type Rects = { getClientRects(): ArrayLike<{ top: number; height: number }> };
type RangeLike = Rects & { setStart(n: unknown, o: number): void; setEnd(n: unknown, o: number): void };

export function webTextLines(element: unknown, lineHeight: number): Line[] {
  const el = element as { firstChild?: { data?: string } | null; ownerDocument?: { createRange(): RangeLike } } | null;
  const node = el?.firstChild;
  const text = node?.data;
  if (!text || !el?.ownerDocument) return [];
  const range = el.ownerDocument.createRange();
  const lines: Line[] = [];
  let top: number | null = null;
  for (const m of text.matchAll(/\S+\s*/g)) {
    range.setStart(node, m.index);
    range.setEnd(node, m.index + m[0].trimEnd().length);
    const r = range.getClientRects()[0];
    if (!r) continue;
    const last = lines[lines.length - 1];
    if (!last || top == null || r.top - top > r.height / 2) {
      lines.push({ text: m[0], height: lineHeight });
      top = r.top;
    } else last.text += m[0];
  }
  return lines;
}
