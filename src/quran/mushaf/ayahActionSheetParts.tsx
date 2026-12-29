/**
 * The ayah sheet's styles and its small drawings.
 */
import { NO_TEXT_SELECTION } from '../noTextSelection';
import { StyleSheet, Text, View, type ColorValue } from 'react-native';
import { TYPE, arabicTextStyle } from '../../theme/typography';
import Svg, { Path } from 'react-native-svg';
import { HifzIcon, QuranBookIcon } from '../../theme/icons';
import { RADIUS, SPACING } from '../../theme/tokens';

/** The page font's size for the āyah at the top of the sheet, dp — the
 *  same as the Tajweed section's, so the two read as one face. */
export const AYAH_GLYPH_SIZE = 30;

/** The sheet's own padding, before the safe-area insets are added to it. */
export const SHEET_H_PADDING = 18;

export const SHEET_BOTTOM_PADDING = 26;

/**
 * The inside of a pin button: the trail's icon in its colour, what the
 * pin is, and the action a tap takes — a filled pill to set it, a quiet
 * one (✓, or Remove) once it is here.
 */
export function PinFace({
  color,
  textColor,
  active,
  label,
  action,
  icon = 'book',
  ink,
}: {
  color: string;
  textColor: ColorValue;
  active: boolean;
  label: string;
  action: string;
  /** The trail's mark: the book for the reading and khatmah pins, the heart-over-book for hifz. */
  icon?: 'book' | 'hifz';
  /** The colour for the outlined action once set, where `color` is too dark to read on the page. */
  ink?: string;
}) {
  const Icon = icon === 'hifz' ? HifzIcon : QuranBookIcon;
  return (
    <>
      <View
        style={[
          styles.pinIcon,
          { backgroundColor: active ? color : `${color}33` },
        ]}
      >
        <Icon color={active ? '#fff' : color} size={15} />
      </View>
      <Text style={[styles.pinLabel, { color: textColor }]}>{label}</Text>
      <View
        style={[
          styles.pinAction,
          active
            ? { borderWidth: 1, borderColor: ink ?? color }
            : { backgroundColor: color },
        ]}
      >
        <Text
          style={[styles.pinActionText, { color: active ? (ink ?? color) : '#fff' }]}
        >
          {action}
        </Text>
      </View>
    </>
  );
}

/**
 * ‹ or › for stepping between ayahs: a drawn path, so the layout's
 * mirroring does not turn it — the caller picks the direction.
 */
export function StepChevron({ color, back }: { color: ColorValue; back: boolean }) {
  return (
    <Svg
      width={20}
      height={20}
      viewBox="0 0 20 20"
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      <Path
        d={back ? 'M12.5 4 6.5 10l6 6' : 'M7.5 4l6 6-6 6'}
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}

export const HEADER_ICON = 24;

export const styles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  sheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    borderTopStartRadius: 18,
    borderTopEndRadius: 18,
    // The horizontal and bottom padding are applied inline — they carry the
    // safe-area insets with them. See the sheet's own note.
    paddingTop: SPACING.lg,
    gap: SPACING.md,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  // Same box for all three, so the glyphs share a size and a centre line.
  headerBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // ‹ Previous ayah at the leading edge, Next ayah › at the trailing one.
  stepRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  // 44 tall with the slop: a thumb's target, though the row reads as text.
  stepBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    minHeight: 32,
    flexShrink: 1,
  },
  stepLabel: {
    fontSize: TYPE.footnote.fontSize,
    fontWeight: '500',
    flexShrink: 1,
  },
  stepOff: { opacity: 0.3 },
  stepPressed: { opacity: 0.6 },
  reference: {
    fontSize: TYPE.footnote.fontSize,
    fontWeight: '500',
    letterSpacing: 0.3,
    flexShrink: 1,
  },
  body: { flexGrow: 0 },
  arabic: {
    fontSize: TYPE.title2.fontSize,
    lineHeight: 54,
    writingDirection: 'rtl',
    ...arabicTextStyle('quran'),
    ...NO_TEXT_SELECTION,
  },
  // The page-font āyah lays itself out in lines; this is the same air the
  // text version had around it.
  arabicGlyphs: { paddingVertical: SPACING.xs, ...NO_TEXT_SELECTION },
  translation: {
    fontSize: TYPE.callout.fontSize,
    lineHeight: 22,
    marginTop: SPACING.md,
  },
  transliteration: { marginTop: SPACING.sm, ...NO_TEXT_SELECTION },
  transliterationSwitch: { marginTop: SPACING.lg, marginBottom: 0 },
  // Translation · Tafsir · Tajwīd: one row of tabs, none open to begin with.
  panelTabs: {
    flexDirection: 'row',
    marginTop: SPACING.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: RADIUS.md,
    padding: 3,
    gap: 3,
  },
  panelTab: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 3,
    alignItems: 'center',
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.md - 3,
  },
  panelTabLabel: { flexShrink: 1, fontSize: TYPE.footnote.fontSize, fontWeight: '500' },
  tafsirBlock: { marginTop: SPACING.md, gap: SPACING.sm },
  tafsirMeta: { fontSize: TYPE.footnote.fontSize, fontStyle: 'italic' },
  wordMeanings: { marginTop: SPACING.sm, gap: SPACING.xs },
  wordMeaningsHeader: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: SPACING.xs },
  wordMeaningWord: { fontWeight: '500' },
  tafsirText: { fontSize: TYPE.callout.fontSize, lineHeight: 22 },
  // The more/less link keeps the leading edge; the share control is
  // pushed to the trailing one with `marginStart: 'auto'` on the control
  // itself, so it sits correctly whether or not the toggle is drawn —
  // and on the right edge in English, the left in Arabic.
  tafsirActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  tafsirShare: {
    marginStart: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  tafsirRtl: { writingDirection: 'rtl' },
  sizeStepper: { alignSelf: 'flex-end', marginTop: SPACING.sm },
  // The open section's block: its own ground and edge inside the sheet.
  panelCard: {
    marginTop: SPACING.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.md,
    overflow: 'hidden',
  },
  // The card carries the top margin while the block is open.
  panelTabsInCard: { marginTop: 0 },
  hidePanel: {
    flexDirection: 'row',
    gap: SPACING.sm,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    marginTop: SPACING.md,
    // Out to the block's edges, past its padding.
    marginHorizontal: -SPACING.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  hidePanelLabel: { fontSize: TYPE.footnote.fontSize, fontWeight: '500' },
  moreLink: {
    fontSize: TYPE.label.fontSize,
    fontWeight: '500',
    marginTop: SPACING.xs,
  },
  bookmarkBlock: {
    marginTop: SPACING.md,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
    gap: SPACING.xs,
  },
  bookmarkHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  bookmarkTitle: { fontSize: TYPE.label.fontSize, fontWeight: '500' },
  bookmarkStatus: { fontSize: TYPE.caption.fontSize, flexShrink: 1 },
  swatchRow: { flexDirection: 'row', justifyContent: 'space-between' },
  swatchSlot: { alignItems: 'center', gap: 2, minWidth: 48 },
  swatchPressed: { opacity: 0.6 },
  swatchBox: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // The ring around a colour that is taken: a gap, then the colour's own line.
  swatchRing: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    start: 0,
    end: 0,
    borderRadius: RADIUS.full,
    borderWidth: 2, // tokens-ok-line: the ring around a taken colour
  },
  swatch: {
    width: 24,
    height: 24,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchTick: {
    color: '#fff', // tokens-ok-line: ink on the bookmark's own colour
    fontSize: TYPE.label.fontSize,
    fontWeight: '500',
    includeFontPadding: false,
  },
  swatchCaption: { fontSize: TYPE.caption.fontSize, fontWeight: '400' },
  bookmarkHint: { fontSize: TYPE.caption.fontSize },
  followLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
  followBox: {
    width: 18,
    height: 18,
    borderRadius: RADIUS.sm,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  followTick: {
    color: '#fff', // tokens-ok-line: ink on the bookmark's own colour
    fontSize: TYPE.label.fontSize,
    fontWeight: '500',
    includeFontPadding: false,
  },
  followLineLabel: { fontSize: TYPE.footnote.fontSize, flexShrink: 1 },
  // The two pins (reading marker, khatmah position) are BUTTONS: a tinted
  // face, an icon, and an action on the end that says what a tap does.
  pinButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    marginTop: SPACING.sm,
    minHeight: 44,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.xs,
    paddingStart: SPACING.xs + 2,
    paddingEnd: SPACING.xs + 2,
  },
  pinPressed: { opacity: 0.7 },
  hifzFold: { width: 32, alignItems: 'center' },
  pinIcon: {
    width: 30,
    height: 30,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinLabel: { fontSize: TYPE.footnote.fontSize, fontWeight: '400', flex: 1 },
  pinAction: {
    minWidth: 56,
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.full,
    alignItems: 'center',
  },
  pinActionText: { fontSize: TYPE.footnote.fontSize, fontWeight: '500' },
  // The emerald button takes the row's full width; repeat and share share
  // the line below it, so the ranking is visible before it is read.
});
