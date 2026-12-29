/**
 * The muṣḥaf, as a screen: the page reader plus everything the navigator
 * needs to know to hold it — the header controls, the page-coloured
 * chrome, fullscreen, orientation, and the one gesture the Mac has to
 * give up.
 *
 * Until 2 September this and the translation reader were one 980-line
 * screen switching on `isMushaf` in its header effect, its content style,
 * its sheets and its render. Every muṣḥaf concern — the riwayah chip, the
 * fullscreen button, the page-derived title, the night-mode header tint,
 * the trackpad gesture — was a branch inside something the translation
 * reader also ran. They share a route and a toggle, and that is all they
 * share; `QuranSurahScreen` is the route now, and this is the muṣḥaf.
 */
// tokens-ok: mushaf page tones for the reader chrome; not app palette
import { findPageForAyah } from '../../quran/pages';
import { useCallback, useEffect, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useWindowSize } from '../../responsive/windowSize';
import { useTranslation } from 'react-i18next';
import { RiwayahIcon, TilawahIcon } from '../../quran/audio/PlaybackIcons';
import { PageListenSheet } from '../../quran/audio/PageListenSheet';
import { ListIcon, TranslationIcon } from '../../theme/icons';
import { desktopSize } from '../../responsive/desktop';
import {
  MushafLockHeaderButton,
  MushafToneHeaderButton,
  MushafFullscreenHeaderButton,
  useSettledMeasure,
} from '../../quran/mushafReaderCore';
import { TabBackButton } from '../../navigation/TabBackButton';
import { useAppPalette } from '../../hooks/useAppPalette';
import { isMacCatalyst } from '../../responsive/breakpoints';
import { useDeviceClass } from '../../responsive/deviceClass';
import { useLandscapeFullscreen } from '../../quran/landscapeFullscreen';
import type { SurahIndex } from '../../quran/quran';
import { MushafReader } from '../../quran/MushafReader';
import { MushafReciteBar, mushafResumePage, ReciteHeaderButton, useMushafRecite } from '../../quran/recite/ayahsRecite';
import { ReciteFirstSheet } from '../../quran/recite/useReviewRecite';
import { MushafReviewBar, useMushafReview, type PageReview } from '../../quran/recite/mushafReview';
import { SIDEBAR_WIDTH, sidebarShown } from '../../quran/MushafIndexSidebar';
import { resolveRiwayah, riwayahById } from '../../quran/riwayat';
import { useRiwayahAvailability } from '../../quran/riwayahData';
import { surahName } from '../../quran/surahName';
import { useFullscreenVeil } from '../../quran/fullscreenVeil';
import { useSwitchRiwayah } from '../../quran/useSwitchRiwayah';
import { mushafTone, toneIsDark } from '../../quran/mushafTone';
import { usePageGround } from '../../quran/useScrubberChrome';
import {
  useQuranHydrated,
  useQuranPrefs,
} from '../../quran/quranState';
import type { RootStackParamList } from '../../navigation/types';
import {
  usePublishBackAnswer,
  type BackInterceptRef,
} from '../../navigation/backIntercept';
import { TYPE } from '../../theme/typography';
import { SessionDot, useSessionColor } from '../../quran/SessionDot';
import { PageProgressMark, usePageProgress } from '../../quran/PageProgressMark';
import { RiwayahPicker } from '../../quran/RiwayahPicker';
import { SPACING } from '../../theme/tokens';
import { isRtlLanguage } from '../../i18n/layoutDirection';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useVerticalBar } from '../../native/VerticalBar';
import { VERTICAL_BAR_TITLE_H } from '../../quran/phonePageGeometry';
import { useHasNavigationButtons } from '../../navigation/tabBarInset';
import { TABULAR_MAX_FONT_SCALE } from '../../theme/textScale';

const isIOS = Platform.OS === 'ios';

type Props = {
  surah: SurahIndex;
  surahNumber: number;
  /** Open at an explicit page (deep links from Juz/Page/Bookmark nav). */
  initialPage?: number;
  /**
   * Switch to the verse-by-verse reader, when there is one to switch to.
   *
   * Absent when `settings.quranVerseByVerseEnabled` is off, which is the
   * default — the muṣḥaf is then the only reader and the header does not
   * offer a way out of it.
   */
  onToggleMode?: () => void;
  /** The page on screen, as it changes: the visit follows the muṣḥaf (QuranSurahScreen). */
  onPage?: (page: number) => void;
  /**
   * Where to publish what Android's back button should do here — see the
   * long note at its other end, in QuranSurahScreen.
   */
  onBackAnswer?: BackInterceptRef;
  /** A Hifz review recited on the page (D10, QuranSurahScreen decides). */
  hifzReview?: PageReview;
  /** Open this āyah's sheet on its Tafsir tab (#154); `onTafsirShown` once it is. */
  tafsirAyah?: number;
  /** The āyah that was looked for, shown for a few seconds (#181). */
  pointedAyah?: number;
  onTafsirShown?: () => void;
};

export function MushafSurahScreen({
  surah,
  surahNumber,
  initialPage,
  onToggleMode,
  onPage,
  onBackAnswer,
  hifzReview,
  tafsirAyah,
  pointedAyah,
  onTafsirShown,
}: Props) {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — resolveRiwayah() (pageCache); surahName() (i18n.language  [src/i18n/index.ts)
  // (tools/compiler-impure.ts; babel.reactCompiler.js has why that matters).
  'use no memo';
  const { t, i18n } = useTranslation();
  const isArabic = i18n.language === 'ar';
  const sessionColor = useSessionColor();
  const { palette } = useAppPalette();
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const quranPrefs = useQuranPrefs();
  const quranHydrated = useQuranHydrated();
  // Paper, sepia or night — the header's tint and the content colour
  // follow the PAGE, not the app theme (on "auto" the page itself follows
  // the theme, which is the one place the two agree by construction).
  const tone = mushafTone(quranPrefs, palette.isDark);
  const ground = usePageGround(tone);
  const columnInk = toneIsDark(tone) ? '#f2f2f2' : '#1a1a1a'; // tokens-ok-line: the header's page ink

  /** The headphones' sheet: the recitation's options for the page on screen. */
  const [listenOpen, setListenOpen] = useState(false);
  const [riwayahPickerVisible, setRiwayahPickerVisible] = useState(false);

  /**
   * The riwayah the toggle would switch TO.
   *
   * Computed from the table, not from `riwayah === 'hafs' ? 'warsh' : …`:
   * QUL publishes fonts for five non-Hafs riwayat and each is one dataset
   * away (`docs/design/riwayat-plan.md` §5), so this cycles through
   * whatever the build actually carries. With two it is a toggle; with
   * four it is still correct.
   */
  // What this device can draw, which changes when a muṣḥaf is added in
  // Manage downloads. Without the subscription the toggle would stay
  // hidden until the screen happened to re-render for some other reason.
  useRiwayahAvailability();
  const riwayah = resolveRiwayah(quranPrefs.riwayah);

  // Shared with Settings → Qur'an, which can switch muṣḥaf too — the
  // one-time reflow notice belongs to the ACT, not to this screen.
  const { switchRiwayah, notice: riwayahNotice } = useSwitchRiwayah();

  const [isFullscreen, setIsFullscreen] = useState(false);
  /**
   * BESIDE AN iPHONE'S VERTICAL BAR the header's controls go into the
   * bar's column — back at the top, then recitation and the page tone —
   * and the navigation bar gives way to a one-line title, so the page
   * starts higher. Phone reader only; fullscreen is unchanged.
   */
  const vbar = useVerticalBar();
  // Follows the screen: a foldable is a phone folded and large unfolded.
  const deviceClass = useDeviceClass();
  const insets = useSafeAreaInsets();
  /** Android's back, home and recents, which full screen puts away. */
  const navButtons = useHasNavigationButtons();
  const columnChrome = vbar != null && deviceClass === 'phone' && !isFullscreen;
  /**
   * Every way in and out of fullscreen goes through the veil — see
   * `fullscreenVeil.ts` for why the change is hidden behind a fade.
   */
  const { veil, request: requestFullscreen } = useFullscreenVeil(setIsFullscreen);
  /**
   * Stable. This one function reaches every mushaf page — a tap anywhere on
   * the page toggles fullscreen — so when it was an inline arrow it changed
   * identity on every render of this screen, and with it the callback each
   * page hands to each of its fifteen lines. That is what defeated the memo
   * the whole way down: a page laid itself out again for a screen re-render
   * that had nothing to do with it.
   */
  const toggleFullscreen = useCallback(() => requestFullscreen(), [requestFullscreen]);

  /**
   * Back leaves fullscreen, and only then leaves the reader.
   *
   * Out of fullscreen this answers false and the press falls through to
   * the ordinary one-level-at-a-time rule, so back out of the reader is
   * unchanged. Reported as #43: the chrome is gone, a tap on a word opens
   * an ayah rather than bringing it back, and an edge-swipe on a phone
   * with gesture navigation leaves the app rather than the mode.
   */
  usePublishBackAnswer(
    onBackAnswer,
    useCallback(() => {
      if (!isFullscreen) return false;
      requestFullscreen(false);
      return true;
    }, [isFullscreen, requestFullscreen]),
  );

  /**
   * Header title for mushaf mode — the surah the visible PAGE starts with,
   * which drifts away from the route's surah as the reader is paged.
   *
   * Held as state (rather than the reader calling `navigation.setOptions`
   * directly) so this screen stays the single writer of the title. With
   * two writers the header effect below — which re-runs on fullscreen
   * toggles, palette and night-mode changes — kept clobbering the reader's
   * value with the route's static `surah.romanized`.
   */
  /**
   * The page on screen, reported by the reader as it turns — the nav
   * header draws the khatmah's done-mark beside the surah name and has
   * no other way to know which page that name belongs to.
   */
  // The surah's first page until a page is drawn: with the muṣḥaf not yet
  // downloaded none is, and the way to the verses led to al-Fātiḥah.
  const [markPage, setMarkPage] = useState(() => initialPage ?? findPageForAyah(surahNumber, 1, riwayah));
  /** Listening on the page (recite/ayahsRecite.tsx): Ḥafṣ only. */
  const recite = useMushafRecite();
  const resumePage = mushafResumePage(recite.resumable);
  /** A Hifz review on the page (D10): its own bar, and no header microphone beside it. */
  const pageSitting = useMushafReview(hifzReview, surahNumber);
  const reciteOn = recite.available && riwayah === 'hafs' && hifzReview == null;
  const { active: reciteActive, start: reciteStart, stop: reciteStop, onPage: reciteOnPage } = recite;
  const handleReaderPageChange = useCallback((page: number) => {
    setMarkPage(page);
    // Listening goes where the page goes, by hand or by the reciter.
    reciteOnPage(page);
  }, [reciteOnPage]);
  const pageProgress = usePageProgress(markPage, riwayah);
  useEffect(() => {
    onPage?.(markPage);
  }, [markPage, onPage]);
  const [readerTitle, setReaderTitle] = useState<string | null>(null);
  const handleReaderTitleChange = useCallback((title: string) => {
    setReaderTitle(title);
  }, []);

  /**
   * THE CHIPS GO DEAD AFTER THE WINDOW IS RESIZED.
   *
   * Audio, Tafsir and the riwayah chip live in the NATIVE navigation bar:
   * `headerRight` is a React tree that react-native-screens hosts inside a
   * UIKit bar subview, and RN lays that tree out against the width the
   * subview had when it was last rendered. Nothing in this effect's inputs
   * changes when a Mac window is dragged wider — not the title, not the
   * tone, not the riwayah — so the header was never re-rendered, and the
   * chips kept the frames they were given at the old width while UIKit
   * moved the bar to the new one. They still DRAW in the right place; the
   * views that answer a click are somewhere else. The same goes for the
   * round trip through fullscreen, where the bar is torn down and rebuilt
   * while the reader's own React tree does not change at all.
   *
   * So the window's size is an input to the header, and the chips are
   * keyed on it: a changed key rebuilds the subview rather than diffing
   * into the stale one. Settled, not live — a drag is a hundred widths and
   * only the last one is worth a rebuild.
   */
  const win = useWindowSize();
  /** The index over the page, where there is no room for it beside. */
  const [indexOpen, setIndexOpen] = useState(false);
  const closeIndex = useCallback(() => setIndexOpen(false), []);
  const headerW = useSettledMeasure(Math.round(win.width));
  const headerH = useSettledMeasure(Math.round(win.height));

  // On its side, a phone reads fullscreen — see `landscapeFullscreen.ts`.
  useLandscapeFullscreen(
    deviceClass === 'phone' && win.width > win.height,
    isFullscreen,
    setIsFullscreen,
  );
  // A different surah means the reader's page title no longer applies. Taken back while
  // rendering, not in an effect: the reader's own effects run first, and one that opened
  // where the reciter is had said its title by then and never said it again.
  const [titledSurah, setTitledSurah] = useState(surahNumber);
  if (titledSurah !== surahNumber) {
    setTitledSurah(surahNumber);
    setReaderTitle(null);
  }

  useEffect(() => {
    if (!surah) return;
    /**
     * Screen container inset (v2.8.2). The navigator pads every screen's
     * content by the bottom safe area in the THEME background colour
     * (RootNavigator `contentStyle`). Under the mushaf, whose page is white
     * (or near-black at night), that pad reads as a strip of app background
     * along the screen edge where the page should reach it. The reader
     * paints its own page colour edge to edge and applies the safe-area
     * insets — cutout included — itself, so here it just gets the window.
     */
    // Before the stored blob is read, the tone is its default of paper, so
    // this would paint the screen pure white and then flip to black a
    // moment later when the real preference arrives. Hold the app's own
    // background until we actually know — it is the colour already on
    // screen, so waiting shows as nothing at all, where guessing shows as a
    // full-window white flash on a large Mac Catalyst window.
    const dark = toneIsDark(tone);
    const contentStyle = {
      backgroundColor: !quranHydrated ? palette.bg : ground,
    };
    /**
     * Header colours follow the PAGE, not the app theme.
     *
     * On iOS the header is transparent and blurred over whatever is beneath
     * it, and its title is painted in the theme's text colour. Mushaf night
     * mode is independent of the app theme, so a light theme reading a night
     * page put near-black title text over a near-black page — there, but only
     * if you already knew where to look. The mirror case (dark theme, light
     * page) is the same mistake the other way round.
     */
    /**
     * …and on Android too (redesign plan §4, "the immersive reader"). The
     * Android header is opaque in the app's background colour, so a night
     * page under a light theme ran under a white bar with a black title —
     * the seam the fullscreen mode exists to remove, but out of fullscreen.
     * The bar is now painted in the page colour and its title and buttons
     * in the page's ink, on both platforms: the reader is the page, edge to
     * edge, and the app's own chrome waits behind the back button.
     */
    const ink = dark ? '#f2f2f2' : '#1a1a1a';
    /**
     * THE TITLE IS CENTRED OVER THE PAGE, NOT OVER THE WINDOW (v2.24.1).
     *
     * The navigation bar spans the whole window and centres its title in
     * itself. On a Mac (or a wide iPad) the index sidebar takes the
     * leading ~SIDEBAR_WIDTH of the row beneath it, so the reader's own
     * centre is half a sidebar further along — and "• An-Nisaa" sat
     * visibly left of the page it names. Shift it by exactly that half,
     * and only while the sidebar is actually up: same predicate as the
     * reader, so the two can never disagree (`sidebarShown` — which a
     * phone answers no to at any width, since the phone reader has no
     * index; a phone in landscape is wide enough to fit one and used to
     * get the shift for a sidebar that was not there).
     *
     * A transform rather than a padding: the title is a centred subview
     * UIKit positions, and padding inside it moves the text within a box
     * that stays where it was. Transforms are not mirrored by the tree's
     * `direction: 'rtl'`, so the sign is chosen here — in Arabic the
     * sidebar is on the trailing edge and the page centre moves left.
     */
    const sidebarUp = sidebarShown(headerW, deviceClass);
    const isRtl = isRtlLanguage(i18n.language);
    const titleShift = sidebarUp ? (isRtl ? -1 : 1) * (SIDEBAR_WIDTH / 2) : 0;
    const webSpread = Platform.OS === 'web' && deviceClass !== 'phone';
    /**
     * A narrow window carries what a phone's bar does. The lock and the page's
     * colour are for a wider one (the colour is in the muṣḥaf picker too), and
     * the name keeps to what the buttons leave: it lay under them.
     */
    const tight = webSpread && headerW < TIGHT_HEADER;
    const titleRoom = webSpread && !sidebarUp ? { maxWidth: Math.max(0, headerW - 2 * (tight ? 146 : 210)) } : null;
    const headerTitleRow = {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: desktopSize(6),
      ...titleRoom,
      ...(titleShift !== 0 ? { transform: [{ translateX: titleShift }] } : null),
    };
    /**
     * THE BAR IS THE PAGE'S COLOUR ON A MAC — PAINTED, NOT CONFIGURED.
     *
     * `headerBlurEffect` is an iOS API and Catalyst is iOS by
     * `Platform.OS`, so the Mac took the blur branch and drew the bar as a
     * system material: a strip a shade lighter than the paper under it,
     * with a hard edge across the top of the page. A desktop window has
     * nothing to blur either — the content does not scroll under the bar
     * the way a phone's does.
     *
     * `headerStyle.backgroundColor` does NOT fix it. The root navigator
     * sets `headerTransparent` on iOS so the reader can reach the top of
     * the window, and a translucent Catalyst bar ignores the colour: a
     * build with the bar set to FLAT RED and `headerBlurEffect: 'none'`
     * came out exactly as before, pixel for pixel. A `headerBackground`
     * view does paint — the same experiment in green filled the strip
     * edge to edge — so the colour is painted here rather than asked for.
     *
     * Two regions, because the bar spans the whole window and the window
     * is not one surface: the muṣḥaf's index sits under the leading
     * ~SIDEBAR_WIDTH of it. The transparent bar showed the sidebar
     * through there, and it should keep looking that way; only the part
     * over the page becomes the page. `left`/`right` rather than
     * `start`/`end` because this is the physical side the sidebar is on,
     * chosen by the layout direction (see the title shift above).
     */
    /**
     * THE BROWSER'S SPREAD WEARS THE iPAD'S BAR.
     *
     * The web header was an opaque strip in the page's colour across the
     * whole window: it covered the top of the index sidebar, so the dark
     * list started under a band of paper, and its controls sat loose on
     * it. On the iPad the bar is clear — the sidebar runs to the top of
     * the window under the back button, the page runs under the title —
     * and the controls sit in capsules (`webGlass` below). Same here.
     */
    const barChrome = webSpread
      ? {
          headerTransparent: true,
          headerShadowVisible: false,
          headerStyle: { backgroundColor: 'transparent' },
        }
      : isMacCatalyst
      ? {
          headerStyle: { backgroundColor: 'transparent' },
          headerBackground: () => (
            <View style={{ flex: 1, backgroundColor: ground }}>
              {sidebarUp ? (
                <View
                  style={[
                    {
                      position: 'absolute' as const,
                      top: 0,
                      bottom: 0,
                      width: SIDEBAR_WIDTH,
                      backgroundColor: palette.bg,
                    },
                    isRtl ? { right: 0 } : { left: 0 },
                  ]}
                />
              ) : null}
            </View>
          ),
        }
      : isIOS
        ? { headerBlurEffect: (dark ? 'dark' : 'light') as 'dark' | 'light' }
        : {
            /**
             * THE ANDROID HEADER FLOATS OVER THE PAGE, LIKE iOS'S.
             *
             * It used to be in the layout flow, and hiding it for
             * fullscreen resized the screen's content: react-native-
             * screens moves the content up before it re-measures it, so
             * for one frame a band the header's height opened at the
             * BOTTOM of the window, showing the navigator's own
             * background — a flash of app green under a night page,
             * outside anything the reader could paint over (seen in a
             * 30fps recording, 2026-09-25). A header that overlays the
             * content changes no layout when it goes: the reader pads
             * below it out of fullscreen (`chromePad`, the same as iOS)
             * and the toggle is a fade behind the veil and nothing else.
             * Painted the page colour, so it looks exactly as it did.
             */
            headerTransparent: true,
            headerStyle: { backgroundColor: ground },
          };
    const pageChrome = quranHydrated
      ? {
            ...barChrome,
            headerTintColor: ink,
            headerTitleStyle: {
              color: ink,
              writingDirection: isArabic ? 'rtl' : 'ltr',
              // writingDirection is a valid TextStyle prop, but react-navigation
              // types the title style as a narrower Pick<> that omits it.
            } as any,
            headerLargeTitleStyle: {
              color: ink,
              writingDirection: isArabic ? 'rtl' : 'ltr',
            } as any,
          }
        : null;
    /**
     * MAC: THE PAGE SWIPE AND THE BACK SWIPE ARE THE SAME GESTURE.
     *
     * Turning a page with a two-finger trackpad swipe closed the muṣḥaf
     * instead. UIKit routes that swipe to the navigation controller's
     * interactive pop, and the pop gets it first — so the reader never saw
     * the scroll it was asked to page on, and the screen went back to the
     * surah list mid-āyah.
     *
     * A touch device tells the two apart by where the finger starts: the
     * pop is an EDGE pan, and a swipe that begins in the middle of the page
     * is unambiguously a page turn. A trackpad has no edges to start from,
     * so the same gesture has to mean one thing, and inside a reader it
     * means the page.
     *
     * Only in the muṣḥaf, and only on the Mac. The tafsir reader scrolls
     * vertically and has no page swipe to lose, and on iPad the edge pan
     * is still an edge pan. Going back on the Mac keeps the header's back
     * button, ⌘[, and the surah sidebar.
     */
    /**
     * MAC: THE PAGE SWIPE AND THE BACK SWIPE ARE THE SAME GESTURE.
     *
     * Turning a page with a two-finger trackpad swipe closed the muṣḥaf
     * instead. UIKit routes that swipe to the navigation controller's
     * interactive pop, and the pop gets it first — so the reader never saw
     * the scroll it was asked to page on, and the screen went back to the
     * surah list mid-āyah.
     *
     * A touch device tells the two apart by where the finger starts: the
     * pop is an EDGE pan, and a swipe that begins in the middle of the page
     * is unambiguously a page turn. A trackpad has no edges to start from,
     * so the same gesture has to mean one thing, and inside a reader it
     * means the page.
     *
     * Only here, and only on the Mac. The translation reader scrolls
     * vertically and has no page swipe to lose, and on iPad the edge pan
     * is still an edge pan. Going back on the Mac keeps the header's back
     * button, ⌘[, and the surah sidebar.
     */
    /**
     * AND THE READING LOCK (#75). With the page's own swipe switched off
     * the horizontal pan reaches the navigator, whose interactive pop
     * takes it — a swipe on a locked page closed the muṣḥaf (seen on the
     * iPhone simulator, in Arabic, where the pop's edge is the whole
     * width RN hands it). Locked means "this page stays": the back
     * gesture goes with the page turn, and the header's arrow — reached
     * by the deliberate hold that brings the chrome back — stays.
     */
    const gestureEnabled = !isMacCatalyst && !quranPrefs.touchLock;

    if (isFullscreen) {
      navigation.setOptions({
        headerShown: false,
        // Back, home and recents go with the rest: the status bar was hidden
        // and they stayed, a strip of the page theirs in full screen.
        ...(navButtons ? { navigationBarHidden: true } : null),
        gestureEnabled,
        // 'default', not 'all'. react-native-screens maps 'all' to Android's
        // SCREEN_ORIENTATION_FULL_SENSOR, which includes UPSIDE-DOWN
        // portrait — and the pager renders nothing at 180° (verified on the
        // emulator: header intact, not a single list cell laid out, and it
        // does not recover on rotating back). 'default' leaves the activity
        // UNSPECIFIED, so the platform's own policy applies: landscape yes,
        // upside-down no. On iOS 'default' means the Info.plist list, which
        // is portrait + both landscapes on iPhone.
        orientation: 'default',
        contentStyle,
      });
      return;
    }
    const backButton = navigation.canGoBack() ? (
      <TabBackButton
        onPress={() => navigation.goBack()}
        inNativeHeader
        // Over the index in a browser (the sidebar keeps the app's own
        // colours), the arrow takes the index's ink, not the page's.
        color={webSpread && sidebarUp ? String(palette.textSolid) : ink}
        chevron={Platform.OS === 'ios' || (Platform.OS === 'web' && deviceClass !== 'phone')}
      />
    ) : null;
    // The riwayah's button — only in the muṣḥaf, because the translation
    // reader draws its Arabic from the ayah database, which is Hafs. A
    // control that appeared to change the script there would be lying.
    //
    // ALWAYS THERE, as the controls on the right are. It used to be a pill
    // naming the muṣḥaf, shown only once a second one was installed — so a
    // reader who had never heard of the others had no way to find them
    // from the page. The picker it opens lists every muṣḥaf, the absent
    // ones with "tap to add", which is the whole of the discovery.
    const riwayahChip = (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('quran.riwayahPickerOpen', {
          defaultValue: 'Reading tradition: {{name}}. Tap to change.',
          name: t(riwayahById(riwayah).nameKey, riwayahById(riwayah).arabic),
        })}
        onPress={() => setRiwayahPickerVisible(true)}
        hitSlop={10}
        style={({ pressed }) => [{ paddingHorizontal: SPACING.xs }, pressed && riwayahPill.pressed]}>
        {/* The same size and ink as the controls across the bar. */}
        <RiwayahIcon color={ink} size={desktopSize(22)} />
      </Pressable>
    );
    // A window with no room for the index beside the page opens it over the
    // page instead: without this the only ways to another surah were the page
    // number at the foot and back to the list.
    const indexButton =
      deviceClass !== 'phone' && !sidebarUp ? (
        <Pressable
          testID="reader-index"
          accessibilityRole="button"
          accessibilityLabel={t('quran.searchSurahOrPage', 'Search surah or page')}
          onPress={() => setIndexOpen(open => !open)}
          hitSlop={8}
          style={({ pressed }) => [{ paddingHorizontal: SPACING.xs }, pressed && riwayahPill.pressed]}>
          <ListIcon color={ink} size={desktopSize(22)} />
        </Pressable>
      ) : null;
    // The other reader (verse by verse), on the right — when there is one:
    // it is switched on in Settings → Quran, or the visit is a Hifz review.
    // With none, its place is the headphones': what to hear of this page,
    // which was otherwise only in an āyah's sheet.
    const viewChip = onToggleMode ? (
      <Pressable
        testID="reader-to-verses"
        accessibilityRole="button"
        accessibilityLabel={t('quran.switchToTranslation', 'Switch to translation view')}
        onPress={onToggleMode}
        hitSlop={10}
        style={({ pressed }) => [{ paddingHorizontal: SPACING.xs }, pressed && riwayahPill.pressed]}>
        <TranslationIcon color={ink} size={desktopSize(22)} />
      </Pressable>
    ) : (
      <Pressable
        testID="reader-listen"
        accessibilityRole="button"
        accessibilityLabel={t('quran.listenToPage', 'Listen to this page')}
        onPress={() => setListenOpen(true)}
        hitSlop={10}
        style={({ pressed }) => [{ paddingHorizontal: SPACING.xs }, pressed && riwayahPill.pressed]}>
        <TilawahIcon color={ink} size={desktopSize(22)} />
      </Pressable>
    );
    navigation.setOptions({
      // Beside a vertical bar the screen draws its own title and column.
      headerShown: !columnChrome,
      ...(navButtons ? { navigationBarHidden: false } : null),
      gestureEnabled,
      // The mushaf rotates with the device whether or not the chrome is
      // hidden — the phone reader has a landscape layout of its own (a 1.6×
      // reading zoom in a scrolling column), and having to enter fullscreen
      // first to use it was not something anyone would guess. Everything
      // else in the app stays portrait.
      orientation: 'default',
      contentStyle,
      ...(pageChrome ?? {}),
      // The reader's page-derived surah wins once it has reported one.
      // Either way the NAME follows the app language — an Arabic UI over a
      // page of Arabic script should not be titled "Al-Fatihah".
      title: readerTitle || surahName(surah, i18n.language),
      /**
       * A PULSING DOT BESIDE THE NAME, in the colour of whichever trail
       * is keeping this reading (issue #54) — a following bookmark, the
       * khatmah, or the reading marker.
       *
       * `headerTitle` rather than `title` alone, because a dot is not a
       * string. It takes the ink and the writing direction the header was
       * already giving the title, so the text is the same text arriving
       * by a different prop. Every open reader now has an owner and so a
       * dot; `headerTitle` still falls back to the platform's own title
       * when there is no session at all, which is what a screenshot or a
       * cold start sees before the effect has run.
       */
      ...(sessionColor || pageProgress
        ? {
            headerTitle: () => (
              <View style={headerTitleRow}>
                {sessionColor ? <SessionDot color={sessionColor} size={8} /> : null}
                {pageProgress ? (
                  <PageProgressMark
                    state={pageProgress}
                    page={markPage}
                    riwayah={riwayah}
                    size={9}
                  />
                ) : null}
                <Text
                  numberOfLines={1}
                  maxFontSizeMultiplier={TABULAR_MAX_FONT_SCALE}
                  style={{
                    flexShrink: 1,
                    color: ink,
                    fontSize: tight ? TYPE.footnote.fontSize : TYPE.headline.fontSize,
                    fontWeight: '400',
                    writingDirection: isArabic ? 'rtl' : 'ltr',
                  }}>
                  {readerTitle || surahName(surah, i18n.language)}
                </Text>
              </View>
            ),
          }
        : {}),
      /**
       * THE RIWAYAH SITS BY THE BACK ARROW.
       *
       * The right side had grown to four controls — audio, the
       * translation switch, the riwayah and fullscreen — and the left
       * held only the arrow. The riwayah (which muṣḥaf this is) moved
       * across; audio stays with the view controls.
       *
       * `headerLeft` takes the system back control's slot rather than
       * sharing it, so the arrow is drawn here too (`TabBackButton`, the
       * app's own, as the translation reader does) — and only when there
       * is somewhere to go back to, as the system's would be. The swipe
       * and the hardware back do not go through it.
       */
      headerLeft: () =>
        webSpread ? (
          // The iPad's arrangement (see `unstable_headerLeftItems` below):
          // the arrow in its own capsule over the index, the riwayah past
          // the index, at the page's leading edge.
          <View key={`left-${headerW}x${headerH}`} style={headerSide.row}>
            {backButton ? <View style={[webGlass.capsule, webGlass.round]}>{backButton}</View> : null}
            {sidebarUp ? (
              <View style={{ width: Math.max(0, SIDEBAR_WIDTH - WEB_RIWAYAH_PAST_INDEX) }} />
            ) : null}
            {riwayahChip}
            {indexButton}
          </View>
        ) : (
        <View
          // Keyed on the settled window size — see the note by `headerW`.
          key={`left-${headerW}x${headerH}`}
          style={[
            headerSide.row,
            navigation.canGoBack() ? null : headerSide.padStart,
          ]}>
          {backButton}
          {riwayahChip}
          {indexButton}
        </View>
      ),
      /**
       * WITH THE INDEX UP, THE RIWAYAH STANDS OVER THE PAGE (Mac, iPad).
       *
       * The bar's leading slot is over the index sidebar, so the pill sat
       * above the surah list, beside the back arrow — a control about the
       * page, over the list. Here it is on the same bar as the page's own
       * controls, at the page's leading edge, opposite them: the arrow
       * keeps the corner, a fixed space carries the pill past the index.
       * Separate items, so the arrow keeps its capsule and the space
       * between them is empty bar. Without the index (a narrow window, an
       * iPad held upright) the slot is over the page already and the pair
       * stay together as above.
       */
      unstable_headerLeftItems:
        Platform.OS === 'ios' && sidebarUp && riwayahChip
          ? () => [
              ...(backButton
                ? [{ type: 'custom' as const, element: <View key={`back-${headerW}x${headerH}`}>{backButton}</View> }]
                : []),
              // The space as an item of its own: React Navigation drops
              // `spacing` items beside custom ones. No glass behind it, and
              // none behind the pill, which draws its own.
              {
                type: 'custom' as const,
                hidesSharedBackground: true,
                element: <View style={{ width: Math.max(0, SIDEBAR_WIDTH - RIWAYAH_PAST_INDEX) }} />,
              },
              {
                type: 'custom' as const,
                hidesSharedBackground: true,
                element: (
                  <View key={`riwayah-${headerW}x${headerH}`} style={headerSide.row}>
                    {riwayahChip}
                  </View>
                ),
              },
            ]
          : undefined,
      headerRight: () => (
        // Wider gaps on the Mac: these are pointer targets on a desktop,
        // not thumb targets on a tablet, and Catalyst has already scaled
        // the whole row down (responsive/desktop.ts).
        <View
          // Keyed on the settled window size — see the note by `headerW`.
          key={`chips-${headerW}x${headerH}`}
          style={[
            {
              flexDirection: 'row',
              gap: desktopSize(14),
              alignItems: 'center',
            },
            // One capsule for the page's controls, as the iPad groups them.
            webSpread ? [webGlass.capsule, webGlass.group] : null,
          ]}>
          {reciteOn ? (
            <ReciteHeaderButton
              active={reciteActive}
              size={desktopSize(22)}
              // One ink across the bar, like the marks beside it.
              color={ink}
              onPress={() => (reciteActive ? reciteStop() : void reciteStart(markPage))}
            />
          ) : null}
          {viewChip}
          {/* The page tone, up here from the page bar: toggled a few times
              a year, where fullscreen — now the bar's button, under the
              thumb — is toggled every sitting. */}
          {/* The reading lock (#75), on the spread reader only: an iPad
              held upright has no page bar to carry it, and the Mac's
              sidebar comes and goes with the window. The phone's lock
              sits in its bar, under the thumb. */}
          {deviceClass !== 'phone' && !tight ? (
            <MushafLockHeaderButton color={ink} size={desktopSize(18)} />
          ) : null}
          {/* The page's colour: here on the spread reader, which has the
              room. On a phone it is in the muṣḥaf picker (RiwayahPicker),
              one tap behind the riwayah's button — it is changed a few
              times a year, and the phone's bar is for what is used every
              sitting. */}
          {deviceClass !== 'phone' && !tight ? <MushafToneHeaderButton color={ink} size={desktopSize(18)} /> : null}
          {/* Fullscreen, on the spread reader: the phone's sits in its
              page bar, and the iPad and the Mac had no button for it at
              all — only the page's margins and header strip. */}
          {deviceClass !== 'phone' ? (
            <MushafFullscreenHeaderButton color={ink} size={desktopSize(18)} onPress={toggleFullscreen} />
          ) : null}
        </View>
      ),
    });
  }, [
    navigation,
    requestFullscreen,
    surah,
    isArabic,
    // Not `isArabic`: the title shift asks which way the LAYOUT runs, and
    // Urdu is an RTL language this app ships in.
    i18n.language,
    isFullscreen,
    navButtons,
    readerTitle,
    pageProgress,
    markPage,
    // The dot appears and goes with the session, so the header has to be
    // re-issued when it changes — otherwise a bookmark switched to
    // following mid-reading would not show until the next resize.
    sessionColor,
    palette.bg,
    palette.textSolid,
    tone,
    ground,
    quranHydrated,
    riwayah,
    switchRiwayah,
    t,
    onToggleMode,
    quranPrefs.touchLock,
    toggleFullscreen,
    // The window's size, so a resize re-issues the header rather than
    // leaving UIKit holding a subview RN laid out for a different width.
    columnChrome,
    deviceClass,
    reciteOn,
    reciteActive,
    reciteStart,
    reciteStop,
    headerW,
    headerH,
  ]);

  useEffect(() => {
    return () => {
      navigation.setOptions({ headerShown: true, orientation: 'portrait', navigationBarHidden: false });
    };
  }, [navigation]);

  /** One picker, mounted by whichever branch is on screen. */
  const riwayahSheet = (
    <RiwayahPicker
      visible={riwayahPickerVisible}
      current={riwayah}
      onClose={() => setRiwayahPickerVisible(false)}
      onPick={id => {
        setRiwayahPickerVisible(false);
        if (id !== riwayah) switchRiwayah(id);
      }}
      onManage={() => {
        setRiwayahPickerVisible(false);
        navigation.navigate('SettingsDownloads');
      }}
    />
  );

  return (
    // A fragment, not the reader alone: the picker is opened from the
    // header, so it has to be mounted beside the reader that header
    // belongs to. Returning the reader by itself once left the control
    // live and the sheet unmounted — the tap set the flag, nothing
    // appeared, and the picker turned up later when a switch to
    // translation view mounted it with the flag already true.
    <>
      <MushafReader
        surahNumber={surahNumber}
        initialPage={initialPage}
        tafsirAyah={tafsirAyah}
        pointedAyah={pointedAyah}
        onTafsirShown={onTafsirShown}
        isFullscreen={isFullscreen}
        onToggleFullscreen={toggleFullscreen}
        veil={veil}
        onTitleChange={handleReaderTitleChange}
        onPageChange={handleReaderPageChange}
        indexOpen={indexOpen}
        onIndexClose={closeIndex}
      />
      {reciteOn ? (
        <MushafReciteBar
          recite={recite}
          // Offered on the page the voice was last on, or the one before it.
          resume={
            resumePage != null && (resumePage === markPage || resumePage === markPage + 1)
              ? t('recite.continueOnPage', { defaultValue: 'Continue on page {{page}}', page: resumePage })
              : null
          }
        />
      ) : null}
      {hifzReview ? <MushafReviewBar sitting={pageSitting} surah={surahNumber} /> : null}
      {reciteOn ? <ReciteFirstSheet visible={recite.firstSheet} onClose={() => recite.setFirstSheet(false)} /> : null}
      {columnChrome && vbar && quranHydrated ? (
        <>
          <View
            pointerEvents="none"
            style={[
              columnStyles.title,
              {
                top: insets.top,
                left: vbar.side === 'left' ? vbar.width : 0,
                right: vbar.side === 'right' ? vbar.width : 0,
              },
            ]}>
            {sessionColor ? <SessionDot color={sessionColor} size={8} /> : null}
            {pageProgress ? (
              <PageProgressMark
                state={pageProgress}
                page={markPage}
                riwayah={riwayah}
                size={9}
              />
            ) : null}
            <Text
              numberOfLines={1}
                  maxFontSizeMultiplier={TABULAR_MAX_FONT_SCALE}
              style={{
                color: columnInk,
                fontSize: TYPE.headline.fontSize,
                fontWeight: '400',
                writingDirection: isArabic ? 'rtl' : 'ltr',
              }}>
              {readerTitle || surahName(surah, i18n.language)}
            </Text>
          </View>
          <View
            style={[
              columnStyles.column,
              {
                width: vbar.width,
                top: vbar.occludedTo + SPACING.md,
              },
              vbar.side === 'right' ? { right: 0 } : { left: 0 },
            ]}>
            {navigation.canGoBack() ? (
              <TabBackButton
                onPress={() => navigation.goBack()}
                inNativeHeader
                color={columnInk}
              />
            ) : null}
            <View style={columnStyles.group}>
              {/* The reading tradition, as the header carries it beside the
                  back arrow — without it a reader beside the bar had no way
                  to the other muṣḥafs from the page. */}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('quran.riwayahPickerOpen', {
                  defaultValue: 'Reading tradition: {{name}}. Tap to change.',
                  name: t(riwayahById(riwayah).nameKey, riwayahById(riwayah).arabic),
                })}
                onPress={() => setRiwayahPickerVisible(true)}
                hitSlop={10}>
                <RiwayahIcon color={columnInk} size={22} />
              </Pressable>
              {onToggleMode ? (
                <Pressable
                  testID="reader-to-verses"
                  accessibilityRole="button"
                  accessibilityLabel={t(
                    'quran.switchToTranslation',
                    'Switch to translation view',
                  )}
                  onPress={onToggleMode}
                  hitSlop={10}>
                  <TranslationIcon color={columnInk} size={22} />
                </Pressable>
              ) : (
                <Pressable
                  testID="reader-listen"
                  accessibilityRole="button"
                  accessibilityLabel={t('quran.listenToPage', 'Listen to this page')}
                  onPress={() => setListenOpen(true)}
                  hitSlop={10}>
                  <TilawahIcon color={columnInk} size={22} />
                </Pressable>
              )}
              <MushafToneHeaderButton color={columnInk} size={18} />
            </View>
          </View>
        </>
      ) : null}
      {onToggleMode ? null : (
        <PageListenSheet visible={listenOpen} page={markPage} opened={surahNumber} riwayah={riwayah} onClose={() => setListenOpen(false)} />
      )}
      {riwayahSheet}
      {riwayahNotice}
    </>
  );
}

/**
 * What of the index's width the bar has already spent before the riwayah's
 * space: its leading inset, the back arrow's capsule and the gaps between
 * items — so the pill lands at the page's leading edge (measured on the Mac).
 */
const RIWAYAH_PAST_INDEX = desktopSize(50);

/** Under this a browser's or Electron's header leaves out what a phone's does. */
const TIGHT_HEADER = 560;

const columnStyles = StyleSheet.create({
  title: {
    position: 'absolute',
    height: VERTICAL_BAR_TITLE_H,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: SPACING.md,
  },
  column: {
    position: 'absolute',
    alignItems: 'center',
    gap: SPACING.xl,
  },
  group: { alignItems: 'center', gap: SPACING.xl },
});

/**
 * How far the back capsule and its gaps reach into the index in a browser,
 * so the riwayah lands just past it, over the page.
 */
const WEB_RIWAYAH_PAST_INDEX = 64;

/**
 * The iPad's glass, as near as a browser draws it: a neutral tint that
 * reads on the dark index and on any page tone alike, and a hairline.
 */
const webGlass = StyleSheet.create({
  capsule: {
    backgroundColor: 'rgba(128,128,128,0.16)',
    borderColor: 'rgba(128,128,128,0.24)',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  round: { width: 44, height: 44, paddingStart: 4 },
  group: { height: 44, paddingHorizontal: 14, marginEnd: 4 },
});

const headerSide = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: desktopSize(10) },
  padStart: { paddingStart: SPACING.sm },
});

const riwayahPill = StyleSheet.create({
  pressed: { opacity: 0.6 },
});
