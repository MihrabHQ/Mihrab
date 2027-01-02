/**
 * What is said when something is logged: the dua that is said after that
 * prayer, or the reward its hadith names. Pure.
 *
 * ── THE RULE ──────────────────────────────────────────────────────────
 *
 *   • The prayer alone: a dua of that prayer leads.
 *   • Anything beside it (its sunnah, Duha, Witr, the night prayer, the
 *     congregation): the REWARD leads, the one that is about that very act
 *     where there is one, and a dua comes under it.
 *   • A fast: its reward; from Maghrib on, the dua of breaking it.
 *   • Late or made up: a dua for forgiveness, never a celebration. Missed:
 *     the dua alone, quietly.
 *   • Taking something back says nothing.
 *
 * A reward that rests on the congregation (Muslim 656, al-Bukhari 645) is
 * shown only for a prayer logged as prayed in congregation: the app does
 * not promise what the hadith does not.
 *
 * Which one of the several is `leastRecent`: the one shown longest ago, and
 * the more particular one first among those never shown.
 */
import type { JournalPrayer, LoggedStatus } from '../journal/journal';
import type { RewardId } from './rewards';

export type Card = { kind: 'dua' | 'reward'; id: string };

/** What one prayer's line, and its day, hold at a moment. */
export type LogState = {
  fard: LoggedStatus | null;
  congregation: boolean;
  /** The prayer's own sunnah, how many of its occasions. */
  sunnah: number;
  duha: boolean;
  witr: boolean;
  qiyam: number;
  /** Every sunnah of the day is kept. */
  complete: boolean;
  /** The day's fast. */
  fast: 'ramadan' | 'voluntary' | 'qadha' | null;
};

export const NOTHING_LOGGED: LogState = {
  fard: null,
  congregation: false,
  sunnah: 0,
  duha: false,
  witr: false,
  qiyam: 0,
  complete: false,
  fast: null,
};

/** What kind of day a fast is kept on; the more particular first. */
export type FastDay = 'arafah' | 'ashura' | 'shawwal' | 'white' | 'mondayThursday' | 'muharram' | null;

export type LogChange = {
  /** The prayer the tap was on; null for a fast logged by itself. */
  prayer: JournalPrayer | null;
  before: LogState;
  after: LogState;
  /** The day logged is a Friday: its Dhuhr is the Friday prayer for those who go. */
  friday: boolean;
  /** The Isha of the evening before was logged as prayed in congregation. */
  ishaBeforeInCongregation: boolean;
  /** The day's own Maghrib has come, and the day is today: the fast is being broken. */
  breakingFast: boolean;
  fastDay: FastDay;
};

/** One thing that was logged, for the line that names it. */
export type Logged = JournalPrayer | 'sunnah' | 'duha' | 'witr' | 'qiyam' | 'congregation' | 'fast';

export type Moment = {
  /** `reward` is highlighted; `quiet` is a prayer missed. */
  tone: 'dua' | 'reward' | 'quiet';
  logged: Logged[];
  /** Every sunnah of the day is now kept. */
  complete: boolean;
  rewards: RewardId[];
  duas: string[];
  /** A reward that was earned by exactly this and is shown whatever was shown before. */
  earned: RewardId | null;
};

const EVERY_PRAYER_DUAS = [
  'afterPrayer_astaghfirullah',
  'afterPrayer_allahumma_antas_salam',
  'afterPrayer_help_me',
  'afterPrayer_ayat_kursi',
  'afterPrayer_subhanallah_33',
  'afterPrayer_none_withholds',
  'afterPrayer_three_quls',
  'afterPrayer_day_raised',
  'afterPrayer_la_ilaha_illa_allah_completion',
  'afterPrayer_sincere',
  'afterPrayer_miserliness',
  'protection_disbelief_poverty',
  'afterPrayer_set_right',
] as const;

const PRAYER_DUAS: Partial<Record<JournalPrayer, readonly string[]>> = {
  Fajr: ['morning_05_ilm_nafi', 'morning_14_subhan_allah_adada_khalqih', 'afterPrayer_fire_seven'],
  Maghrib: ['afterPrayer_fire_seven'],
};

const FORGIVENESS = ['forgiveness_accept_repentance', 'prayer_end_wronged', 'forgiveness_sayyidul'] as const;

const ANY_PRAYER: readonly RewardId[] = ['river', 'expiate', 'prostrate', 'fard'];
const ANY_SUNNAH: readonly RewardId[] = ['twelve', 'nawafil', 'twelveWhich', 'account', 'prostrate'];
const CONGREGATION: readonly RewardId[] = ['degrees27', 'mosque', 'steps'];
const ANY_FAST: readonly RewardId[] = ['fastMine', 'fastJoys', 'rayyan'];

const PRAYER_REWARDS: Partial<Record<JournalPrayer, readonly RewardId[]>> = {
  Fajr: ['fajrProtected', 'twoCool', 'angels', 'noFire'],
  Asr: ['asrTwice', 'twoCool', 'angels', 'noFire'],
};
const SUNNAH_REWARDS: Partial<Record<JournalPrayer, readonly RewardId[]>> = {
  Fajr: ['fajrSunnah'],
  Dhuhr: ['dhuhrSunnah', 'dhuhrGates'],
};
const DUHA: readonly RewardId[] = ['duhaJoints', 'duhaAwwabin', 'threeCounsel'];
const WITR: readonly RewardId[] = ['witrLoved', 'threeCounsel'];
const QIYAM: readonly RewardId[] = ['nightBest', 'nightNear', 'nightDescends', 'nightHour', 'tenVerses'];
const FAST_DAY: Record<Exclude<FastDay, null>, RewardId> = {
  arafah: 'arafah',
  ashura: 'ashura',
  shawwal: 'shawwal',
  white: 'threeDays',
  mondayThursday: 'mondayThursday',
  muharram: 'muharram',
};

const DUHA_DUAS = ['forgiveness_accept_repentance'] as const;
const WITR_DUAS = ['prayer_after_witr', 'prayer_sujud_refuge', 'prayer_qunut'] as const;
const QIYAM_DUAS = ['prayer_night_light', 'prayer_night_jibril', 'prayer_night_begin'] as const;
const FAST_DUAS = ['fasting_breaking', 'fasting_mercy', 'fasting_host'] as const;

/** Every dua a log can bring up: each has its meaning in every language the app speaks. */
export const MOMENT_DUAS: readonly string[] = [
  ...new Set<string>([
    ...EVERY_PRAYER_DUAS,
    ...Object.values(PRAYER_DUAS).flat(),
    ...FORGIVENESS,
    ...DUHA_DUAS,
    ...WITR_DUAS,
    ...QIYAM_DUAS,
    ...FAST_DUAS,
    'mosque_walking_light',
  ]),
];

const unique = <T,>(list: readonly T[]): T[] => [...new Set(list)];

/** What to say about a change, or null where nothing was added. */
export function momentFor(c: LogChange): Moment | null {
  const { before, after, prayer } = c;
  const fard = after.fard != null && before.fard !== after.fard ? after.fard : null;
  const sunnah = prayer != null && after.sunnah > before.sunnah;
  const duha = after.duha && !before.duha;
  const witr = after.witr && !before.witr;
  const qiyam = after.qiyam > before.qiyam;
  const congregation = after.congregation && !before.congregation;
  const fast = after.fast != null && before.fast !== after.fast ? after.fast : null;
  const beside = sunnah || duha || witr || qiyam;

  if (!fard && !beside && !congregation && !fast) return null;

  const logged: Logged[] = [];
  // The prayer is named with its sunnah and its congregation too: "Dhuhr · Sunnah".
  if (prayer && (fard || sunnah || congregation)) logged.push(prayer);
  if (sunnah) logged.push('sunnah');
  if (congregation) logged.push('congregation');
  if (duha) logged.push('duha');
  if (witr) logged.push('witr');
  if (qiyam) logged.push('qiyam');
  if (fast) logged.push('fast');

  if (fard === 'missed' && !beside && !fast) {
    return { tone: 'quiet', logged, complete: false, rewards: [], duas: [...FORGIVENESS], earned: null };
  }

  const complete = after.complete && !before.complete;
  const made = fard === 'late' || fard === 'qadha';
  const rewards: RewardId[] = [];
  const duas: string[] = [];

  // Earned by exactly this, whatever was shown before it.
  let earned: RewardId | null = null;
  if (congregation && prayer === 'Fajr' && c.ishaBeforeInCongregation) earned = 'wholeNight';
  else if (complete) earned = 'twelve';
  if (earned) rewards.push(earned);

  if (sunnah && prayer) rewards.push(...(SUNNAH_REWARDS[prayer] ?? []));
  if (duha) rewards.push(...DUHA);
  if (witr) rewards.push(...WITR);
  if (qiyam) rewards.push(...QIYAM);
  if (congregation) {
    if (prayer === 'Isha') rewards.push('halfNight', 'wholeNight');
    if (prayer === 'Isha' || prayer === 'Fajr') rewards.push('crawl');
    if (prayer === 'Dhuhr' && c.friday) rewards.push('friday');
    rewards.push(...CONGREGATION);
  }
  if (fast) {
    if (fast === 'ramadan') rewards.push('ramadan');
    // A fast made up is owed, whatever the day: a day's own reward is the voluntary fast's.
    if (fast === 'voluntary' && c.fastDay) rewards.push(FAST_DAY[c.fastDay]);
    rewards.push(...ANY_FAST);
    if (fast === 'voluntary') rewards.push('fastDay');
  }
  if (sunnah || duha) rewards.push(...ANY_SUNNAH);

  if (fard === 'on-time') {
    rewards.push('onTime');
    if (prayer) rewards.push(...(PRAYER_REWARDS[prayer] ?? []));
    rewards.push(...ANY_PRAYER);
  }
  if (fard === 'qadha') rewards.push('forgot');

  if (made) duas.push(...FORGIVENESS);
  if (witr) duas.push(...WITR_DUAS);
  if (qiyam) duas.push(...QIYAM_DUAS);
  if (duha) duas.push(...DUHA_DUAS);
  if (sunnah && prayer === 'Fajr') duas.push('mosque_walking_light');
  if (fast && c.breakingFast) duas.push(...FAST_DUAS);
  if (prayer && (fard || sunnah || congregation)) duas.push(...(PRAYER_DUAS[prayer] ?? []), ...EVERY_PRAYER_DUAS);

  const highlight = beside || congregation || (fast != null && !c.breakingFast);
  return {
    tone: highlight && rewards.length ? 'reward' : 'dua',
    logged,
    complete,
    rewards: unique(rewards),
    duas: unique(duas),
    earned,
  };
}

/** When each card was last shown: a counter, not a clock. Absent is never. */
export type Seen = Readonly<Record<string, number>>;

export const cardKey = (c: Card): string => `${c.kind}:${c.id}`;

/** The list, the one shown longest ago first; the order given decides between those never shown. */
export function leastRecent<T extends string>(kind: Card['kind'], ids: readonly T[], seen: Seen): T[] {
  return ids
    .map((id, i) => ({ id, i, at: seen[cardKey({ kind, id })] ?? 0 }))
    .sort((a, b) => a.at - b.at || a.i - b.i)
    .map(x => x.id);
}

/** Said for whoever gave the meal, not for everyone who breaks a fast: it is turned to, and never leads. */
const ownFirst = ([a, b, ...rest]: string[]): string[] =>
  a === 'fasting_host' && b ? [b, a, ...rest] : [a, b, ...rest].filter(id => id != null);

/**
 * The cards of a moment in the order they are turned through: the lead, its
 * companion, and then the rest by turns, so that a reader who keeps turning
 * meets a dua and a reward and a dua.
 */
export function cardsOf(m: Moment, seen: Seen): Card[] {
  const ranked = leastRecent('reward', m.rewards, seen);
  const rewards = m.earned ? [m.earned, ...ranked.filter(id => id !== m.earned)] : ranked;
  const asCards = (kind: Card['kind'], ids: readonly string[]): Card[] => ids.map(id => ({ kind, id }));
  const r = asCards('reward', rewards);
  const d = asCards('dua', ownFirst(leastRecent('dua', m.duas, seen)));
  const [first, second] = m.tone === 'reward' ? [r, d] : [d, r];
  const out: Card[] = [];
  for (let i = 0; i < Math.max(first.length, second.length); i++) {
    const a = first[i];
    const b = second[i];
    if (a) out.push(a);
    if (b) out.push(b);
  }
  return out;
}
