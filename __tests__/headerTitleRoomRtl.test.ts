/**
 * The muṣḥaf's header had no surah name on an Android phone set to Arabic or
 * Urdu (found 28 Dec 2026, in 3.0.1; the same page on an English phone had it).
 *
 * react-native-screens tells the layout how much of the bar is taken before
 * the title from the `left` of the item at its start. With the bar laid out
 * right to left that item stands on the right, so most of the bar's width was
 * taken for padding and the title was given none.
 *
 * The cure is in the library's patch, Kotlin a Jest run cannot execute. What
 * is held here is that the patch still carries it.
 */
import { readFileSync } from 'fs';
import path from 'path';

const patch = readFileSync(path.join(__dirname, '..', 'patches', 'react-native-screens+4.28.0.patch'), 'utf8');

it('counts the room before the title from the edge the bar starts at', () => {
  expect(patch).toMatch(/^-\s+configSubviews\.firstOrNull \{ it\.type === ScreenStackHeaderSubview\.Type\.LEFT \}\?\.left$/m);
  expect(patch).toMatch(/^\+\s+\?\.let \{ if \(toolbar\.layoutDirection == LAYOUT_DIRECTION_RTL\) toolbar\.width - it\.right else it\.left \}$/m);
});
