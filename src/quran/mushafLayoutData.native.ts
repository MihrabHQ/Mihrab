/**
 * The muṣḥaf's line data on the phones: a file beside the app's code
 * (1.4 MB for each of the two prints), and not inside it. It is read whole,
 * once, and a page is made out of its line the first time it is asked for —
 * as a module, six hundred pages of words were made to draw one.
 *
 * A file that is not there, or a line that is not a page, is an error and
 * not a blank page: the text of the Quran is not drawn from a guess.
 */
import { readTable } from '../native/Tables';
import type { RawPage } from './mushafLayout';

export type LayoutTable = 'mushafLayoutV2' | 'mushafLayoutV4';

const tables: Partial<Record<LayoutTable, readonly string[]>> = {};

/** The pages' lines: the file is a JSON array with a page on each line between the brackets. */
function lines(name: LayoutTable): readonly string[] {
  const have = tables[name];
  if (have) return have;
  const text = readTable(name);
  const rows = text?.split('\n') ?? [];
  if (rows[0] !== '[' || rows.length < 606) throw new Error(`${name}: ${text == null ? 'not in the app' : 'damaged'}`);
  return (tables[name] = rows);
}

/** Bring the table in, so that the first page does not wait for it. */
export function warmLayoutTable(name: LayoutTable): void {
  lines(name);
}

/** A page's lines, or null where the table has none. */
export function layoutPage(name: LayoutTable, page: number): RawPage | null {
  if (page < 1 || page > 604) return null;
  const row = lines(name)[page];
  if (row == null) return null;
  const entry = JSON.parse(row.endsWith(',') ? row.slice(0, -1) : row) as RawPage | null;
  if (entry && entry.p !== page) throw new Error(`${name}: page ${page} is damaged`);
  return entry;
}
