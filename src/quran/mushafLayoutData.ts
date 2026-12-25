/**
 * The muṣḥaf's line data, a page at a time — in the browser and in the
 * tests, where the table is a module (the web build makes it a file of its
 * own: desktop/lazy-data-loader.js). On the phones: mushafLayoutData.native.ts.
 */
import type { RawPage } from './mushafLayout';

export type LayoutTable = 'mushafLayoutV2' | 'mushafLayoutV4';

const tables: Partial<Record<LayoutTable, ReadonlyArray<RawPage | null>>> = {};

function table(name: LayoutTable): ReadonlyArray<RawPage | null> {
  return (tables[name] ??= (
    name === 'mushafLayoutV4' ? require('./data/mushafLayoutV4.json') : require('./data/mushafLayoutV2.json')
  ) as ReadonlyArray<RawPage | null>);
}

/** Bring the table in, so that the first page does not wait for it. */
export function warmLayoutTable(name: LayoutTable): void {
  table(name);
}

/** A page's lines, or null where the table has none. */
export function layoutPage(name: LayoutTable, page: number): RawPage | null {
  return table(name)[page - 1] ?? null;
}
