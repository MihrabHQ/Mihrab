/**
 * What stands round a muṣḥaf page: its header and footer, their buttons, and the box to jump to a page.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type ColorValue } from 'react-native';
import { useTranslation } from 'react-i18next';
import Svg, { Path, Rect } from 'react-native-svg';
import { ToneIcon } from './ToneIcons';
import { ReadingLockBadge, useHoldToUnlock } from './ReadingLockBadge';
import { SessionDot, useSessionColor } from './SessionDot';
import { PageProgressMark, usePageProgress } from './PageProgressMark';
import { useKeyboardInset } from '../hooks/useKeyboardInset';
import { useAppPalette } from '../hooks/useAppPalette';
import { easternNumerals, pageMetaIn, pagesForRiwayah, surahsForRiwayah, totalPagesForRiwayah } from './pages';
import { DEFAULT_RIWAYAH, type RiwayahId } from './riwayat';
import { KHATMAH_COLOR, setQuranPrefs, useQuranPrefs } from './quranState';
import { mushafToneChoice, nextMushafTone, prefsForTone, type MushafTone, type MushafToneChoice } from './mushafTone';
import { mushafSurahName } from './surahName';
import { formatDayWhen, type DayWhen } from './khatmahDayWhen';
import { RADIUS, SPACING } from '../theme/tokens';
import { TYPE } from '../theme/typography';
import { useVerticalBarInsets } from '../native/VerticalBar';
import { sure } from '../utils/sure';
import { CloseIcon } from '../theme/icons';

// ── Chrome ────────────────────────────────────────────────────────────

/**
 * The page header row: juz label (surah name in fullscreen, where the nav
 * header is hidden) and the night-mode pill. A spread splits the pair
 * across its outer corners: the odd/right page carries the label, the
 * even/left page the pill — pass `show` accordingly.
 */
export function MushafPageHeader({
  page,
  isFullscreen,
  // Kept on the API: the callers know the drawn tone, and the pill used to
  // cycle from it. It cycles the stored CHOICE now (auto included).
  tone: _tone,
  ornament,
  riwayah = DEFAULT_RIWAYAH,
  show = 'both',
  labelSide,
  labelMaxWidth,
  island = false,
  onExitFullscreen,
  exitInset = 0,
  onPageNumberPress,
  lock,
}: {
  page: number;
  isFullscreen: boolean;
  /**
   * The reading lock (#75), while it is on: the badge that unlocks on a
   * hold, in the band beside the page number — the one strip in
   * fullscreen that carries no text. `ground` is the page's colour.
   */
  lock?: { onUnlock: () => void; onHint: () => void; ground: string } | null;
  /** The page's tone; the pill offers the next one. */
  tone: MushafTone;
  ornament: string;
  /** Which muṣḥaf's page this is — the juz label is a fact about ITS print. */
  riwayah?: RiwayahId;
  /**
   * 'none': the row keeps its height and draws neither — the spread's
   * pill page, now that the tone is the header's (`MushafToneHeaderButton`)
   * and a second copy on the page was one control in two places.
   */
  show?: 'both' | 'label' | 'pill' | 'none';
  /**
   * Which PHYSICAL side the label sits on when it is alone in the row —
   * the fullscreen phone puts it on the side away from the camera (see
   * `useCutoutSide` in the phone reader). Defaults to the end, which is
   * where the spread's odd page wants it.
   */
  labelSide?: 'start' | 'end';
  /** A cap in dp so the label stops short of the camera, if one is near. */
  labelMaxWidth?: number;
  /**
   * Is there a CENTRED cutout to keep the name out of — a Dynamic Island.
   *
   * Only the phone has one, and only it asks. The cap used to be applied
   * wherever `labelMaxWidth` was absent, which meant the spread reader got
   * it: an iPad and a Mac have no island, and on the Mac in fullscreen the
   * surah name — the one thing left that says where you are once the
   * header is hidden — was squeezed down to a letter and an ellipsis.
   */
  island?: boolean;
  /**
   * Fullscreen, label only: draw the way out at the other end of the row
   * from the name. Only the phone asks — a spread has the whole strip to
   * tap and no camera to keep out of.
   */
  onExitFullscreen?: () => void;
  /** How far the exit button keeps in from its edge, past a corner camera. */
  exitInset?: number;
  /**
   * With the exit button: the page number sits on its inner side, and a
   * tap on it opens the jump sheet — the rail that used to name the page
   * and take you to another is hidden in fullscreen on the phone.
   */
  onPageNumberPress?: () => void;
}) {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — pageMetaIn() (pageCache); pagesForRiwayah() (pageCache); surahsForRiwayah() (pageCache); mushafSurahName() (i18n.language  [src/i18n/index.ts)
  // (tools/compiler-impure.ts; babel.reactCompiler.js has why that matters).
  'use no memo';
  const { t, i18n } = useTranslation();
  const sessionColor = useSessionColor();
  const exitBtn =
    isFullscreen && show === 'label' && onExitFullscreen ? (
      <View
        style={[
          styles.exitCluster,
          // The number goes on the INNER side of the ✕ — towards the
          // middle of the window, away from the edge and the camera. The
          // ✕ is at the right edge when the name is at the start, so the
          // number comes first; at the left edge the order flips.
          labelSide === 'start' ? null : styles.exitClusterFlip,
          // Physical sides — the pager is pinned LTR (see the phone
          // reader's `listWrap`): the cluster is on the left when the
          // name is at the end, and steps in from whichever edge it hugs.
          // rtl-safe: physical by design, like `labelSide`.
          labelSide === 'start' ? { marginRight: exitInset } : { marginLeft: exitInset },
        ]}>
        {lock ? (
          <View style={styles.exitLock}>
            <ReadingLockBadge
              testID="mushaf-lock-badge"
              ink={ornament}
              ground={lock.ground}
              onUnlock={lock.onUnlock}
              onHint={lock.onHint}
            />
          </View>
        ) : null}
        {onPageNumberPress ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('quran.jumpToPage', 'Go to page')}
            hitSlop={8}
            onPress={onPageNumberPress}
            style={styles.exitPageBtn}>
            <Text style={[styles.exitPage, { color: ornament }]}>{page}</Text>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('quran.exitFullscreen', 'Exit fullscreen')}
          hitSlop={12}
          onPress={onExitFullscreen}
          style={styles.exitBtn}>
          <CloseIcon size={15} color={ornament} />
        </Pressable>
      </View>
    ) : null;
  const pageProgress = usePageProgress(page, riwayah);
  const meta = sure(pageMetaIn(page, riwayah) ?? pagesForRiwayah(riwayah)[0], 'a page of this muṣḥaf');
  // What the label's row says, or would: the facing page of a spread holds the
  // same words unseen, for their height.
  const label = isFullscreen
    ? (() => {
        const surah = surahsForRiwayah(riwayah).find(
          s => s.number === meta.start.surah,
        );
        return surah ? mushafSurahName(surah, i18n.language) : '';
      })()
    : t('quran.juzLabel', {
        defaultValue: 'Juz {{juz}}',
        juz: easternNumerals(meta.juz),
      });
  // The pill cycles the CHOICE (auto included), whatever `tone` is drawn.
  const nextChoice = nextMushafTone(mushafToneChoice(useQuranPrefs()));
  return (
    <View
      style={[
        styles.pageHeader,
        show === 'label' && labelSide !== 'start' && styles.pageHeaderLabelEnd,
        // With the exit button in the row the pair spread to the two
        // ends, and a name at the end means the button comes first.
        exitBtn && labelSide !== 'start' && styles.pageHeaderReversed,
      ]}>
      {show === 'both' || show === 'label' ? (
        <View
          style={[
            styles.pageHeaderLabelRow,
            // ── THE CAP GOES ON THE ROW, NOT ON THE TEXT ──────────────
            //
            // `38%` has to resolve against something definite, and the row
            // is the flex child of a header that is exactly one column
            // wide. The Text is inside a row that shrinks to its content,
            // so a percentage there was a fraction of whatever the text
            // itself came out as — circular, and once the session dot and
            // the page mark joined the row (v2.24.0) it collapsed.
            island && labelMaxWidth == null && styles.pageHeaderTextIsland,
            // The marks go on the INNER side of the name — the side facing
            // the middle of the window. The row hugs whichever edge the
            // camera left free, and a rounded corner eats the last few dp
            // of that edge: a 7dp dot out there is half a dot. Reversing
            // the row when the name hugs the start puts the marks between
            // the name and the screen's middle in both arrangements.
            labelSide === 'start' && styles.pageHeaderLabelRowFlip,
          ]}>
          {/* Fullscreen hides the nav bar, so this is the only surah name
              on screen — the session's dot belongs beside it here for the
              same reason it sits beside the one up there. */}
          {isFullscreen && sessionColor ? (
            <SessionDot color={sessionColor} size={7} />
          ) : null}
          {isFullscreen && pageProgress ? (
            <PageProgressMark state={pageProgress} page={page} riwayah={riwayah} size={8} />
          ) : null}
        <Text
          numberOfLines={1}
          style={[
            styles.pageHeaderText,
            // Shrinks inside the row rather than carrying its own cap: the
            // row holds the island's share (above) or the cutout's exact
            // one (below), and both belong to the whole label — the marks
            // beside the name are as much in the camera's way as the name.
            styles.pageHeaderTextFlex,
            labelMaxWidth != null && { maxWidth: labelMaxWidth },
            { color: ornament },
          ]}>
          {label}
        </Text>
        </View>
      ) : null}
      {/* ── 'none' KEEPS THE ROW'S HEIGHT, NOT JUST ITS PADDING ──────
          An empty row is its padding alone, and the label's line is what
          made the other one taller: in a spread the page under the label
          sat a line lower than its facing page, the frames visibly out of
          step across the gutter. The same line, unseen, makes the two
          rows one height at any text size. The same WORDS, not a space: the
          juz is in Eastern figures, whose face stands taller than a space
          of the label's, and the frames of an opening spread showed the 2dp. */}
      {show === 'none' ? (
        <Text
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          numberOfLines={1}
          style={[styles.pageHeaderText, styles.pageHeaderGhost]}>
          {label}
        </Text>
      ) : null}
      {exitBtn}
      {/* No exit cluster to ride in (the spread's band has no ✕): the
          badge stands on its own at the row's other end. On the page that
          draws nothing it is there unseen, for its height — see above. */}
      {lock && !exitBtn ? (
        <View
          style={[styles.exitLock, show === 'none' && styles.pageHeaderGhost]}
          pointerEvents={show === 'none' ? 'none' : 'auto'}
          accessibilityElementsHidden={show === 'none'}
          importantForAccessibility={show === 'none' ? 'no-hide-descendants' : 'auto'}>
          <ReadingLockBadge
            testID={show === 'none' ? undefined : 'mushaf-lock-badge'}
            ink={ornament}
            ground={lock.ground}
            onUnlock={lock.onUnlock}
            onHint={lock.onHint}
          />
        </View>
      ) : null}
      {show === 'both' || show === 'pill' ? (
        // The pill names the tone a tap goes TO — paper → sepia → night →
        // auto → paper — the way it always named "Night" on the light
        // page. It cycles the CHOICE, not the drawn tone: on auto the
        // page may be drawn night, and the next stop is still paper.
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={toneSwitchLabel(t, nextChoice)}
          hitSlop={8}
          onPress={() => setQuranPrefs(prefsForTone(nextChoice))}
          style={[styles.nightPill, { borderColor: ornament }]}>
          <ToneIcon tone={nextChoice} color={String(ornament)} size={14} />
          <Text style={[styles.nightPillText, { color: ornament }]}>
            {toneShortName(t, nextChoice)}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

type Translate = (key: string, fallback: string) => string;

/** The pill's word for the tone a tap goes to. */
export function toneShortName(t: Translate, next: MushafToneChoice): string {
  return next === 'sepia'
    ? t('quran.sepiaShort', 'Sepia')
    : next === 'night'
      ? t('quran.nightShort', 'Night')
      : next === 'auto'
        ? t('quran.autoShort', 'Auto')
        : t('quran.lightShort', 'Light');
}

/** The control's accessibility label, for the tone a tap goes to. */
export function toneSwitchLabel(t: Translate, next: MushafToneChoice): string {
  return next === 'sepia'
    ? t('quran.switchToSepia', 'Switch to sepia page')
    : next === 'night'
      ? t('quran.switchToNight', 'Switch to night page')
      : next === 'auto'
        ? t('quran.switchToAuto', 'Follow the app theme')
        : t('quran.switchToLight', 'Switch to light page');
}

/**
 * Fullscreen as a bar button: in the page bar beside the rail, under the
 * thumb, where the tone control used to be. Fullscreen is the thing a
 * reader toggles every sitting — the page tone a few times a year — so
 * the daily one takes the reachable seat and the tone goes up to the
 * header (`MushafToneHeaderButton`), beside the other once-in-a-while
 * controls. The same box the tone button had, so the bar's end is
 * unchanged.
 */
export function MushafFullscreenButton({
  color,
  backgroundColor,
  onPress,
}: {
  color: ColorValue;
  backgroundColor: ColorValue;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('quran.enterFullscreen', 'Enter fullscreen')}
      hitSlop={8}
      onPress={onPress}
      style={[styles.toneBtn, { backgroundColor }]}>
      <Text style={[styles.fullscreenGlyph, { color }]}>⛶</Text>
    </Pressable>
  );
}

/**
 * Fullscreen as a header mark, for the spread reader — the iPad and the
 * Mac, which have no page bar to carry `MushafFullscreenButton`: there the
 * only ways in were a tap on the page's margins or its header strip, which
 * nobody guesses. A bare glyph in the page's ink, like the header's other
 * marks; out again by the same strip, the margins, or Esc.
 */
export function MushafFullscreenHeaderButton({
  color,
  size,
  onPress,
}: {
  color: ColorValue;
  /** The header's glyph size — the screen scales it for the desktop. */
  size: number;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('quran.enterFullscreen', 'Enter fullscreen')}
      hitSlop={10}
      onPress={onPress}
      style={styles.toneHeaderBtn}>
      {/* Drawn, not typed: as a character the frame sat on its font's
          baseline, off the line the lock and the tone are centred on. */}
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Path
          d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15"
          stroke={String(color)}
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </Pressable>
  );
}

/**
 * The reading lock as a bar button (#75), beside fullscreen: the two
 * things a reader does on sitting down — fill the screen, and make sure a
 * hand holding it cannot turn the page. Shut, the glyph is the padlock the
 * badge in fullscreen carries; open, its shackle is lifted. Locking is a
 * tap; unlocking is a HOLD, here as on the badge — the bar sits under the
 * thumb that holds the phone, and a lock a brush of that thumb could undo
 * is no lock. A tap on it while locked asks for the hint.
 */
export function MushafLockButton({
  color,
  backgroundColor,
  locked,
  onLock,
  onUnlock,
  onHint,
  bare = false,
  size,
}: {
  color: ColorValue;
  backgroundColor: ColorValue;
  locked: boolean;
  onLock: () => void;
  onUnlock: () => void;
  onHint: () => void;
  /** In a header: no box, the glyph at the header's size. */
  bare?: boolean;
  size?: number;
}) {
  const { t } = useTranslation();
  const ink = String(color);
  const glyph = size ?? 18;
  // The same clock as the badge's. Unlike the badge, this button stays
  // mounted after it unlocks — re-rendered as the unlocked one while the
  // finger is still down — and the lift that ends the hold would then be
  // the tap that locks it again. So the touch that unlocked is remembered
  // until it lifts, and its lift locks nothing.
  const unlockedByThisTouch = useRef(false);
  const unlock = useCallback(() => {
    unlockedByThisTouch.current = true;
    onUnlock();
  }, [onUnlock]);
  const hold = useHoldToUnlock(unlock, onHint);
  return (
    <Pressable
      testID="mushaf-lock-button"
      accessibilityRole="button"
      accessibilityState={{ selected: locked }}
      accessibilityLabel={
        locked
          ? t('quran.touchLockBadge', 'Page locked. Hold to unlock.')
          : t('quran.touchLockOn', 'Lock the page')
      }
      hitSlop={8}
      onPress={() => {
        if (locked || unlockedByThisTouch.current) return;
        onLock();
      }}
      // Reset on the NEXT touch, not on the lift: Pressable's press-out
      // comes before its press, and a flag cleared there is gone by the
      // time the press asks for it.
      onPressIn={() => {
        unlockedByThisTouch.current = false;
        if (locked) hold.begin();
      }}
      onPressOut={() => {
        if (locked) hold.end();
      }}
      style={bare ? styles.toneHeaderBtn : [styles.toneBtn, { backgroundColor }]}>
      <Svg width={glyph} height={glyph} viewBox="0 0 24 24" fill="none">
        <Path
          d={locked ? 'M7 11V8a5 5 0 0 1 10 0v3' : 'M7 11V8a5 5 0 0 1 9.6-2'}
          stroke={ink}
          strokeWidth={2}
          strokeLinecap="round"
        />
        <Rect x="5" y="11" width="14" height="10" rx="2.5" fill={ink} />
        {/* The keyhole: the box's colour in the bar; in a header, the
            page's — which is what `backgroundColor` carries there. */}
        <Rect x="11" y="14" width="2" height="4" rx="1" fill={String(backgroundColor)} />
      </Svg>
    </Pressable>
  );
}

/**
 * The reading lock as a header mark, for the spread reader (#75): an iPad
 * held upright and a Mac window too narrow for the sidebar have no page
 * bar, so the lock lives beside the tone button, a bare mark in the
 * page's ink like the header's other icons. The same rule as the bar
 * button — a tap locks, a hold unlocks — and the badge in the fullscreen
 * band is the way out once the header is hidden.
 */
export function MushafLockHeaderButton({ color, size }: { color: ColorValue; size: number }) {
  const { touchLock: locked, lockButton } = useQuranPrefs();
  const onLock = useCallback(() => setQuranPrefs({ touchLock: true }), []);
  const onUnlock = useCallback(() => setQuranPrefs({ touchLock: false }), []);
  const noop = useCallback(() => undefined, []);
  // Only when asked for (`lockButton`), and always on a locked page.
  if (!lockButton && !locked) return null;
  return (
    <MushafLockButton
      color={color}
      backgroundColor="transparent"
      locked={locked}
      onLock={onLock}
      onUnlock={onUnlock}
      onHint={noop}
      bare
      size={size}
    />
  );
}

/**
 * The tone control as a header button: the same cycle as the page-header
 * pill — paper → sepia → night → auto → paper — as one glyph among the
 * header's icons, painted in the page's ink like them, with no box of its
 * own (the header's buttons are bare marks). It shows the tone a tap goes
 * TO, as the pill always has; the word lives in the accessibility label.
 */
export function MushafToneHeaderButton({
  color,
  size,
}: {
  color: ColorValue;
  /** The header's glyph size — the screen scales it for the desktop. */
  size: number;
}) {
  const { t } = useTranslation();
  // The choice, not the drawn tone: the cycle runs over what the reader
  // chose, auto included.
  const choice = mushafToneChoice(useQuranPrefs());
  const next = nextMushafTone(choice);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={toneSwitchLabel(t, next)}
      hitSlop={10}
      onPress={() => setQuranPrefs(prefsForTone(next))}
      style={styles.toneHeaderBtn}>
      {/* One drawing per stop of the cycle — `ToneIcons`. A hair larger
          than the glyph size it replaces, so a stroke icon sits level
          with the icons beside it. */}
      <ToneIcon tone={next} color={String(color)} size={Math.round(size * 1.2)} />
    </Pressable>
  );
}

/**
 * The foot of a page: the number medallion, the khatmah pill, or both.
 *
 * `showPageNumber` is false on the phone, where the medallion is gone
 * entirely — the scrubber's readout and the player both name the page,
 * and a third copy in a frame at the bottom of every page was costing the
 * text 42dp to repeat what was already on screen twice. The spread reader
 * keeps it: that layout is the Mac and the iPad, the page has the room,
 * and there is no player pinned over the spot.
 */
export function MushafPageFooter({
  page,
  ornament,
  onPress,
  finish,
  showPageNumber = true,
}: {
  page: number;
  ornament: string;
  onPress: () => void;
  showPageNumber?: boolean;
  /**
   * Shown only on the page the khatmah portion ends on.
   *
   * ── WHY IT IS HERE AND NOT BESIDE THE AYAH ────────────────────────
   *
   * The ayah itself is marked, in the khatmah's own colour, by
   * `ayahMarks` — that is what the reader looks for. The BUTTON cannot
   * sit next to it: a text page is one shaped paragraph per line, so
   * anything inline breaks the run the font was drawn to interlock, and
   * anything floated over the line covers the words it is pointing at.
   *
   * The footer is the one place on the page that is already chrome. It
   * is on the same page as the marked ayah, it is where the eye lands
   * at the end of a page anyway, and it costs the text nothing.
   */
  finish?: { day: number; when: DayWhen; onPress: () => void } | null;
}) {
  const { t, i18n } = useTranslation();
  const tr = (key: string, opts: { defaultValue: string }) =>
    t(key, opts) as string;
  return (
    <View style={styles.pageFooter}>
      {showPageNumber ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('quran.jumpToPage', 'Go to page')}
          onPress={onPress}
          style={[styles.pageNumberFrame, { borderColor: ornament }]}>
          <Text style={[styles.pageNumber, { color: ornament }]}>
            {easternNumerals(page)}
          </Text>
        </Pressable>
      ) : null}
      {finish ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('quran.finishDay', {
            day: finish.day,
            when: formatDayWhen(finish.when, tr, i18n.language),
            defaultValue: "Finish day {{day}}'s reading ({{when}})",
          })}
          onPress={finish.onPress}
          // It answers on a locked page too (#113), so a touch on it is
          // not a touch the lock refused: kept from the page's own
          // handler, which would say "the page is locked" as it worked.
          onTouchStart={e => e.stopPropagation()}
          style={[styles.finishPill, { borderColor: KHATMAH_COLOR }]}>
          <Text style={[styles.finishPillLabel, { color: KHATMAH_COLOR }]}>
            {t('quran.finishDayShort', {
              day: finish.day,
              when: formatDayWhen(finish.when, tr, i18n.language),
              defaultValue: 'Finish day {{day}} ({{when}})',
            })}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Jump-to-page modal (QR-11) — same card as the legacy reader's. */
export function MushafJumpModal({
  visible,
  onClose,
  onJump,
  totalPages = totalPagesForRiwayah(DEFAULT_RIWAYAH),
}: {
  visible: boolean;
  onClose: () => void;
  onJump: (page: number) => void;
  /** The muṣḥaf's own page count — the placeholder is a promise. */
  totalPages?: number;
}) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const keyboardInset = useKeyboardInset();
  // Beside an iPhone's vertical bar the card centres in the app's screen,
  // not under the system's column (iPhone Duo).
  const barPad = useVerticalBarInsets();
  const [text, setText] = useState('');
  useEffect(() => {
    if (!visible) setText('');
  }, [visible]);
  if (!visible) return null;
  const submit = () => {
    const n = Number(text);
    if (Number.isFinite(n) && n >= 1) onJump(n);
  };
  return (
    <View
      style={[
        styles.jumpBackdrop,
        { backgroundColor: palette.overlay },
        // The field in this card is the whole point of it, and a Modal on
        // Android does not resize for the keyboard. See useKeyboardInset.
        keyboardInset > 0 ? { paddingBottom: keyboardInset } : null,
        barPad,
      ]}>
      <View style={[styles.jumpCard, { backgroundColor: palette.card }]}>
        <Text style={[styles.jumpTitle, { color: palette.text }]}>
          {t('quran.jumpToPage', 'Go to page')}
        </Text>
        <TextInput
          value={text}
          onChangeText={setText}
          keyboardType="number-pad"
          autoFocus
          maxLength={3}
          accessibilityLabel={t('quran.jumpToPage', 'Go to page')}
          placeholder={`1–${totalPages}`}
          placeholderTextColor={palette.mutedSolid}
          style={[
            styles.jumpInput,
            { color: palette.text, borderColor: palette.border },
          ]}
          onSubmitEditing={submit}
        />
        <View style={styles.jumpRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.cancel', 'Cancel')}
            onPress={onClose}
            style={styles.jumpBtn}>
            <Text style={{ color: palette.muted, fontWeight: '400' }}>
              {t('common.cancel', 'Cancel')}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('quran.go', 'Go')}
            onPress={submit}
            style={styles.jumpBtn}>
            <Text style={{ color: palette.accentSolid, fontWeight: '500' }}>
              {t('quran.go', 'Go')}
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pageHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
  },
  // Spread: the odd (right) page shows only the label — push it to the
  // spread's outer right corner.
  pageHeaderLabelEnd: { justifyContent: 'flex-end' },
  // Name at the end AND an exit button: back to the two ends, button first.
  pageHeaderReversed: { flexDirection: 'row-reverse', justifyContent: 'space-between' },
  // The exit button: the same box as the bar's buttons, so the ✕ reads as
  // a control and not a stray mark in the page's margin.
  exitBtn: {
    width: 34,
    height: 30,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  // Both texts share one line box (and no Android font padding), so the
  // figures and the ✕ sit on the same line rather than the number riding
  // a few dp high on its own metrics.
  exitGlyph: {
    fontSize: TYPE.body.fontSize,
    lineHeight: 20,
    fontWeight: '500',
    includeFontPadding: false,
  },
  exitCluster: { flexDirection: 'row', alignItems: 'center', flexShrink: 0 },
  exitClusterFlip: { flexDirection: 'row-reverse' },
  exitLock: { paddingHorizontal: SPACING.xs },
  // The page number beside the ✕: the same figures the rail's readout
  // used, in the page's ink, a tap away from the jump sheet.
  // A digit sits on its baseline and the ✕ is centred on the x-height,
  // so at the same line height the figures read a hair high beside it —
  // measured 1.5dp on a Pixel. Down by that much, and they are level.
  exitPageBtn: {
    height: 30,
    justifyContent: 'center',
    paddingHorizontal: SPACING.xs,
    paddingTop: 3,
  },
  exitPage: {
    fontSize: TYPE.footnote.fontSize,
    lineHeight: 20,
    fontWeight: '500',
    letterSpacing: 0.4,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  // In fullscreen the header row is drawn ACROSS the status-bar band, so
  // the surah name and the tone pill sit either side of the cutout rather
  // than below it (see the phone reader). The middle belongs to the
  // island: the label gets the near share of the window and no more,
  // however long the surah's name. A PHONE rule — `island` says so.
  pageHeaderTextIsland: { maxWidth: '38%' },
  pageHeaderTextFlex: { flexShrink: 1 },
  pageHeaderLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    flexShrink: 1,
  },
  // Physical, not logical: the reader's pager is pinned `direction: 'ltr'`
  // (see `listWrap`), which is what lets `labelSide` mean left and right.
  pageHeaderLabelRowFlip: { flexDirection: 'row-reverse' },
  pageHeaderGhost: { opacity: 0 },
  pageHeaderText: {
    fontSize: TYPE.footnote.fontSize,
    fontWeight: '400',
    letterSpacing: 0.4,
    fontVariant: ['tabular-nums'],
  },
  nightPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
  },
  nightPillText: { fontSize: TYPE.label.fontSize, fontWeight: '400', letterSpacing: 0.3 },
  // The same box as the rail's jump button, so the bar reads as one row of
  // controls rather than a rail with things stuck to it.
  toneBtn: {
    width: 34,
    height: 30,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toneHeaderBtn: { paddingHorizontal: SPACING.xs },
  // The frame glyph is drawn lighter than the sun and moon are; the bold
  // weight brings it level with them, as it had in the header.
  fullscreenGlyph: { fontSize: TYPE.body.fontSize, lineHeight: 20, fontWeight: '500' },
  pageFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.md,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.md,
  },
  finishPill: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    borderWidth: 1.5,
    borderRadius: RADIUS.xl,
  },
  finishPillLabel: { fontSize: TYPE.label.fontSize, fontWeight: '500' },
  pageNumberFrame: {
    minWidth: 38,
    paddingHorizontal: SPACING.md,
    paddingVertical: 2,
    borderWidth: 1.5,
    borderRadius: RADIUS.xl,
    alignItems: 'center',
  },
  pageNumber: {
    fontSize: TYPE.footnote.fontSize,
    // Said, not left to the face: the figures are drawn by whichever Arabic
    // face the system falls back to, whose own line is deeper below them
    // than above and set them high in the frame.
    lineHeight: 17,
    includeFontPadding: false,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  jumpBackdrop: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  jumpCard: {
    width: 260,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  jumpTitle: { fontSize: TYPE.body.fontSize, fontWeight: '500' },
  jumpInput: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    fontSize: TYPE.title3.fontSize,
    fontVariant: ['tabular-nums'],
  },
  jumpRow: { flexDirection: 'row', justifyContent: 'flex-end', gap: SPACING.sm },
  jumpBtn: { paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm },
});
