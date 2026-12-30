/**
 * Choosing which muṣḥaf the reader is in.
 *
 * ── WHY THIS REPLACED A TOGGLE ────────────────────────────────────────
 *
 * With two riwayat the control was one button that cycled, and it showed
 * the name of the muṣḥaf you would GET rather than the one you were in.
 * That is defensible with two and wrong with four: cycling makes reaching
 * the fourth a three-tap guessing game, and a control labelled with a
 * place you are not is the thing that had someone reading Warsh under a
 * heading that said Ḥafṣ.
 *
 * So it names where you ARE, and opens a list. The list is the honest
 * shape for this: every riwayah the app can draw, the installed ones
 * selectable with the current one marked, and the rest shown as what they
 * are — available, once the text is on the device.
 */
import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppPalette } from '../hooks/useAppPalette';
import { TYPE, arabicTextStyle } from '../theme/typography';
import {
  DEFAULT_RIWAYAH,
  riwayahAvailable,
  riwayahById,
  RIWAYAT,
  type RiwayahId,
} from './riwayat';
import { MODAL_ORIENTATIONS } from '../components/modalOrientations';
import { RADIUS, SPACING } from '../theme/tokens';
import { useBookPaneInset } from '../native/FoldPosture';
import { ToneIcon } from './ToneIcons';
import { mushafToneChoice, prefsForTone, type MushafToneChoice } from './mushafTone';
import { setQuranPrefs, useQuranPrefs } from './quranState';
import { CheckIcon } from '../theme/icons';
import { Toggle } from '../components/ui/Toggle';
import { IS_WEB_APP } from '../config/webApp';
import { COLOUR_FONTS_DRAWN } from './tajweed/tajweedSupport';
import { offerableQuranFeatures } from './QuranFeaturesOffer';

const TONES: readonly MushafToneChoice[] = ['paper', 'sepia', 'night', 'auto'];

export function RiwayahPicker({
  visible,
  current,
  onClose,
  onPick,
  onManage,
}: {
  visible: boolean;
  current: RiwayahId;
  onClose: () => void;
  onPick: (id: RiwayahId) => void;
  /** Opens Manage downloads, for a riwayah not on the device yet. */
  onManage?: () => void;
}) {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — riwayahAvailable() (pageCache)
  // (tools/compiler-impure.ts; babel.reactCompiler.js has why that matters).
  'use no memo';
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const bookInset = useBookPaneInset(SPACING.xl);
  const prefs = useQuranPrefs();
  const toneChoice = mushafToneChoice(prefs);
  // A card shorter than this keeps no room for the list above fixed
  // options: a phone on its side scrolls them with it.
  const short = useWindowDimensions().height < 640;
  // What this muṣḥaf can do beyond being read, on or off: these were only
  // under Settings, and in an offer made once.
  const options = offerableQuranFeatures({
    hafs: riwayahById(current).render === 'glyph',
    warsh: current === 'warsh',
    tajweedColours: false,
    wordReader: false,
    colourFontsDrawn: COLOUR_FONTS_DRAWN,
  });
  const toneName = (tone: MushafToneChoice) =>
    tone === 'sepia'
      ? t('quran.sepiaShort', 'Sepia')
      : tone === 'night'
        ? t('quran.nightShort', 'Night')
        : tone === 'auto'
          ? t('quran.autoShort', 'Auto')
          : t('quran.lightShort', 'Light');

  // Not `visible={false}` on a mounted <Modal>: the picker is rendered
  // beside the reader for the whole life of the screen, and on Mac
  // Catalyst a modal that is mounted-but-hidden is still a presentation
  // the window is holding — which is how the navigation bar's own chips
  // stop answering the mouse. The fade-out is given up with it, which is
  // a fair price for chrome that keeps working; the jump-to-page card has
  // always unmounted itself the same way.
  if (!visible) return null;

  const pageOptions = (
    <View style={styles.options}>
      {/* The page's colour, with the muṣḥaf it colours: on a phone this
          is where it is chosen (the header keeps to what is used every
          sitting). All four at once, not a cycle. */}
      <Text style={[styles.title, styles.toneTitle, { color: palette.text }]}>
        {t('quran.pageColour', 'Page colour')}
      </Text>
      <View style={styles.tones} accessibilityRole="radiogroup">
        {TONES.map(tone => {
          const on = tone === toneChoice;
          return (
            <Pressable
              key={tone}
              testID={`page-colour-${tone}`}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={toneName(tone)}
              onPress={() => setQuranPrefs(prefsForTone(tone))}
              style={[
                styles.tone,
                { borderColor: on ? palette.accentSolid : palette.border },
                on && { backgroundColor: palette.accentBg },
              ]}>
              <ToneIcon tone={tone} color={String(on ? palette.accentSolid : palette.textSolid)} size={20} />
              <Text style={[styles.toneName, { color: on ? palette.accentSolid : palette.text }]} numberOfLines={1}>
                {toneName(tone)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {options.length > 0 ? (
        <View>
          {options.includes('tajweedColours') ? (
            <View style={styles.option}>
              <View style={styles.rowText}>
                <Text style={[styles.name, { color: palette.text }]}>{t('tajweed.title', 'Tajweed colours')}</Text>
                {current !== 'warsh' && !IS_WEB_APP && !prefs.tajweedColours ? (
                  <Text style={[styles.note, { color: palette.muted }]}>{t('quran.featuresOfferTajweedNote')}</Text>
                ) : null}
              </View>
              <Toggle
                testID="page-option-tajweed"
                accessibilityLabel={t('tajweed.title', 'Tajweed colours')}
                value={prefs.tajweedColours}
                onValueChange={v => setQuranPrefs({ tajweedColours: v })}
              />
            </View>
          ) : null}
          {options.includes('wordReader') ? (
            <View style={styles.option}>
              <View style={styles.rowText}>
                <Text style={[styles.name, { color: palette.text }]}>{t('quran.wordReaderTitle', 'Word reader')}</Text>
                <Text style={[styles.note, { color: palette.muted }]}>
                  {t('quran.wordReaderBlurb', 'Hold a word in the mushaf to hear it on its own')}
                </Text>
              </View>
              <Toggle
                testID="page-option-words"
                accessibilityLabel={t('quran.wordReaderTitle', 'Word reader')}
                value={prefs.wordReader}
                onValueChange={v => setQuranPrefs({ wordReader: v })}
              />
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );

  return (
    <Modal
      visible={visible}
      transparent
      // Landscape too, or the muṣḥaf on its side cannot open this
      // at all — see MODAL_ORIENTATIONS.
      supportedOrientations={MODAL_ORIENTATIONS}
      animationType="fade"
      onRequestClose={onClose}>
      <View style={[styles.scrim, bookInset]}>
        {/* The dismiss target sits BEHIND the card, not around it, for
            the reason ResponsiveModal gives in full. The card used to be
            a Pressable whose only job was to swallow taps; it also took
            the JS responder on touch-down, Android then told the native
            hierarchy to stop intercepting, and the list of riwāyāt
            (long enough to scroll once there were ten) scrolled on the
            first drag and then sat still. A plain View card swallows
            taps by having no handler. */}
        <Pressable
          accessibilityLabel={t('common.close', 'Close')}
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <View style={[styles.card, { backgroundColor: palette.card }]}>
          <Text style={[styles.title, { color: palette.text }]}>
            {t('quran.riwayahPickerTitle', 'Reading tradition')}
          </Text>
          <ScrollView
            style={styles.list}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}>
          {RIWAYAT.map(riwayah => {
            const here = riwayah.id === current;
            const have = riwayahAvailable(riwayah.id);
            return (
              <Pressable
                key={riwayah.id}
                accessibilityRole="button"
                accessibilityState={{ selected: here, disabled: !have }}
                accessibilityLabel={
                  have
                    ? t('quran.switchRiwayah', {
                        defaultValue: 'Switch to the {{name}} reading',
                        name: t(riwayah.nameKey, riwayah.arabic),
                      })
                    : t('quran.riwayahNotOnDevice', {
                        defaultValue: '{{name}} — not on this device yet',
                        name: t(riwayah.nameKey, riwayah.arabic),
                      })
                }
                onPress={() => (have ? onPick(riwayah.id) : onManage?.())}
                style={[
                  styles.row,
                  { borderColor: palette.border },
                  here && { backgroundColor: palette.accentBg },
                ]}>
                <View style={styles.rowText}>
                  <Text
                    style={[
                      styles.name,
                      { color: have ? palette.text : palette.muted },
                    ]}>
                    {t(riwayah.nameKey, riwayah.arabic)}
                    {/* Said on the row rather than by its position in the
                        list. Ḥafṣ being first is a fact about the order;
                        that it is the one the app ships with, reads by
                        default and falls back to is a fact about the
                        riwayah, and a reader deciding whether to take a
                        download needs the second one. */}
                    {riwayah.id === DEFAULT_RIWAYAH ? (
                      <Text style={{ color: palette.muted }}>
                        {` ${t('quran.riwayahDefault', '(default)')}`}
                      </Text>
                    ) : null}
                  </Text>
                  {!have ? (
                    <Text style={[styles.note, { color: palette.muted }]}>
                      {t('quran.riwayahAddIt', 'Tap to add it')}
                    </Text>
                  ) : null}
                </View>
                <Text
                  style={[
                    styles.arabic,
                    { color: here ? palette.accentSolid : palette.muted },
                  ]}>
                  {riwayah.arabic}
                </Text>
                {/* The tick, not a colour, is what says "this one" — the
                    row tint alone does not survive a colourblind reader
                    or a very dark theme.

                    Rendered or absent, never drawn in `transparent`: a
                    transparent tick came out as a solid dark one on the
                    device, so every row claimed to be the current one.
                    A view that is not there cannot be mis-coloured. */}
                <View style={styles.tick}>
                  {here ? (
                    <CheckIcon size={16} color={palette.accentSolid} />
                  ) : null}
                </View>
              </Pressable>
            );
          })}
          {short ? pageOptions : null}
          </ScrollView>
          {short ? null : pageOptions}
          <Pressable
            accessibilityRole="button"
            onPress={onClose}
            style={styles.cancel}>
            <Text style={{ color: palette.accentSolid, fontWeight: '500' }}>
              {t('common.close', 'Close')}
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    maxHeight: '88%',
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  list: { flexShrink: 1 },
  listContent: { gap: SPACING.sm },
  title: { fontSize: TYPE.body.fontSize, fontWeight: '500', marginBottom: SPACING.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  rowText: { flex: 1 },
  name: { fontSize: TYPE.callout.fontSize, fontWeight: '400' },
  note: { fontSize: TYPE.label.fontSize, marginTop: 2 },
  arabic: { ...arabicTextStyle('body'), fontSize: TYPE.title3.fontSize, fontWeight: '500' },
  tick: { width: 16, alignItems: 'center' },
  tickMark: { fontSize: TYPE.callout.fontSize, fontWeight: '500' },
  toneTitle: { marginTop: SPACING.sm },
  options: { gap: SPACING.sm },
  option: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, paddingVertical: SPACING.sm },
  tones: { flexDirection: 'row', gap: SPACING.sm },
  tone: {
    flex: 1,
    minHeight: 60,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingVertical: SPACING.sm,
  },
  toneName: { fontSize: TYPE.label.fontSize, fontWeight: '500' },
  cancel: { alignSelf: 'center', paddingVertical: SPACING.md, paddingHorizontal: SPACING.lg },
});
