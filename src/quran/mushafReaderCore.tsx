/**
 * Shared core for the split mushaf readers (docs/archive/mushaf-reader-split-plan.md).
 *
 * `MushafPhoneReader` and `MushafSpreadReader` are pure layout: everything a
 * reader must DO — page state, last-read + khatmah recording, ayah selection,
 * recitation follow, jump-to-page, keep-awake, the header/footer chrome — is
 * one hook plus three small components here, with no layout opinions. The
 * legacy `MushafReader` keeps its own copies until image mode retires.
 */
import type { WordInk } from './ayahMarks';
import { useReciteSnapshot } from './recite/sessionStore';
import { makeWordInk, pageOfWord, pagesOfWords } from './recite/mushafRecite';
import { usePageReviewHold } from './recite/pageReviewHold';
import { placeMushafReciteAt } from './recite/ayahsRecite';
import {
  useDeferredValue,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useNavigation, usePreventRemove } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { useKeepAwake } from './keepAwakeLock';
import type { FullscreenVeil } from './fullscreenVeil';
import { useAnchorBookmarkId } from './SessionDot';
import { useIslamicDay } from '../hijri/useIslamicDay';
import { useAppPalette } from '../hooks/useAppPalette';
import { usePageGround, usePagePalette } from './useScrubberChrome';
import {
  findPageForAyah,
  firstAyahOfPage,
  pageMetaIn,
  pagesForRiwayah,
  surahsForRiwayah,
  totalPagesForRiwayah,
} from './pages';
import { DEFAULT_RIWAYAH, resolveRiwayah, type RiwayahId } from './riwayat';
import type { KhatmahPages } from './khatmahStatus';
import { setQuranPrefs, useQuranState, useQuranHydrated } from './quranState';
import type { QuranBookmark, QuranState } from './quranTypes';
import { activeKhatmah } from './khatmahProgress';
import { khatmahDayAnchor } from './khatmahSchedule';
import {
  khatmahFinishTarget,
  khatmahMarkerAyah,
  khatmahPages,
} from './khatmahStatus';
import { recordKhatmahPageTurn } from './khatmahActions';
import {
  moveSessionToPage,
  drawnReadingPosition,
  recordReading,
  recordListenStop,
} from './readerMarks';
import { usePlaybackStatus, type PlaybackStatus } from './audio/playback';
import { mushafTone, pageOrnament, toneIsDark, type MushafTone } from './mushafTone';
import { setSystemBarSurface } from '../navigation/systemBarSurface';
import { mushafSurahName } from './surahName';
import type { AyahRef } from './MushafTextPage';
import type { KeyPagingTarget } from './useKeyPaging';
import { khatmahDayWhen, type DayWhen } from './khatmahDayWhen';
import { useKeepLatest } from '../hooks/useLatest';
import { ayahCount } from './ayahIndex';

export {
  MushafPageHeader,
  toneShortName,
  toneSwitchLabel,
  MushafFullscreenButton,
  MushafFullscreenHeaderButton,
  MushafLockButton,
  MushafLockHeaderButton,
  MushafToneHeaderButton,
  MushafPageFooter,
  MushafJumpModal,
} from './mushafReaderBars';

/** The props contract every mushaf reader implements (see MushafReader). */
export type MushafReaderProps = {
  surahNumber: number;
  /** Open at an explicit page (deep links from Juz/Page/Bookmark nav). */
  initialPage?: number;
  isFullscreen: boolean;
  /** Single tap on the page toggles fullscreen — no exit button. */
  onToggleFullscreen: () => void;
  /**
   * The fullscreen veil the screen raises before it toggles — the reader
   * draws it over the page and lifts it once its layout has settled. See
   * `fullscreenVeil.ts`. Optional: the tests do without.
   */
  veil?: FullscreenVeil;
  /** Increment to open the unified sheet scrolled to the recitation
   *  section (the header "Recitation" button). */
  audioSheetSignal?: number;
  /** Open this āyah of the surah in the sheet, on its Tafsir tab (#154: the ayah of the day). */
  tafsirAyah?: number;
  /** The āyah that was looked for, shown for a few seconds (#181). */
  pointedAyah?: number;
  /** Called once the sheet above has been opened, so the screen can forget the request. */
  onTafsirShown?: () => void;
  onTitleChange?: (title: string) => void;
  /**
   * The page now on screen. The screen outside draws the khatmah's
   * done-mark beside the surah name, and out of fullscreen that name
   * lives in the nav header, which knows nothing about pages.
   */
  onPageChange?: (page: number) => void;
  /**
   * The index laid over the page's edge, where the window has no room to keep
   * it beside the page: opened from the header, closed by a choice.
   */
  indexOpen?: boolean;
  onIndexClose?: () => void;
  /**
   * Where the reader on screen publishes its own page turn.
   *
   * The keyboard is bound ONCE, in `MushafReader` — the gate in front of
   * both readers — because the arrows belong to the Quran reader as a
   * whole, and the two readers are how it draws itself on a phone and on
   * a large screen, not separate features. A reader that renders
   * registers here through `useRegisterKeyPaging`, and the single binding
   * drives whichever one is actually on screen.
   */
  keyTurn?: KeyPagingTarget;
};

/**
 * `word`: the tapped word's position, when the tap was on a word (word
 * study). `wordAsked`: the reader asked for that word itself (the word
 * reader's chip), so the sheet opens on it whatever tab it keeps.
 */
export type AyahSelection = AyahRef & { page: number; word?: number; wordAsked?: boolean };

/** First (surah, ayah) on a page, from the bundled page ranges — no
 *  dependency on the 2.6 MB image-geometry JSON the old reader loads. */
export function pageStartAyah(
  page: number,
  riwayah: RiwayahId = DEFAULT_RIWAYAH,
): { surah: number; ayah: number } {
  const meta = pageMetaIn(page, riwayah);
  return meta ? { ...meta.start } : { surah: 1, ayah: 1 };
}

/**
 * Never let a presented `<Modal>` be torn down by navigation.
 *
 * An RN `<Modal>` is NOT part of the screen's view tree: it is an Android
 * `Dialog` / an iOS presented view controller attached to the ACTIVITY
 * WINDOW, which sits above the whole navigator. When React unmounts the
 * modal host while `visible` is still true, the host view is dropped
 * without ever transitioning to hidden — and the orphaned window stays on
 * top of the app, swallowing every touch on every screen, two levels up
 * the stack included. Only an app restart clears it. (`Modal.js` renders
 * `null` the moment `visible` goes false, so a hide-then-unmount is safe;
 * an unmount-while-visible is not.)
 *
 * So while the reader has an overlay open, a pop is intercepted, the
 * overlay is closed, and the SAME navigation action is re-dispatched once
 * the overlay has actually gone — by which time the modal was dismissed
 * the ordinary way. `usePreventRemove` (not a bare `beforeRemove`
 * listener) because native-stack also has to block the iOS swipe-back
 * gesture and the Android system back, which it does via
 * `preventNativeDismiss` / `nativeBackButtonDismissalEnabled`.
 */
export function useOverlayDismissGuard(
  overlayOpen: boolean,
  closeOverlays: () => void,
): void {
  const navigation = useNavigation();
  const closeRef = useRef(closeOverlays);
  useKeepLatest(closeRef, closeOverlays);
  const pendingRef = useRef<Parameters<typeof navigation.dispatch>[0] | null>(
    null,
  );

  usePreventRemove(overlayOpen, ({ data }) => {
    pendingRef.current = data.action;
    closeRef.current();
  });

  useEffect(() => {
    if (overlayOpen) return;
    const action = pendingRef.current;
    if (!action) return;
    pendingRef.current = null;
    // One turn of the loop so the modal's `visible={false}` commit reaches
    // native (and its dismissal starts) before the screen goes away.
    const timer = setTimeout(() => navigation.dispatch(action), 0);
    return () => clearTimeout(timer);
  }, [overlayOpen, navigation]);
}

/**
 * The standing marks a page carries, ready to hand to the surface.
 *
 * Derived here rather than in each reader because there are four of them,
 * and the fifth is exactly where one copy gets forgotten — the same
 * argument `MushafTextPageSurface` makes for owning the renderer choice.
 */
export type AyahMarkProps = {
  bookmarks: readonly QuranBookmark[];
  /** The reading marker, when it is one the reader pinned (#41). */
  readingPosition: { surah: number; ayah: number } | null;
  khatmahPosition: { surah: number; ayah: number } | null;
  khatmahTarget: { surah: number; ayah: number } | null;
  /** The range being drilled from the ayah sheet, washed on the page. */
  playingRange: { surah: number; from: number; to: number } | null;
};

/**
 * Where the portion in hand ends, in the muṣḥaf on screen.
 *
 * The page is resolved through the AYAH, so it is the right page in
 * either riwayah — the same reason `khatmahCurrentPage` re-resolves a
 * pinned position rather than trusting the number it was pinned with.
 */
export type KhatmahFinish = {
  page: number;
  day: number;
  /** When that day is due — "today", "tomorrow", a weekday or a date. */
  when: DayWhen;
};

export type MushafReaderCore = {
  quran: QuranState;
  /** Spread straight into a page surface: `{...core.marks}`. */
  marks: AyahMarkProps;
  /** The page carrying the finish line, for the footer's pill. Null with
   *  no plan, and null once the book is read. */
  finish: KhatmahFinish | null;
  /** Today's khatmah portion, in pages of the muṣḥaf on screen. Null with
   *  no plan — see the note where it is computed. */
  todayQuota: KhatmahPages | null;
  playback: PlaybackStatus;
  /** The muṣḥaf on screen. Every page number in this object is ITS page. */
  riwayah: RiwayahId;
  /** Pages in that muṣḥaf — not assumed to be 604. */
  totalPages: number;
  /** True on the night page — kept for the chrome that only asks dark or light. */
  nightMode: boolean;
  /** The page's tone: paper, sepia or night. See `mushafTone.ts`. */
  tone: MushafTone;
  /** Page + reader background. */
  pageBg: string;
  /** The quiet gold used for page chrome (juz label, page number). */
  ornament: string;
  currentPage: number;
  /** Follow an external page change (jump, khatmah, recitation follow). */
  setCurrentPage: (page: number) => void;
  /** A user page turn settled: record last-read (+ khatmah on a sequential
   *  forward turn — step 1 on phones, step 2 across a spread). */
  commitPageTurn: (newPage: number, prevPage: number) => void;
  /** Manual navigation takes over from recitation follow for 30 s. */
  /**
   * The word a recitation by ear is at (recite/session), as an āyah — drawn
   * and followed where a recitation played aloud is (`mushafRecite.ts`).
   */
  recitingAt: { surah: number; ayah: number } | null;
  /** The page that word is on, or 0. */
  recitingPage: number;
  /** From memory on the page: each word's ink, on the pages listened over. */
  wordInk: WordInk | null;
  wordInkPages: readonly number[];
  suspendFollow: () => void;
  /** Cancel a suspension: the user did something that means "follow again". */
  resumeFollow: () => void;
  selected: AyahSelection | null;
  /** The āyah with the wash on the page: the one whose sheet is open, or the one that was looked for. */
  washed: AyahSelection | null;
  sheetVisible: boolean;
  /** The same selection, a render behind: what the sheet is given. */
  sheetSelected: AyahSelection | null;
  sheetShown: boolean;
  sheetAudio: boolean;
  sheetScrollAudio: boolean;
  openSelection: (ref: AyahRef, page: number, word?: number, wordAsked?: boolean) => void;
  closeSheet: () => void;
  jumpVisible: boolean;
  openJump: () => void;
  closeJump: () => void;
  jumpToPage: (page: number) => void;
  /**
   * Show a page without making it the place. The rail peeks while a
   * finger rests on it; the place is committed once, on release, through
   * `jumpToPage`. A peek writes no last-read and no khatmah record.
   */
  peekPage: (page: number) => void;
};

const NO_PAGES: readonly number[] = [];

export function useMushafReaderCore({
  surahNumber,
  initialPage,
  audioSheetSignal,
  tafsirAyah,
  pointedAyah,
  onTafsirShown,
  onTitleChange,
  onPageChange,
}: Pick<
  MushafReaderProps,
  | 'surahNumber'
  | 'initialPage'
  | 'audioSheetSignal'
  | 'tafsirAyah'
  | 'pointedAyah'
  | 'onTafsirShown'
  | 'onTitleChange'
  | 'onPageChange'
>): MushafReaderCore {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — resolveRiwayah() (pageCache); totalPagesForRiwayah() (pageCache)
  // (tools/compiler-impure.ts; babel.reactCompiler.js has why that matters).
  'use no memo';
  const quran = useQuranState();
  const playback = usePlaybackStatus();

  // Re-resolved rather than trusted: the stored preference is hardened on
  // load, but a build that no longer carries a riwayah's data (an F-Droid
  // build without it, a downgrade) must still open on a muṣḥaf it has.
  const riwayah = resolveRiwayah(quran.prefs.riwayah);
  const totalPages = totalPagesForRiwayah(riwayah);

  // Resolved against the app theme, for the reader on "auto".
  const { isDark: appDark } = useAppPalette();
  const tone = mushafTone(quran.prefs, appDark);
  const nightMode = tone === 'night';
  // Until the stored preference has actually been read, the tone is the
  // default paper and painting on it would put a pure-white page on screen
  // for as long as the read takes, then swap it for near-black. Staying
  // transparent lets the screen's own background show through instead, so the
  // page colour appears once — when it is known to be right. The window is
  // 5K on a Mac, which is where guessing wrong is impossible to miss.
  const hydrated = useQuranHydrated();
  // The print's own ground — or, on a night page under the Sky theme, the
  // hour's (useScrubberChrome, `usePageGround`).
  const ground = usePageGround(tone);
  const pageBg = !hydrated ? 'transparent' : ground;
  // The page's accent, as the plate, the bands and the page bar's knob wear
  // it, at a depth small text can be read in (see `pageOrnament`).
  const pagePalette = usePagePalette(tone);
  const ornament = useMemo(
    () => pageOrnament(tone, pagePalette, ground),
    [tone, pagePalette, ground],
  );

  const initial = useMemo(
    () => initialPage ?? findPageForAyah(surahNumber, 1, riwayah),
    // Deliberately not keyed on the riwayah: this is the page the reader
    // OPENS at, and re-deriving it on a switch would send someone back to
    // the start of the surah instead of leaving them where they were. The
    // switch is handled where the place is actually kept, below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [surahNumber, initialPage],
  );
  const [currentPage, setCurrentPage] = useState(initial);
  // The page as of the latest render, for effects that must compare against
  // it without depending on it (the recitation follow).
  const currentPageRef = useRef(currentPage);
  useKeepLatest(currentPageRef, currentPage);

  // ── Switching riwayah keeps your place ──────────────────────────────
  //
  // Page 300 of a Warsh muṣḥaf is not page 300 of a Hafs one, so carrying
  // the NUMBER across would move the reader somewhere they did not ask to
  // be. The ayah is the coordinate the two agree on (`ayahIndex.ts`): the
  // page becomes its first ayah, and that ayah becomes whatever page holds
  // it in the muṣḥaf now on screen.
  const previousRiwayah = useRef(riwayah);
  useEffect(() => {
    const from = previousRiwayah.current;
    if (from === riwayah) return;
    previousRiwayah.current = riwayah;
    setCurrentPage(prev => {
      const at = firstAyahOfPage(prev, from);
      return findPageForAyah(at.surah, at.ayah, riwayah);
    });
  }, [riwayah]);

  /**
   * The muṣḥaf owns the bottom of the window while it is open.
   *
   * Android paints the area behind the navigation buttons itself, in a
   * colour that has nothing to do with the page — so a sepia page in a
   * light app ended in a near-white band, and a night page in a light app
   * ended in a white one. The reader publishes the page colour and how
   * dark it is; the band and the glyph appearance both follow it, and it
   * is handed back when the reader goes away. See `systemBarSurface`.
   *
   * Not gated on fullscreen: the page reaches the bottom edge either way,
   * and a band that appeared only when the chrome was hidden would be one
   * more thing flickering on the toggle.
   */
  useEffect(() => {
    if (!hydrated) return;
    return setSystemBarSurface({
      color: ground,
      isDark: toneIsDark(tone),
    });
  }, [hydrated, tone, ground]);

  // ── Keep the screen awake while reading (QR-13, #52) ────────────────
  // Through the counted lock: Tilāwah holds it too, and is still on screen
  // underneath when this reader pops — see keepAwakeLock.ts. The READING
  // preference, not Tilāwah's coffee cup: one flag under two controls
  // meant a cup switched off for a session of listening left the muṣḥaf
  // to go dark days later.
  useKeepAwake(quran.prefs.readerKeepAwake);

  // ── Header title follows the visible page's starting surah ──────────
  // …and the app language: an Arabic UI gets الفاتحة, not "Al-Fatihah".
  // `language` is a dependency because the title is pushed to the navigator
  // imperatively, so nothing else would re-run this after a language change.
  const { i18n: i18nInstance } = useTranslation();
  const language = i18nInstance.language;
  useEffect(() => {
    if (!onTitleChange) return;
    const visiblePage = pagesForRiwayah(riwayah).find(
      p => p.page === currentPage,
    );
    if (!visiblePage) return;
    const surah = surahsForRiwayah(riwayah).find(
      s => s.number === visiblePage.start.surah,
    );
    if (surah) onTitleChange(mushafSurahName(surah, language));
  }, [currentPage, onTitleChange, language, riwayah]);

  useEffect(() => {
    onPageChange?.(currentPage);
  }, [currentPage, onPageChange]);

  // ── Last-read + khatmah on page turns (QR-10/21) ────────────────────
  /**
   * A TURN IS READING; A JUMP IS NOT — issue #41.
   *
   * The marker used to follow every arrival, so a reader who went to
   * look something up — the rail, jump-to-page, a bookmark, a search
   * result — lost their place to the page they had only glanced at.
   * Now it follows the page turned TO from the page beside it (one on
   * a phone, two on a spread), which is what reading looks like, and
   * nothing else: land anywhere and the marker waits until the next
   * page is turned. `recordReading` then decides whether the turn is the
   * khatmah's or the reader's own, and moves a following bookmark.
   *
   * ONE PLACE FOR BOTH WAYS A PAGE TURNS. A swipe reaches this through
   * `commitPageTurn`; the recitation follow reaches it directly, below.
   * The follow used to be assumed to arrive through `commitPageTurn` too
   * (with a note saying a listen's turns were skipped there) — but the
   * pager settles only the scrolls a finger started, so the follow's turns
   * never got there at all, and a following bookmark stood still while
   * the reciter read on. Listening and reading are now the same thing to
   * the bookmark: it goes where the page goes.
   */
  const recordPageReading = useCallback(
    (newPage: number, prevPage: number) => {
      const step = Math.abs(newPage - prevPage);
      if (step >= 1 && step <= 2) {
        const first = pageStartAyah(newPage, riwayah);
        recordReading(
          { surah: first.surah, ayah: first.ayah, page: newPage, mode: 'mushaf' },
          riwayah,
        );
      }
    },
    [riwayah],
  );

  const commitPageTurn = useCallback(
    (newPage: number, prevPage: number) => {
      recordPageReading(newPage, prevPage);
      // Sequential forward turn = the page(s) left behind are completed —
      // but only when they are the khatmah's own pages. Reading a juz or a
      // bookmark ahead of the plan is reading, not khatmah progress; see
      // `recordKhatmahPageTurn`. The riwayah goes with it: the page is
      // converted to an ayah count before it is stored, so progress means
      // the same thing in either muṣḥaf.
      recordKhatmahPageTurn(prevPage, newPage, riwayah);
    },
    [recordPageReading, riwayah],
  );

  // ── Recitation follow (QR-17) ───────────────────────────────────────
  //
  // Suspension exists so the reader does not yank someone back mid-swipe
  // when they have deliberately gone to look at another page. That much is
  // right. What it could not do was tell a deliberate swipe from the
  // incidental finger travel of a long-press — and a long-press on the page
  // is exactly how the ayah sheet opens, which is where "play from here"
  // lives. So the gesture that STARTED playback routinely disabled
  // following it, for thirty seconds, from the moment it began. Reported as
  // "the app stays stuck on the same page while the audio continues" (#12).
  //
  // Two ways out of a suspension now, besides the timer:
  //   • starting playback. It is an explicit "follow this" and there is no
  //     reading of it under which the user wants to be left behind.
  //   • a drag that ends on the page it started on. Nothing was navigated
  //     to, so nothing needs protecting from.
  //
  // State rather than a ref, deliberately. As a ref the effect could not
  // re-run when the suspension lifted, so following resumed only at the
  // NEXT ayah boundary — up to a whole ayah of silence on the wrong page.
  const [followSuspended, setFollowSuspended] = useState(false);
  const followTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearFollowTimer = () => {
    if (followTimer.current) {
      clearTimeout(followTimer.current);
      followTimer.current = null;
    }
  };
  const suspendFollow = useCallback(() => {
    setFollowSuspended(true);
    clearFollowTimer();
    followTimer.current = setTimeout(() => setFollowSuspended(false), 30_000);
  }, []);
  const resumeFollow = useCallback(() => {
    clearFollowTimer();
    setFollowSuspended(false);
  }, []);
  useEffect(() => clearFollowTimer, []);

  // A new playback session clears any suspension. Keyed on the transition
  // into playing, not on `playing` itself, so pausing and resuming does not
  // override a swipe the user made while it was paused.
  const wasPlaying = useRef(false);
  const lastRecited = useRef<{ surah: number; ayah: number } | null>(null);
  useEffect(() => {
    const nowPlaying = Boolean(playback.active && playback.playing);
    if (nowPlaying && !wasPlaying.current) resumeFollow();
    if (nowPlaying && playback.active) {
      lastRecited.current = {
        surah: playback.active.surah,
        ayah: playback.active.ayah,
      };
    }
    if (!nowPlaying && wasPlaying.current && !followSuspended) {
      // The reciter stopped (paused, finished or closed): a following
      // bookmark settles on the āyah it stopped at.
      const at = playback.active ?? lastRecited.current;
      if (at) {
        recordListenStop({
          surah: at.surah,
          ayah: at.ayah,
          page: findPageForAyah(at.surah, at.ayah, riwayah),
        });
      }
    }
    wasPlaying.current = nowPlaying;
  }, [playback.active, playback.playing, resumeFollow, followSuspended, riwayah]);

  // ── A recitation by ear (recite/mushafRecite.ts) ─────────────────────
  // The word to be said next stands where the playing āyah does: the page
  // turns once the last word of the page on screen has been heard — never
  // before, and never backward on its own — and a swipe steps it aside as
  // it does playback.
  const reciteSnap = useReciteSnapshot();
  // A Hifz review is on the page only when its screen put it there (D10):
  // the cards' review unmounts this reader, so a review session here is the page's.
  const reciteFollows = reciteSnap.where?.kind === 'mushaf' || reciteSnap.where?.kind === 'review';
  const reciteCursor = reciteFollows && reciteSnap.phase === 'listening' ? reciteSnap.cursor : null;
  const [recitingPage, setRecitingPage] = useState(0);
  // The page the reciter was on at the last word: a turn is made only from
  // the page on screen (or its facing page) to the next — a reader who went
  // elsewhere by hand is not pulled back; the chip offers the way (§4.5.3).
  const reciteWasOn = useRef(0);
  useEffect(() => {
    if (!reciteCursor) {
      setRecitingPage(0);
      reciteWasOn.current = 0;
      return;
    }
    const prev = currentPageRef.current;
    const page = pageOfWord(reciteCursor, prev);
    const was = reciteWasOn.current;
    reciteWasOn.current = page;
    setRecitingPage(page);
    if (followSuspended || page <= prev) return;
    if (was !== prev && was !== prev + 1) return;
    recordPageReading(page, prev);
    currentPageRef.current = page;
    setCurrentPage(page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reciteCursor?.surah, reciteCursor?.ayah, reciteCursor?.position, followSuspended]);
  const recitingSurah = reciteCursor?.surah ?? 0;
  const recitingAyah = reciteCursor?.ayah ?? 0;
  // From memory on the page (§4.5.4): each word's ink — heard words in the
  // page's own, words passed unheard faint, and from the next word on blank
  // in their places (the line is set as before; nothing moves). Before the
  // place is found, the whole page is blank.
  const { palette: appPalette } = useAppPalette();
  const reciteWhere = reciteSnap.where;
  const reciteLive =
    reciteSnap.phase === 'listening' || reciteSnap.phase === 'finding' || reciteSnap.phase === 'paused';
  // A review on the page (D10) is hidden while it listens, except while
  // "Hold to see" is held; the words outside its portion stay shown, faint.
  const reviewHold = usePageReviewHold();
  const reviewHidden = reciteWhere?.kind === 'review' && reciteLive && !reviewHold;
  const reciteHidden =
    (reciteWhere?.kind === 'mushaf' && reciteWhere.hidden === true && reciteLive) || reviewHidden;
  const wordInkPages = useMemo(
    () =>
      !reciteHidden
        ? NO_PAGES
        : reciteWhere?.kind === 'mushaf'
          ? reciteWhere.pages
          : pagesOfWords(reciteSnap.words),
    [reciteHidden, reciteWhere, reciteSnap.words],
  );
  const mutedInk = appPalette.mutedSolid;
  const wordInk = useMemo<WordInk | null>(
    () =>
      reciteHidden
        ? makeWordInk(
            reciteSnap.words,
            reciteSnap.phase === 'finding' ? null : reciteSnap.cursor,
            mutedInk,
            reviewHidden ? 'faint' : undefined,
          )
        : null,
    [reciteHidden, reviewHidden, reciteSnap.words, reciteSnap.cursor, reciteSnap.phase, mutedInk],
  );

  const recitingAt = useMemo(
    () => (recitingSurah ? { surah: recitingSurah, ayah: recitingAyah } : null),
    [recitingSurah, recitingAyah],
  );

  useEffect(() => {
    if (!playback.active || !playback.playing || followSuspended) return;
    const page = findPageForAyah(
      playback.active.surah,
      playback.active.ayah,
      riwayah,
    );
    const prev = currentPageRef.current;
    if (page === prev) return;
    // The recitation turned the page, which is reading along with it: the
    // reading marker and a following bookmark go with it. The khatmah's
    // own progress is still credited only from the reader's turns.
    recordPageReading(page, prev);
    currentPageRef.current = page;
    setCurrentPage(page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    playback.active?.surah,
    playback.active?.ayah,
    playback.playing,
    followSuspended,
    riwayah,
  ]);

  // ── Ayah selection (QR-8) ───────────────────────────────────────────
  const [selected, setSelected] = useState<AyahSelection | null>(null);
  const [sheetVisible, setSheetVisible] = useState(false);
  const [sheetScrollAudio, setSheetScrollAudio] = useState(false);

  const openSelection = useCallback((ref: AyahRef, page: number, word?: number, wordAsked?: boolean) => {
    // WHILE THE MUṢḤAF LISTENS, A TAP ON AN ĀYAH IS "I AM HERE": the place
    // goes to the start of that āyah and no sheet opens over the sitting.
    if (!wordAsked && placeMushafReciteAt(ref.surah, ref.ayah)) return;
    setSelected(
      word != null
        ? { surah: ref.surah, ayah: ref.ayah, page, word, ...(wordAsked ? { wordAsked } : {}) }
        : { surah: ref.surah, ayah: ref.ayah, page },
    );
    setSheetScrollAudio(false);
    setSheetVisible(true);
  }, []);
  const closeSheet = useCallback(() => setSheetVisible(false), []);

  /**
   * THE SHEET FOLLOWS THE TAP; IT DOES NOT HOLD IT UP.
   *
   * A tap on an ayah does two things: it marks the ayah on the page, and
   * it mounts the sheet — a large tree, 150 ms of rendering the first
   * time on a Pixel 10 Pro. Rendered together, the mark waited for the
   * sheet: nothing on screen answered the finger for a quarter of a
   * second. These are the same three values, deferred: React renders the
   * mark first and the sheet straight after, and the readers hand the
   * sheet these, never the urgent ones.
   */
  const pointed = useMemo(
    () => (pointedAyah == null ? null : { surah: surahNumber, ayah: pointedAyah, page: findPageForAyah(surahNumber, pointedAyah, riwayah) }),
    [pointedAyah, surahNumber, riwayah],
  );
  const washed = sheetVisible && selected ? selected : pointed;
  const sheetSelected = useDeferredValue(selected);
  const sheetShown = useDeferredValue(sheetVisible);
  const sheetAudio = useDeferredValue(sheetScrollAudio);

  /**
   * Let the sheet go once it has finished leaving.
   *
   * `selected` is what keeps the <Modal> mounted, and closing only ever
   * cleared `sheetVisible` — so from the first tap on an ayah until the
   * reader was left, a dismissed modal stayed in the tree. On iOS that is
   * a spare view; on Mac Catalyst a modal is a presentation the window
   * knows about, and a dismissed one that never unmounts is how the
   * chrome above it stops answering the mouse. The sheet's own share card
   * carries a note about the same failure one level in.
   *
   * The delay is the dismissal, not a guess at one: unmounting on the
   * same commit as `visible={false}` takes the animation away with it.
   */
  useEffect(() => {
    if (sheetVisible || selected == null) return;
    const id = setTimeout(() => setSelected(null), 400);
    return () => clearTimeout(id);
  }, [sheetVisible, selected]);

  // Header "Recitation" button → unified sheet at the audio section,
  // anchored to the first ayah of the visible page (or the playing one).
  const lastAudioSignal = useRef(audioSheetSignal ?? 0);
  useEffect(() => {
    if (audioSheetSignal == null) return;
    if (audioSheetSignal === lastAudioSignal.current) return;
    lastAudioSignal.current = audioSheetSignal;
    const anchor = playback.active ?? pageStartAyah(currentPage, riwayah);
    setSelected({
      surah: anchor.surah,
      ayah: anchor.ayah,
      page: findPageForAyah(anchor.surah, anchor.ayah, riwayah),
    });
    setSheetScrollAudio(true);
    setSheetVisible(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioSheetSignal]);

  /**
   * THE AYAH OF THE DAY, WITH ITS TAFSIR (#154).
   *
   * The notification opens the reader on the ayah's page; this opens the
   * ayah itself in the sheet, on the Tafsir tab — the tab the sheet keeps
   * as the reader's pick, so it is the reader's choice from then on, as if
   * they had tapped it. Once: the screen clears the request when told.
   */
  useEffect(() => {
    if (tafsirAyah == null) return;
    const count = ayahCount(surahNumber);
    if (!Number.isInteger(tafsirAyah) || tafsirAyah < 1 || (count > 0 && tafsirAyah > count)) {
      onTafsirShown?.();
      return;
    }
    setQuranPrefs({ ayahSheetPanel: 'tafsir' });
    setSelected({
      surah: surahNumber,
      ayah: tafsirAyah,
      page: findPageForAyah(surahNumber, tafsirAyah, riwayah),
    });
    setSheetScrollAudio(false);
    setSheetVisible(true);
    onTafsirShown?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tafsirAyah, surahNumber]);

  // ── Jump-to-page (QR-11) ────────────────────────────────────────────
  const [jumpVisible, setJumpVisible] = useState(false);
  const jumpToPage = useCallback(
    (page: number) => {
      const clamped = Math.max(1, Math.min(totalPages, page));
      setCurrentPage(clamped);
      commitPageTurn(clamped, clamped); // record position; not a sequential turn
      // A scrub inside a following session is a destination chosen on
      // purpose, so that bookmark goes with it and is drawn there — see
      // `moveSessionToPage`. Without one, a jump still records nothing.
      moveSessionToPage(clamped, riwayah);
      setJumpVisible(false);
    },
    [commitPageTurn, totalPages, riwayah],
  );
  const peekPage = useCallback(
    (page: number) => {
      const clamped = Math.max(1, Math.min(totalPages, page));
      setCurrentPage(prev => (prev === clamped ? prev : clamped));
    },
    [totalPages],
  );

  // Leaving the reader must never tear down a presented overlay — see
  // `useOverlayDismissGuard`. The ayah sheet is an RN <Modal>; the jump
  // card is in-tree but is closed here too so "back" always means "close
  // what is open first", on both platforms.
  const closeOverlays = useCallback(() => {
    setSheetVisible(false);
    setJumpVisible(false);
  }, []);
  useOverlayDismissGuard(sheetVisible || jumpVisible, closeOverlays);

  // Keyed on the bookmarks and the plan, NOT on the state object. Every
  // page turn writes `lastRead`, which is a new state object, and with the
  // whole state as the key both of these were rebuilt on every turn — and
  // `marks` feeds the tint every mounted line is memoised on, so the turn
  // that should have touched nothing re-drew all of them. The plan is the
  // same reference until progress is actually recorded.
  const plan = activeKhatmah(quran);
  // Only a PINNED marker is drawn (`drawnReadingPosition`), and a pin is
  // rare and deliberate — so this key changes when the reader pins or
  // reads on from a pin, never on the page turns that key the concern
  // above.
  const reading = drawnReadingPosition(quran);
  const readingKey = reading ? `${reading.surah}:${reading.ayah}` : '';
  // The one following bookmark drawn on the page, if any — it stops being
  // drawn as soon as reading carries it along. Cheap to key on: it changes
  // once when the visit opens and once on the first turn, not per page.
  const anchorBookmarkId = useAnchorBookmarkId();
  // The marker, the pill and today's quota all depend on the day as well
  // as on the plan: on a plan paced to a date the day's cut is the day's,
  // and a reader still on the page at maghrib (or midnight) would go on
  // seeing yesterday's end — the pill naming one day while pressing it
  // finished another — until something else changed.
  const islamicDay = useIslamicDay();
  // Keyed on its ends, not on the status object: the round counter moves
  // inside the same range and must not re-tint the page.
  const drilled = playback.range;
  const rangeKey = drilled ? `${drilled.surah}:${drilled.from}:${drilled.to}` : '';
  const marks = useMemo<AyahMarkProps>(
    () => ({
      bookmarks: quran.bookmarks,
      anchorBookmarkId,
      readingPosition: readingKey
        ? { surah: Number(readingKey.split(':')[0]), ayah: Number(readingKey.split(':')[1]) }
        : null,
      khatmahPosition: plan?.position ?? null,
      // The finish line for the portion in hand. Null with no plan, and
      // null once the book is read — there is nothing left to aim at.
      khatmahTarget: plan ? khatmahMarkerAyah(plan) : null,
      playingRange: rangeKey
        ? {
            surah: Number(rangeKey.split(':')[0]),
            from: Number(rangeKey.split(':')[1]),
            to: Number(rangeKey.split(':')[2]),
          }
        : null,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [quran.bookmarks, plan, readingKey, anchorBookmarkId, islamicDay, rangeKey],
  );

  /**
   * Today's own quota — issue #46.
   *
   * "Display today's specific reading progress directly in the reader
   * view so users can monitor their daily target without exiting to the
   * dashboard." The numbers are the card's own (`khatmahPages`), so the
   * reader and the dashboard cannot disagree about what today is.
   */
  // Recomputed when the Islamic day turns as well: a reader still on the
  // page at maghrib would otherwise be shown the finished day's quota
  // until they touched something.
  const todayQuota = useMemo(
    () => (plan ? khatmahPages(plan, riwayah) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [plan, riwayah, islamicDay],
  );

  const finish = useMemo<KhatmahFinish | null>(() => {
    if (!plan) return null;
    const at = khatmahMarkerAyah(plan);
    if (!at) return null;
    // The day the press would actually finish — today's while today is
    // unread, and the next one once it is done. On a plan paced to a date
    // those differ (`khatmahFinishTarget`), and a pill whose number
    // disagreed with what pressing it did would be worse than no pill.
    const day = khatmahFinishTarget(plan).day;
    return {
      page: findPageForAyah(at.surah, at.ayah, riwayah),
      day,
      // A day number means nothing without a calendar beside it.
      // The day the plan is counted from, which is where it was last
      // paced rather than where it began (`khatmahDayAnchor`).
      when: khatmahDayWhen(khatmahDayAnchor(plan), day),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, riwayah, islamicDay]);

  return {
    quran,
    marks,
    finish,
    todayQuota,
    playback,
    riwayah,
    totalPages,
    nightMode,
    tone,
    pageBg,
    ornament,
    currentPage,
    setCurrentPage,
    commitPageTurn,
    recitingAt,
    recitingPage,
    wordInk,
    wordInkPages,
    suspendFollow,
    resumeFollow,
    selected,
    washed,
    sheetVisible,
    sheetSelected,
    sheetShown,
    sheetAudio,
    sheetScrollAudio,
    openSelection,
    closeSheet,
    jumpVisible,
    openJump: useCallback(() => setJumpVisible(true), []),
    closeJump: useCallback(() => setJumpVisible(false), []),
    jumpToPage,
    peekPage,
  };
}

/**
 * A measured dimension that only reaches the page once it has stopped moving.
 *
 * Toggling fullscreen is not one layout, it is a burst of them: the nav header
 * goes, the status bar goes, the safe-area insets change, and the list
 * re-measures after each. Every one of those published a new page-box height,
 * and a mushaf page — 15 justified lines, ~260 drawn pieces — was laid out at
 * each. Measured on an emulator, one toggle produced line heights of 87.1,
 * 84.1, 86.1 and finally 97.1 dp over 184 ms: four full text layouts of every
 * mounted page, three of them thrown away before a frame was ever shown at
 * that size.
 *
 * Memoization cannot help with this — the props genuinely differ each time.
 * The fix is to stop asking the page to lay out at sizes that are on their way
 * somewhere else. The first measurement is taken immediately, since there is
 * nothing on screen yet to protect; after that a change has to hold still for
 * `quietMs` before it is published. The window is comfortably inside the
 * chrome's own transition, so the page resizes once, when the chrome settles.
 */
export function useSettledMeasure(value: number, quietMs = 100): number {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    if (value === settled) return;
    // First real measurement, or a reset to "unmeasured" — no reason to wait.
    if (settled === 0 || value === 0) {
      setSettled(value);
      return;
    }
    const id = setTimeout(() => setSettled(value), quietMs);
    return () => clearTimeout(id);
  }, [value, settled, quietMs]);
  return settled;
}

