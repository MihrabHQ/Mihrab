/**
 * The reader's own order of a group of duas: the ones known by heart first,
 * the one being learnt under them. Kept as the ids of the group in the
 * hadith record (`duaOrder`), which has a time on it and so survives a sync.
 */
export type DuaMove = 'top' | 'up' | 'down';

/**
 * A group in the reader's order. What the order does not name — a dua added
 * in a later version, one starred since — comes after the one it follows in
 * the app's own order, and first where it follows none.
 */
export function arrange<T extends { id: string }>(duas: readonly T[], order: readonly string[] | undefined): T[] {
  if (!order?.length) return [...duas];
  const here = new Map(duas.map(d => [d.id, d]));
  const out = [...new Set(order)].flatMap(id => here.get(id) ?? []);
  const placed = new Set(out.map(d => d.id));
  duas.forEach((d, i) => {
    if (placed.has(d.id)) return;
    const before = i === 0 ? -1 : out.findIndex(x => x.id === duas[i - 1]!.id);
    out.splice(before + 1, 0, d);
    placed.add(d.id);
  });
  return out;
}

/** The ids with one of them moved; the same ids where it cannot go further. */
export function moved(ids: readonly string[], id: string, to: DuaMove): string[] {
  const from = ids.indexOf(id);
  const at = to === 'top' ? 0 : to === 'up' ? from - 1 : from + 1;
  if (from < 0 || at < 0 || at >= ids.length || at === from) return [...ids];
  const out = ids.filter(x => x !== id);
  out.splice(at, 0, id);
  return out;
}
