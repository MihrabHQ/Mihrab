/**
 * What is by heart of ONE surah, as ranges (#157).
 *
 * A surah is often memorised in pieces that do not meet — al-Baqarah 1–15,
 * then 20–30, then 100–150 — and the dialog this replaces could hold one
 * piece: marking a second took the first out. Here the surah's ranges are
 * listed (`surahRanges`), and the two fields ADD a range beside them or
 * TAKE one out of them; nothing the fields do not name is touched.
 *
 * Everything a reader can want of a surah's ranges is one of these:
 *
 *   - another range, apart from the rest          Add
 *   - a range grown at either end                 Add (what meets is joined)
 *   - a gap between two ranges filled             Add
 *   - a range shortened, or its middle forgotten  Take out
 *   - a range gone                                Remove on its row
 *   - all of it                                   Whole surah
 *
 * and a slip is one tap from undone: taking out drops weeks of schedule,
 * so the last one can be put back as it was (`restorePortions`).
 *
 * HOW WELL IT IS KNOWN is asked, because the two answers are scheduled
 * differently: a range memorised this week is recited tomorrow and often
 * after; one known for years goes into the cycle of the old stock. The
 * Hifz page opens this on "known" (it is where a stock is entered), the
 * reader on "newly memorised" (it is where a stretch is being learned).
 *
 * On the Hifz page: a surah held on the grid opens it, and the reader's
 * ayah sheet opens the page on it ("Mark part of this surah"). Rendered
 * OUTSIDE any scroll view: a ScrollView above it in the React tree is its
 * ancestor for touches even though the dialog is a window of its own, and
 * with the keyboard up a ScrollView takes a tap anywhere but a field to
 * close the keyboard (`keyboardShouldPersistTaps`, 'never' by default). On
 * the emulator that tap on "Add" closed the keyboard and added nothing.
 */
import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { MODAL_ORIENTATIONS } from '../components/modalOrientations';
import { useAppPalette } from '../hooks/useAppPalette';
import { useKeyboardInset } from '../hooks/useKeyboardInset';
import { useSheetSides } from '../responsive/sheetSides';
import { RADIUS, SPACING } from '../theme/tokens';
import { TYPE } from '../theme/typography';
import { ayahCount, ayahIndexOf } from './ayahIndex';
import {
  EMPTY_HIFZ,
  HIFZ_COLOR,
  ayahRangeOf,
  dayOf,
  hifzInk,
  markAyahs,
  markSurah,
  portionsOfSurah,
  restorePortions,
  surahMemorised,
  surahRanges,
  unmarkAyahs,
  type HifzAyahRange,
  type HifzPortion,
} from './hifz';
import { hifzSurahName } from './hifzLabels';
import { updateHifz, useQuranHifz } from './quranState';

export type HifzRangesRequest = {
  surah: number;
  /** The fields as the sheet opens: the reader fills in the ayah it was opened on. */
  from?: number;
  to?: number;
  /** Opens on "newly memorised" rather than "known for long". */
  newly?: boolean;
};

const ROW_HEIGHT = 37;
/** The card's height without its list of ranges, and the air above it: what the list cannot have. */
const CARD_WITHOUT_LIST = 500;

const digits = (v: string) => v.replace(/\D/g, '');
const numberOf = (v: string): number | null => (v.trim() === '' ? null : Number(v));

export function HifzRangesSheet({ request, onClose }: { request: HifzRangesRequest | null; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { palette } = useAppPalette();
  const keyboardInset = useKeyboardInset();
  const sheetEdges = useSheetSides();
  const hifz = useQuranHifz() ?? EMPTY_HIFZ;
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [newly, setNewly] = useState(false);
  /** The surah's portions as they were before the last taking out, while it can still be undone. */
  const [undo, setUndo] = useState<HifzPortion[] | null>(null);
  /**
   * ONCE LIFTED, THE CARD STAYS LIFTED.
   *
   * The card sits above the keyboard while there is one. The dialog this
   * replaces dropped back the moment the keyboard closed, so anything that
   * closes the keyboard under a press — a ScrollView above it did exactly
   * that — also moved the button out from under the finger between the
   * touch and its release. The highest the keyboard has stood is where the
   * card stays until the sheet is closed: it moves once, when the keyboard
   * first opens, and that is before anything on it is pressed.
   */
  const [lift, setLift] = useState(0);
  if (keyboardInset > lift) setLift(keyboardInset);
  const { height: windowHeight } = useWindowDimensions();

  // Opened, or opened on another surah: the fields are the request's, and
  // an undo belongs to the visit it was made in.
  const surah = request?.surah ?? null;
  const askedFrom = request?.from;
  const askedTo = request?.to;
  const askedNewly = request?.newly === true;
  useEffect(() => {
    setFrom(askedFrom != null ? String(askedFrom) : '');
    setTo(askedTo != null ? String(askedTo) : '');
    setNewly(askedNewly);
    setUndo(null);
    setLift(0);
  }, [surah, askedFrom, askedTo, askedNewly]);

  const ink = hifzInk(Boolean(palette.isDark));
  const count = surah != null ? ayahCount(surah) : 0;
  const ranges = surah != null ? surahRanges(hifz, surah) : [];
  const whole = surah != null && surahMemorised(hifz, surah);
  const typed = surah != null ? ayahRangeOf(surah, numberOf(from), numberOf(to)) : null;
  /** How many ayahs of the typed range are held: none, and there is nothing to take out; all, nothing to add. */
  const heldOfTyped = typed
    ? ranges.reduce((n, r) => n + Math.max(0, Math.min(r.to, typed.to) - Math.max(r.from, typed.from) + 1), 0)
    : 0;
  const canAdd = typed != null && heldOfTyped < typed.to - typed.from + 1;
  const canTakeOut = typed != null && heldOfTyped > 0;

  // The list takes what the window has left above the keyboard once the
  // rest of the card is in: four rows at most, and never fewer than one.
  const rowsFit = Math.max(1, Math.min(4, Math.floor((windowHeight - lift - CARD_WITHOUT_LIST) / ROW_HEIGHT)));
  // More ranges than rows: half of the next one shows, which is what says the list scrolls.
  const listRoom = (ranges.length > rowsFit ? rowsFit + 0.5 : rowsFit) * ROW_HEIGHT;

  const rangeLabel = (r: HifzAyahRange) =>
    r.from === r.to
      ? t('hifz.rangeAyah', { defaultValue: 'Ayah {{ayah}}', ayah: r.from })
      : t('hifz.rangeAyahs', { defaultValue: 'Ayahs {{from}}–{{to}}', from: r.from, to: r.to });

  const clearFields = () => {
    setFrom('');
    setTo('');
  };
  const add = () => {
    if (surah == null || !typed || !canAdd) return;
    const now = Date.now();
    updateHifz(prev => markAyahs(prev, surah, typed, dayOf(now), now, newly ? 'learning' : 'known'));
    setUndo(null);
    clearFields();
  };
  const takeOut = (r: HifzAyahRange) => {
    if (surah == null) return;
    const lo = ayahIndexOf(surah, r.from);
    const hi = ayahIndexOf(surah, r.to);
    const before = portionsOfSurah(hifz, surah).filter(p => p.start <= hi && p.end >= lo);
    if (before.length === 0) return;
    const now = Date.now();
    updateHifz(prev => unmarkAyahs(prev, surah, r, now));
    setUndo(before);
    clearFields();
  };
  const markWhole = () => {
    if (surah == null) return;
    const now = Date.now();
    updateHifz(prev => markSurah(prev, surah, dayOf(now), now, newly ? 'learning' : 'known'));
    setUndo(null);
    clearFields();
  };
  const putBack = () => {
    if (!undo) return;
    const before = undo;
    const now = Date.now();
    updateHifz(prev => restorePortions(prev, before, dayOf(now), now));
    setUndo(null);
  };

  const action = (label: string, onPress: () => void, enabled: boolean, strong = false) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !enabled }}
      disabled={!enabled}
      onPress={onPress}
      style={({ pressed }) => [styles.button, !enabled && styles.disabled, pressed && styles.pressed]}>
      <Text style={[strong ? styles.strong : null, { color: strong ? ink : palette.text }]}>{label}</Text>
    </Pressable>
  );

  return (
    <Modal
      visible={surah != null}
      transparent
      animationType="fade"
      supportedOrientations={MODAL_ORIENTATIONS}
      onRequestClose={onClose}>
      <Pressable
        style={[styles.backdrop, { backgroundColor: palette.overlay }]}
        accessibilityLabel={t('common.close', 'Close')}
        onPress={onClose}
      />
      {surah != null ? (
        <View
          testID="hifz-ranges"
          style={[
            styles.card,
            { backgroundColor: palette.card },
            lift > 0 ? { bottom: lift + SPACING.xl } : styles.cardResting,
            { left: 24 + sheetEdges.left, right: 24 + sheetEdges.right }, // rtl-safe: physical edges
          ]}>
          <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>
            {t('hifz.partTitle', {
              defaultValue: '{{surah}} — the part by heart',
              surah: hifzSurahName(surah, i18n.language),
            })}
          </Text>

          {ranges.length === 0 ? (
            <Text style={[styles.note, { color: palette.muted }]}>
              {t('hifz.rangesNone', 'Nothing of this surah is marked yet.')}
            </Text>
          ) : (
            // A surah learned in many pieces is a long list on a small card.
            <ScrollView style={[styles.list, { maxHeight: listRoom }]} keyboardShouldPersistTaps="handled">
              {ranges.map(r => (
                <View key={`${r.from}-${r.to}`} style={styles.row}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={rangeLabel(r)}
                    onPress={() => {
                      setFrom(String(r.from));
                      setTo(String(r.to));
                    }}
                    style={({ pressed }) => [styles.rowName, pressed && styles.pressed]}>
                    <View style={[styles.dot, { backgroundColor: HIFZ_COLOR }]} />
                    <Text style={[styles.rowText, { color: palette.text }]}>{rangeLabel(r)}</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${t('hifz.remove', 'Remove')}: ${rangeLabel(r)}`}
                    onPress={() => takeOut(r)}
                    hitSlop={8}
                    style={({ pressed }) => [styles.remove, pressed && styles.pressed]}>
                    <Text style={[styles.removeText, { color: palette.muted }]}>{t('hifz.remove', 'Remove')}</Text>
                  </Pressable>
                </View>
              ))}
            </ScrollView>
          )}

          <Text style={[styles.note, { color: palette.muted }]}>
            {t('hifz.rangesHelp', {
              defaultValue:
                'Add each stretch you know, of {{total}} ayahs. Stretches that meet become one; taking ayahs out leaves the rest with its revision.',
              total: count,
            })}
          </Text>

          <View style={styles.fields}>
            <View style={styles.field}>
              <Text style={[styles.fieldLabel, { color: palette.muted }]}>{t('hifz.partFrom', 'From ayah')}</Text>
              <TextInput
                value={from}
                onChangeText={v => setFrom(digits(v))}
                keyboardType="number-pad"
                maxLength={3}
                accessibilityLabel={t('hifz.partFrom', 'From ayah')}
                style={[styles.input, { color: palette.text, borderColor: palette.border }]}
              />
            </View>
            <View style={styles.field}>
              <Text style={[styles.fieldLabel, { color: palette.muted }]}>{t('hifz.partTo', 'To ayah')}</Text>
              <TextInput
                value={to}
                onChangeText={v => setTo(digits(v))}
                keyboardType="number-pad"
                maxLength={3}
                accessibilityLabel={t('hifz.partTo', 'To ayah')}
                style={[styles.input, { color: palette.text, borderColor: palette.border }]}
                onSubmitEditing={add}
              />
            </View>
          </View>

          <Pressable
            testID="hifz-ranges-newly"
            accessibilityRole="switch"
            accessibilityState={{ checked: newly }}
            accessibilityLabel={t('hifz.rangeNew', 'Newly memorised')}
            accessibilityHint={t(
              'hifz.rangeNewHelp',
              'Recited daily at first, then less often. Off, it joins the cycle of what you have long known.',
            )}
            onPress={() => setNewly(v => !v)}
            style={({ pressed }) => [styles.newly, pressed && styles.pressed]}>
            <View
              style={[
                styles.check,
                newly ? { backgroundColor: HIFZ_COLOR, borderColor: HIFZ_COLOR } : { borderColor: palette.border },
              ]}
            />
            <View style={styles.newlyCopy}>
              <Text style={{ color: palette.text }}>{t('hifz.rangeNew', 'Newly memorised')}</Text>
              <Text style={[styles.note, { color: palette.muted }]}>
                {t(
                  'hifz.rangeNewHelp',
                  'Recited daily at first, then less often. Off, it joins the cycle of what you have long known.',
                )}
              </Text>
            </View>
          </Pressable>

          <View style={styles.actions}>
            {action(t('hifz.rangeWhole', 'Whole surah'), markWhole, !whole)}
            <View style={styles.spacer} />
            {action(t('hifz.rangeTakeOut', 'Take out'), () => typed && takeOut(typed), canTakeOut)}
            {action(t('hifz.rangeAdd', 'Add'), add, canAdd, true)}
          </View>
          <View style={styles.actions}>
            {undo ? action(t('hifz.undo', 'Undo'), putBack, true, true) : null}
            <View style={styles.spacer} />
            {action(t('common.done', 'Done'), onClose, true)}
          </View>
        </View>
      ) : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }, // rtl-safe: fills the window
  card: {
    position: 'absolute',
    // rtl-safe: a dialog pinned to both edges — symmetric, direction-agnostic
    left: 24,
    right: 24,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  cardResting: { top: '14%' },
  title: { fontSize: TYPE.title3.fontSize, fontWeight: '500' },
  note: { fontSize: TYPE.footnote.fontSize, lineHeight: 18 },
  list: { flexGrow: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, minHeight: ROW_HEIGHT },
  rowName: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  rowText: { fontSize: TYPE.callout.fontSize, fontVariant: ['tabular-nums'] },
  dot: { width: 8, height: 8, borderRadius: RADIUS.full },
  remove: { paddingVertical: SPACING.xs, paddingHorizontal: SPACING.sm },
  removeText: { fontSize: TYPE.footnote.fontSize, fontWeight: '500' },
  fields: { flexDirection: 'row', gap: SPACING.md },
  field: { flex: 1, gap: SPACING.xs },
  fieldLabel: { fontSize: TYPE.label.fontSize },
  input: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    fontSize: TYPE.title3.fontSize,
    fontVariant: ['tabular-nums'],
    // An ayah number, in either direction: centred rather than at an edge
    // that is left on iOS whatever the layout and right on Android in RTL.
    textAlign: 'center',
  },
  newly: { flexDirection: 'row', alignItems: 'flex-start', gap: SPACING.md },
  newlyCopy: { flex: 1, gap: SPACING.xs },
  check: { width: 20, height: 20, borderRadius: RADIUS.xs, borderWidth: 1.5, marginTop: 1 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: SPACING.lg },
  spacer: { flex: 1 },
  button: { alignItems: 'center', paddingVertical: SPACING.sm },
  strong: { fontWeight: '600' },
  disabled: { opacity: 0.35 },
  pressed: { opacity: 0.6 },
});
