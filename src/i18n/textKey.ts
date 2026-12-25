/**
 * A KEY OF THE APP'S TEXTS, AS A TYPE. `t()` takes only keys that are in
 * locales/en.json (i18next.d.ts), so a key misspelled, or taken out of the
 * file while a screen still asks for it, stops the build: before, the screen
 * showed the key itself.
 *
 * A table of texts holds `TextKey`s. A key built from an id goes through
 * `keyUnder`, which checks its first part; that every id has its text is held
 * by the tests of whatever the ids come from.
 */
import type en from './locales/en.json';

type Leaves<T, P extends string> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Leaves<T[K], `${P}${K}.`>;
}[keyof T & string];
type Branches<T, P extends string> = {
  [K in keyof T & string]: T[K] extends string ? never : `${P}${K}` | Branches<T[K], `${P}${K}.`>;
}[keyof T & string];

/** Every key with a text, plural endings included. */
export type TextKey = Leaves<typeof en, ''>;
/** What a key may begin with: `hadith.book`, `prayer`. */
export type TextGroup = Branches<typeof en, ''>;

type At<T, G extends string> = G extends `${infer H}.${infer R}`
  ? H extends keyof T ? At<T[H], R> : never
  : G extends keyof T ? T[G] : never;
/**
 * The keys that begin with a group, found by walking to it. Picked out of all
 * three thousand with `Extract<TextKey, …>` they took the type check from a
 * second to fifty.
 */
type KeyUnder<G extends TextGroup> = Leaves<At<typeof en, G>, `${G}.`>;

/** `keyUnder('hadith.set', id, 'title')`: the text of `id` in that group. */
export function keyUnder<G extends TextGroup>(group: G, id: string, last?: string): KeyUnder<G> {
  return (last === undefined ? `${group}.${id}` : `${group}.${id}.${last}`) as KeyUnder<G>;
}
