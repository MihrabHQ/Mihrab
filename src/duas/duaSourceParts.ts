/**
 * What a dua's `source` says, in the three places a card says it: how the
 * dua is said (above the Arabic), where it is from (under it), and who
 * graded its hadith (behind a tap, where they differ).
 *
 * `source` stays one string: it is what is shared, searched and checked
 * (`scripts/hadith/check-duas.ts`), and nothing of it is left out here
 * (`__tests__/duaSourceParts.test.ts`).
 */
export type DuaSourceParts = { from: string; note: string | null; grades: string | null };

/** After the dash, these say more of where it is from, not how it is said. */
const MORE_OF_THE_SOURCE = /^(narrated by|Sunan |Musannaf |al-Mahamiliyyat|and \d|see |the opening bismillah|seven times: )/;
const BOOK = /^(Quran|Sahih|Sunan|Jami|Muwatta|Musnad|al-Shafiʿi,) /;

const unstopped = (s: string) => s.replace(/\.$/, '');

export function sourceParts(source: string): DuaSourceParts {
  const graded = /\s*(?:—\s)?(Graded .+)$/.exec(source);
  const grades = graded?.[1] ?? null;
  const rest = unstopped((graded ? source.slice(0, graded.index) : source).trim());
  const as = (from: string, note: string | null): DuaSourceParts => ({ from: unstopped(from), note, grades });

  const dash = rest.indexOf(' — ');
  if (dash > 0) {
    const [before, after] = [rest.slice(0, dash), rest.slice(dash + 3)];
    // "Whoever says this after eating … — Sunan Abi Dawud 4023"
    if (!BOOK.test(before) && BOOK.test(after)) return as(after, before);
    return BOOK.test(before) && !MORE_OF_THE_SOURCE.test(after) ? as(before, after) : as(rest, null);
  }
  // "Sahih Muslim 1342. Recite when setting off …"
  const told = /^(Sahih [\w-]+ \d+)\. (.+)$/.exec(rest);
  if (told) return as(told[1]!, told[2]!);
  // "Quran 3:173, recited by … in distress (Sahih al-Bukhari 4563)"
  const said = /^(Quran [\d:]+), (recited by .+) (\(Sahih .+\))$/.exec(rest);
  if (said) return as(`${said[1]} ${said[3]}`, said[2]!);
  // "Quran 2:201, Sahih al-Bukhari 6389 (most-recited duʿāʾ of the Prophet)"
  const aside = /^(Quran .*\d|The Prophet ﷺ [^(]+) \(([^)]+)\)$/.exec(rest);
  if (aside && BOOK.test(aside[1]!) && !BOOK.test(aside[2]!)) return as(aside[1]!, aside[2]!);
  if (aside && !BOOK.test(aside[1]!)) return as(aside[2]!, aside[1]!);
  return as(rest, null);
}
