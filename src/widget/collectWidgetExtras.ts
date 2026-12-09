/**
 * Gather the non-prayer-times blocks from the app's own stores.
 *
 * Deliberately NOT a hook. Five hooks threaded through HomeScreen to feed
 * one JSON string would put the widget's concerns in a screen that has
 * nothing to do with widgets, and would re-render it every time a bead was
 * counted. This reads the stores directly, at the moment the payload is
 * built, and returns a plain object.
 *
 * Every read is independently guarded. The widget is best-effort: an
 * unreadable Quran blob must not cost the user their prayer times, which
 * are the reason the widget exists.
 */
import { hijriCivilDate } from '../hijri/hijriDayStart';
import { excusedFnFor } from '../excused/excused';
import {
  computeCurrentStreak,
  computeLongestStreak,
  withoutExcused,
} from '../journal/journal';
import { loadPractice } from '../practice/practiceStore';
import { fontStoreStats } from '../quran/mushafFontStore';
import { MUSHAF_TOTAL_PAGES } from '../quran/mushafImages';
import { resolveRiwayah, riwayahById } from '../quran/riwayat';
import { getQuranState, hydrateQuranState } from '../quran/quranState';
import { activeKhatmah } from '../quran/khatmahProgress';
import { getTasbihState, hydrateTasbihState } from '../tasbih/tasbihStore';
import i18n from '../i18n';
import type { TimingsMap } from '../types/prayer';
import {
  buildHijriBlock,
  buildPracticeBlock,
  buildReadingBlock,
  buildTasbihBlock,
  buildTodayBlock,
  type WidgetExtras,
} from './widgetBlocks';
import { quiet } from '../utils/quiet';

export async function collectWidgetExtras(input: {
  /** Today's timings — the Log Today block needs them to decide what is due. */
  timings: TimingsMap;
  now?: Date;
  /**
   * Defaults to the app's current language rather than being passed in.
   *
   * The blocks carry localized surah and dhikr names, so they need it — but
   * making every caller remember to hand it over buys nothing except a
   * dependency on `i18n.language` in whichever effect happens to build the
   * payload, and one caller forgetting means a widget quietly stuck in
   * English. The widget layer knows it needs the language; it can ask.
   */
  language?: string;
}): Promise<WidgetExtras> {
  const now = input.now ?? new Date();
  const language = input.language ?? i18n.language;
  const extras: WidgetExtras = {};

  // The Hijri date is computed, not stored, so it can never fail and is
  // always worth sending. The CIVIL day, like the app's own heading —
  // unless the reader set the date to change at maghrib, and then the
  // date NOW, as the heading does (`hijri/hijriDayStart`,
  // `HomeScreen.getHijriDate`). This single block is only what a widget
  // falls back to; the widgets read the per-day list and turn at maghrib
  // by themselves (`hijriFromMaghrib` in the contract).
  try {
    extras.hijri = buildHijriBlock(hijriCivilDate(now));
  } catch (quietError) {
    quiet('widget/collectWidgetExtras', quietError);
    /* best-effort */
  }

  try {
    const practice = await loadPractice();
    // An excused prayer is excused, whatever was logged for it: the widgets
    // are handed the journal as the Log reads it (`withoutExcused`).
    const shownJournal = withoutExcused(practice.journal, excusedFnFor(practice.excused));
    extras.practice = buildPracticeBlock({
      journal: shownJournal,
      fasts: practice.fasts,
      sunnah: practice.sunnah,
      // Excused days (§4.6) neither count nor break, as on the Log.
      streak: computeCurrentStreak(shownJournal, now, excusedFnFor(practice.excused)),
      bestStreak: computeLongestStreak(shownJournal, excusedFnFor(practice.excused)),
      now,
    });
    extras.today = buildTodayBlock({
      journal: shownJournal,
      timings: input.timings,
      now,
      // When logging is paused, from today on; never why (T16).
      excused: practice.excused,
    });
  } catch (quietError) {
    quiet('widget/collectWidgetExtras', quietError);
    /* best-effort */
  }

  try {
    await hydrateQuranState();
    const quran = getQuranState();
    // Checked here rather than in the builder so the builder stays pure, and
    // guarded separately so a filesystem hiccup costs the mushaf deep link
    // rather than the whole reading block.
    //
    // The same question the reader's gate asks: a bundled riwayah is always
    // here, Ḥafṣ is here once its fonts are. This used to ask the page-IMAGE
    // store, which the font reader emptied in 2.8.0 — so the widget's
    // mushaf link had been quietly off for everyone ever since.
    let mushafDownloaded = false;
    try {
      const riwayah = riwayahById(resolveRiwayah(quran.prefs.riwayah));
      mushafDownloaded =
        riwayah.render !== 'glyph' ||
        (await fontStoreStats()).pages >= MUSHAF_TOTAL_PAGES;
    } catch (quietError) {
      quiet('widget/collectWidgetExtras', quietError);
      /* treat as absent — the translation reader always works */
    }
    const reading = buildReadingBlock({
      lastRead: quran.lastRead,
      bookmarks: quran.bookmarks,
      khatmah: activeKhatmah(quran) ?? null,
      riwayah: quran.prefs.riwayah,
      language,
      now,
      mushafDownloaded,
    });
    if (reading) extras.reading = reading;
  } catch (quietError) {
    quiet('widget/collectWidgetExtras', quietError);
    /* best-effort */
  }

  try {
    await hydrateTasbihState();
    const tasbih = getTasbihState();
    extras.tasbih = buildTasbihBlock({
      activeId: tasbih.activeId,
      counts: tasbih.counts,
      todayTotal: tasbih.todayTotal,
      todayRounds: tasbih.todayRounds,
    });
  } catch (quietError) {
    quiet('widget/collectWidgetExtras', quietError);
    /* best-effort */
  }

  return extras;
}
