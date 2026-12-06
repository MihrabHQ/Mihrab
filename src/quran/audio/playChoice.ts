/**
 * What was last played in each surah from the ayah sheet's Play section.
 *
 * Someone memorising al-Mulk 5–12 over a week sets that range once. The
 * next time the sheet opens on an ayah inside it, the range is already
 * there. Kept on this device only and apart from the synced preferences:
 * it is where one person's hand was last, not a setting.
 */
import AsyncStorage from '../../storage/appStorage';

export type PlayChoice = { mode: 'range' | 'surah'; from: number; to: number };

const KEY = 'mihrab.quran.playChoice.v1';
/** One per surah at most; the oldest go first if a file somehow grows past that. */
const MAX = 114;

let choices: Record<string, PlayChoice> | null = null;
let loading: Promise<void> | null = null;

function valid(c: unknown): c is PlayChoice {
  const v = c as PlayChoice | null;
  return (
    v != null &&
    (v.mode === 'range' || v.mode === 'surah') &&
    Number.isInteger(v.from) &&
    Number.isInteger(v.to) &&
    v.from >= 1 &&
    v.to >= v.from
  );
}

/** Read the file once. Resolves when `playChoiceFor` can answer. */
export function hydratePlayChoices(): Promise<void> {
  if (choices) return Promise.resolve();
  loading ??= AsyncStorage.getItem(KEY)
    .then(raw => {
      const parsed: unknown = raw ? JSON.parse(raw) : {};
      const out: Record<string, PlayChoice> = {};
      if (parsed && typeof parsed === 'object') {
        for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
          if (/^\d{1,3}$/.test(k) && valid(v)) out[k] = { mode: v.mode, from: v.from, to: v.to };
        }
      }
      choices = { ...out, ...(choices ?? {}) };
    })
    .catch(() => {
      choices = choices ?? {};
    });
  return loading;
}

/** The last choice in this surah, once hydrated; null before that or when there is none. */
export function playChoiceFor(surah: number): PlayChoice | null {
  return choices?.[String(surah)] ?? null;
}

export function rememberPlayChoice(surah: number, choice: PlayChoice): void {
  if (!valid(choice)) return;
  const next = { ...(choices ?? {}) };
  delete next[String(surah)];
  next[String(surah)] = choice; // re-inserted last: the newest
  const keys = Object.keys(next);
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX))) delete next[k];
  choices = next;
  void AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => undefined);
}

/** Tests only. */
export function _resetPlayChoicesForTests(): void {
  choices = null;
  loading = null;
}
