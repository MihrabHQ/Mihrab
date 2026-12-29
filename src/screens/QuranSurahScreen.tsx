/**
 * The surah route — one route, one reader, or two if asked.
 *
 * The muṣḥaf is the reader. `settings.quranVerseByVerseEnabled` says
 * whether the ayah-by-ayah list is offered beside it at all, and only
 * then does `settings.quranReadingMode` say which of the two is on
 * screen and does the header of each carry the toggle to the other.
 * This screen hydrates what both need, finds the surah, and renders one
 * of them; everything either reader knows about the navigator — header
 * controls, orientation, fullscreen, content colour, the Mac's back
 * gesture — lives with that reader.
 *
 * It used to be all one component, 980 lines switching on `isMushaf` in
 * a shared header effect, content style, sheet guard and render. Each
 * muṣḥaf concern was a branch inside something the translation reader also
 * ran, and each platform edge case landed here as another one.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { beginReadingSession, endReadingSession } from '../quran/readingSession';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NavigationProp, RouteProp } from '@react-navigation/native';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppPalette } from '../hooks/useAppPalette';
import { useBreakpoint } from '../responsive/breakpoints';
import { useAndroidSubScreenBack } from '../navigation/useAndroidSubScreenBack';
import {
  askBackAnswer,
  type BackAnswer,
} from '../navigation/backIntercept';
import { findSurah } from '../quran/quran';
import {
  hydrateRiwayahData,
  riwayahDataHydrated,
  useRiwayahAvailability,
} from '../quran/riwayahData';
import { getQuranState, hydrateQuranState, useQuranHydrated, useQuranPrefs } from '../quran/quranState';
import { portionSpan } from '../quran/hifz';
import { ayahCount } from '../quran/ayahIndex';
import { coerceRiwayahId, DEFAULT_RIWAYAH, resolveRiwayah, riwayahById } from '../quran/riwayat';
import { findPageForAyah, listPlaceOfPage, resolveOpenPage } from '../quran/pages';
import { activeReaderMode } from '../quran/readerMode';
import { useReciteAvailable } from '../quran/recite/useReviewRecite';
import { playFromAyah as startReciting } from '../quran/audio/playback';
import { usePrayerSettings } from '../context/PrayerSettingsContext';
import type { RootStackParamList } from '../navigation/types';
import { IS_WEB_APP } from '../config/webApp';
import { startMushafPagesDownload, useMushafPages } from '../quran/mushafPagesDownload';
import { MushafSurahScreen } from './quran/MushafSurahScreen';
import { TranslationSurahScreen } from './quran/TranslationSurahScreen';
import { withArabicUi } from '../i18n/ArabicUiScope';

/** Long enough to be seen after the page has opened and drawn. */
const POINTED_OUT_MS = 5000;

function QuranSurahScreenPage() {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — riwayahDataHydrated() (hydrated); resolveRiwayah() (pageCache)
  // (tools/compiler-impure.ts; babel.reactCompiler.js has why that matters).
  'use no memo';
  useBreakpoint();
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const { settings, updateSettings } = usePrayerSettings('quranVerseByVerseEnabled', 'quranReadingMode');
  const route = useRoute<RouteProp<RootStackParamList, 'QuranSurah'>>();
  const {
    surahNumber,
    initialPage,
    scrollToAyah,
    tafsirAyah,
    pointOut,
    playFromAyah,
    sessionBookmarkId,
    sessionKhatmah,
    hifzReview,
    hifzReviewIds,
    hifzPractice,
    hifzDay,
  } = route.params;

  /**
   * WHOSE VISIT THIS IS, for as long as it lasts.
   *
   * Set on arrival from what was opened — a following bookmark, the
   * khatmah, or nothing — and forgotten the moment this screen goes, so
   * a session
   * can never outlive the reader it belongs to. Re-run when the param
   * changes, because navigating to this route again with a different
   * bookmark IS a new visit. See `quran/readingSession`.
   */
  useEffect(() => {
    beginReadingSession(
      sessionBookmarkId
        ? { kind: 'bookmark', id: sessionBookmarkId }
        : sessionKhatmah
          ? { kind: 'khatmah' }
          : hifzReview
            ? { kind: 'hifz' }
            : null,
    );
    return () => endReadingSession();
  }, [sessionBookmarkId, sessionKhatmah, hifzReview]);

  /**
   * BACK LEAVES FULLSCREEN BEFORE IT LEAVES THE READER.
   *
   * Fullscreen hides the header, and the header is every control the
   * reader has: back, audio, the page toggle, the riwayah picker, the ⛶
   * itself. What is left is the surah name on a strip. Getting out again
   * is a tap on the strip or a margin — but a tap on a WORD opens that
   * ayah, so a reader who taps where the text is gets a sheet instead of
   * the chrome back, and one who does not know about the strip has no way
   * out at all. Reported as the reader "failing to render its navigation
   * bar" (#43), which is exactly what it looks like from the outside.
   *
   * Back is the control every Android reader already knows. It steps out
   * of the mode first and out of the screen second — one level at a time,
   * which is what back means everywhere else in this app.
   *
   * The answer is published by the muṣḥaf screen below, because that is
   * where the fullscreen state lives; see navigation/backIntercept.
   */
  const leaveFullscreen = useRef<BackAnswer>(null);
  useAndroidSubScreenBack(
    undefined,
    useCallback(() => askBackAnswer(leaveFullscreen), []),
  );

  const surah = findSurah(surahNumber);

  useEffect(() => {
    void hydrateQuranState();
    // The muṣḥaf a reader may have added is on disk, not in the bundle
    // (`riwayahStore.ts`). Read it here so the toggle and the reader both
    // know what this device has before the first page is drawn.
    void hydrateRiwayahData();
  }, []);

  /**
   * Arriving with recitation asked for — issue #25.
   *
   * The reporter's ask was to resume reading and listening in one tap
   * instead of opening the bookmark, finding the reciter and pressing
   * play. The widget's play control sends `playFromAyah`, and this is
   * where it becomes sound.
   *
   * Here rather than in either reader, because it is true of both: the
   * muṣḥaf and the translation screen open on different things and
   * recite the same one.
   *
   * ── ONCE, AND ONLY WHEN ASKED ─────────────────────────────────────
   *
   * Params outlive a render. Without the ref, every re-render of this
   * screen — a theme change, a rotation, a settings write — would start
   * the queue again from the top, which for a listener is the surah
   * jumping back to where they came in. The ref remembers the exact
   * request it has already honoured, so a second tap on the SAME
   * position is also a no-op: it is already playing, and restarting it
   * is not what the tap meant.
   *
   * Fire and forget: recitation must never be able to hold up the page.
   * `playFromAyah` already answers quietly for a surah it cannot find,
   * and a network that will not give up an ayah is the audio layer's
   * problem to report, not a reason to leave the reader blank.
   */
  const recited = useRef<string | null>(null);
  useEffect(() => {
    if (!playFromAyah) return;
    const request = `${surahNumber}:${playFromAyah}`;
    if (recited.current === request) return;
    recited.current = request;
    void startReciting(surahNumber, playFromAyah).catch(() => undefined);
  }, [surahNumber, playFromAyah]);

  /**
   * ONE READER, UNLESS ASKED FOR TWO.
   *
   * The muṣḥaf is what this route opens. The verse-by-verse list is the
   * other reader, and `settings.quranVerseByVerseEnabled` decides whether
   * it is offered at all (Settings → Quran).
   *
   * Off, the muṣḥaf is DERIVED rather than written: `quranReadingMode` is
   * left holding whatever it held. A reader who turns the list back on a
   * month later returns to the view they left, and nothing had to be
   * migrated back to give them that. It also means flipping the setting
   * while a surah is open re-renders this screen into the right reader on
   * its own — there is no state to keep in step.
   */
  const verseByVerse = settings.quranVerseByVerseEnabled;
  const quranPrefs = useQuranPrefs();
  // A hifz review (#121) is the verse-by-verse reader whatever the habit:
  // a page cannot hide one ayah and show the next, a list of cards can.
  // The portion is looked up by id, so a review of one removed meanwhile
  // (on another device, say) opens as an ordinary visit.
  // The run as one string: a route's array is a new one on every render.
  const runKey = hifzReviewIds?.join(',') ?? '';
  const review = useMemo(() => {
    if (!hifzReview) return undefined;
    // The run: the portions asked for, as they still stand. This sitting
    // is the ones at its head that lie in this surah and follow on from
    // one another; `rest` is what comes after, for the reader to go on to.
    const held = getQuranState().hifz?.portions ?? [];
    const asked = runKey ? runKey.split(',') : [];
    const run = (asked[0] === hifzReview ? asked : [hifzReview])
      .map(id => held.find(x => x.id === id))
      .filter((x): x is NonNullable<typeof x> => x != null);
    const first = run[0];
    if (!first || first.id !== hifzReview) return undefined;
    const span = portionSpan(first);
    if (span.surah !== surahNumber) return undefined;
    const here = [first];
    for (const p of run.slice(1)) {
      const last = here[here.length - 1];
      if (p.start !== (last?.end ?? NaN) + 1 || portionSpan(p).surah !== surahNumber) break;
      here.push(p);
    }
    const lastSpan = portionSpan(here[here.length - 1] ?? first);
    return {
      id: first.id,
      ids: here.map(p => p.id),
      rest: run.slice(here.length).map(p => p.id),
      from: span.from,
      to: lastSpan.endSurah === surahNumber ? lastSpan.to : ayahCount(surahNumber),
      practice: hifzPractice === true,
      day: hifzDay === true,
      // What the last sitting missed here, to be seen in the read-over.
      missed: here.flatMap(p => (p.missed ?? []).map(i => i - p.start + portionSpan(p).from)),
    };
  }, [hifzReview, runKey, hifzPractice, hifzDay, surahNumber]);
  /**
   * …but the muṣḥaf is where a portion is prepared, so the header's
   * control still leads to it during a review — for this visit only. It
   * used to do nothing here: it wrote the reading habit, and the review
   * ignored the habit. Now it turns this screen and leaves the habit
   * alone, and the same control on the page comes back to the review.
   */
  /**
   * A REVIEW ON THE PAGE (D10, docs/quran-recite-uses-plan.md §4.5.4): for a
   * reader whose habit is the muṣḥaf, and where the page can be recited
   * from memory — Ḥafṣ, with listening on this phone — the review opens on
   * the page (recite/mushafReview.tsx), and the header's control leads to
   * the cards. Anyone else gets the cards, and the page as before.
   */
  const reciteHere = useReciteAvailable();
  const pageReview =
    review != null &&
    activeReaderMode(settings) === 'mushaf' &&
    reciteHere &&
    resolveRiwayah(quranPrefs.riwayah) === 'hafs';
  const [reviewOnPage, setReviewOnPage] = useState<boolean | null>(null);
  const isMushaf = review ? (reviewOnPage ?? pageReview) : activeReaderMode(settings) === 'mushaf';
  const inReview = review != null;
  const toggleMode = useCallback(() => {
    if (inReview) {
      setReviewOnPage(!isMushaf);
      return;
    }
    updateSettings({
      quranReadingMode: isMushaf ? 'withTranslation' : 'mushaf',
    });
  }, [inReview, isMushaf, updateSettings]);

  /**
   * THE VISIT FOLLOWS THE READER ACROSS THE TWO VIEWS.
   *
   * This route is opened on a surah, and both readers move: the muṣḥaf's
   * rail reaches any page of any surah, the list scrolls. The control that
   * swaps them used to swap the view and keep the route — so from
   * al-Baqarah, the rail to juz 30 and then the list, the list opened on
   * al-Baqarah. Each reader says where it is, and the swap moves the route
   * there first. Not under a review: its place is the portion's.
   */
  const navigation = useNavigation<NavigationProp<RootStackParamList, 'QuranSurah'>>();
  const mushafPage = useRef<number | null>(null);
  const onMushafPage = useCallback((page: number) => {
    mushafPage.current = page;
  }, []);
  const toggleFromMushaf = useCallback(() => {
    const page = mushafPage.current;
    if (!inReview && page != null) {
      const place = listPlaceOfPage(resolveRiwayah(getQuranState().prefs.riwayah), page, surahNumber);
      navigation.setParams({
        surahNumber: place.surah,
        scrollToAyah: place.ayah,
        initialPage: page,
        pointOut: undefined,
      });
    }
    toggleMode();
  }, [inReview, navigation, surahNumber, toggleMode]);
  const toggleFromList = useCallback(
    (topAyah?: number | null) => {
      if (!inReview && typeof topAyah === 'number') {
        navigation.setParams({ scrollToAyah: topAyah, initialPage: undefined, pointOut: undefined });
      }
      toggleMode();
    },
    [inReview, navigation, toggleMode],
  );
  // The recitation went on into the next surah, and the list goes with it, as
  // the muṣḥaf turns its page.
  const followToSurah = useCallback(
    (next: number, ayah: number) =>
      navigation.setParams({
        surahNumber: next,
        scrollToAyah: ayah > 1 ? ayah : undefined,
        initialPage: undefined,
        pointOut: undefined,
        playFromAyah: undefined,
      }),
    [navigation],
  );
  /**
   * The ayah of the day's tafsir (#154) is opened once: cleared from the
   * route as soon as a reader has shown it, so a swap of readers, a fold or
   * coming back to this screen does not open the sheet again.
   */
  const onTafsirShown = useCallback(() => {
    navigation.setParams({ tafsirAyah: undefined });
  }, [navigation]);
  // Not under a review: its ayahs are hidden until checked.
  const tafsirToOpen = inReview ? undefined : tafsirAyah;
  /**
   * WHICH ĀYAH IT WAS (#181). A search opened the right page and left the
   * reader to find the āyah on it. It has the wash of a tapped one for a few
   * seconds, and then the request is forgotten, so coming back to the page or
   * turning to the other reader does not show it again.
   */
  const pointedAyah = pointOut && !inReview ? scrollToAyah : undefined;
  useEffect(() => {
    if (!pointOut) return undefined;
    const timer = setTimeout(() => navigation.setParams({ pointOut: undefined }), POINTED_OUT_MS);
    return () => clearTimeout(timer);
  }, [pointOut, surahNumber, scrollToAyah, navigation]);

  /**
   * THE MUṢḤAF IS KNOWN BEFORE THE FIRST PAGE IS CHOSEN.
   *
   * On a cold start the preferences and the downloaded muṣḥafs are read
   * from disk, and until they are, `resolveRiwayah` answers Ḥafṣ. The
   * reader used to open in that moment: it chose its page in the Madinah
   * 604, drew it, then learned the reader was in IndoPak and converted —
   * by the page's FIRST ayah, so a bookmark at the foot of a page opened
   * a page early, and a link's page was read in the wrong book. For a
   * reader whose muṣḥaf is not the built-in one, nothing is drawn until
   * both are read; it is a few milliseconds of an empty screen against a
   * page of the wrong muṣḥaf.
   */
  const quranReady = useQuranHydrated();
  useRiwayahAvailability();
  const storedRiwayah = coerceRiwayahId(quranPrefs.riwayah);
  const waitingForMushaf =
    isMushaf && (!quranReady || (storedRiwayah !== DEFAULT_RIWAYAH && !riwayahDataHydrated()));
  const riwayah = resolveRiwayah(quranPrefs.riwayah);

  /**
   * The page to open at, in the muṣḥaf on screen — see `resolveOpenPage`.
   * Chosen once the muṣḥaf is known, and only then: the reader takes its
   * opening page at mount and never again.
   */
  const openPage = useMemo(
    () =>
      waitingForMushaf ? undefined : resolveOpenPage(riwayah, surahNumber, scrollToAyah, initialPage),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [waitingForMushaf, surahNumber, scrollToAyah, initialPage],
  );

  /**
   * THE TEXT AT ONCE. The first surah a new reader opened, al-Fatihah too, was
   * a request for 180 MB. The text is in the app: it is what they read, with
   * the printed pages a line above it, and the page is there from the moment
   * the download starts. The reading habit is not touched: with the pages on
   * the device this never shows.
   */
  const pages = useMushafPages(isMushaf && !review && riwayahById(riwayah).render === 'glyph' && !IS_WEB_APP);
  const fetchPages = useCallback(() => void startMushafPagesDownload(), []);
  // The header's book leads to the page as it always has: there, to what the
  // pages are and their size, and back to the text.
  const [asking, setAsking] = useState(false);
  const asked = asking && pages === 'missing';

  if (waitingForMushaf || (isMushaf && pages === 'checking')) {
    return <View style={[styles.empty, { backgroundColor: palette.bg }]} />;
  }

  if (!surah) {
    return (
      <View style={[styles.empty, { backgroundColor: palette.bg }]}>
        <Text style={{ color: palette.muted }}>{t('quran.notFound')}</Text>
      </View>
    );
  }

  return isMushaf && (pages === 'here' || asked) ? (
    <MushafSurahScreen
      surah={surah}
      surahNumber={surahNumber}
      // A review's page is its portion's first ayah, wherever the visit began.
      initialPage={review ? findPageForAyah(surahNumber, review.from, riwayah) : openPage}
      tafsirAyah={tafsirToOpen}
      pointedAyah={pointedAyah}
      onTafsirShown={onTafsirShown}
      // Undefined, not a no-op: the muṣḥaf header draws the control only
      // when there is somewhere for it to go — and from a review's page
      // there always is: back to the review.
      onToggleMode={asked ? () => setAsking(false) : verseByVerse || review ? toggleFromMushaf : undefined}
      onPage={onMushafPage}
      onBackAnswer={leaveFullscreen}
      hifzReview={pageReview ? review : undefined}
    />
  ) : (
    <TranslationSurahScreen
      // Another surah is another list. Not under a review, whose run goes from
      // surah to surah in one sitting.
      key={inReview ? 'review' : surahNumber}
      surah={surah}
      surahNumber={surahNumber}
      scrollToAyah={scrollToAyah}
      tafsirAyah={tafsirToOpen}
      pointedAyah={pointedAyah}
      onTafsirShown={onTafsirShown}
      onToggleMode={isMushaf ? () => setAsking(true) : toggleFromList}
      onPrintedPages={isMushaf ? fetchPages : undefined}
      onSurah={followToSurah}
      hifzReview={review}
    />
  );
}

const styles = StyleSheet.create({
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});

/** Inside `ArabicUiScope`: Arabic and mirrored when Settings › Appearance asks for the Qur'an pages in Arabic. */
export const QuranSurahScreen = withArabicUi(QuranSurahScreenPage, 'QuranSurahScreen', 'quran');
