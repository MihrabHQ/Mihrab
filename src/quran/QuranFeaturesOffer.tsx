/**
 * "The muṣḥaf can do more — want it on?"
 *
 * ── WHY ASK AT ALL ────────────────────────────────────────────────────
 *
 * The word reader and the tajwīd colours are both OFF on a fresh install,
 * and both for good reasons: one takes over the long press, the other is
 * a second set of fonts. But an off-by-default feature under Settings →
 * Quran is a feature most readers never hear of. They were built to be
 * used, so the muṣḥaf asks — once, in its own idiom, with the switches
 * already on and one button.
 *
 * Word study (docs/quran-word-study-plan.md §5.8) is the third: offered
 * while its set is not on the device, and "on" means its download is
 * queued — there is no switch for it, the tab and the card appear once the
 * set is here. Offered to those who have not answered yet only: the key is
 * not bumped, and readers who answered before find it through the Words
 * tab, the switch in the verse view, Settings and the release notes.
 *
 * ── WHEN, AND WHEN NOT ────────────────────────────────────────────────
 *
 * Only on the Ḥafṣ page (both features are Ḥafṣ-only), only once the
 * plain muṣḥaf is on the device (the first download's strip is enough
 * to look at on a first open), only for the features that are off, and
 * only ONCE: "Not now" is an answer, not a snooze. Somebody who already
 * turned both on never sees it. Turning the colours on here starts their
 * download the same way the Settings switch does — see
 * `tajweedAutoDownload`.
 */
import { IS_WEB_APP } from '../config/webApp';
import { COLOUR_FONTS_DRAWN } from './tajweed/tajweedSupport';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import AsyncStorage from '../storage/appStorage';
import { Group } from '../components/ui/Group';
import { Row } from '../components/ui/Row';
import { useAppPalette } from '../hooks/useAppPalette';
import { ResponsiveModal } from '../responsive/ResponsiveModal';
import { RADIUS, SPACING } from '../theme/tokens';
import { typeStyle } from '../theme/typography';
import { setQuranPrefs, useQuranPrefs } from './quranState';
import { resolveRiwayah, riwayahById } from './riwayat';
import { solidColor } from '../theme/appPalette';
import { queueQuranDownload, quranDownloadState } from './quranDownloadManager';
import { hasWordStudyFiles } from './wordStudy/wordStudyStore';

export type QuranFeature = 'tajweedColours' | 'wordReader' | 'wordStudy';

/** Asked once per device; the answer is the asking. */
export const OFFER_KEY = 'mihrab.quran.featuresOffer.v1';

/** What there is to offer. Pure, for the tests. */
export function offerableQuranFeatures(input: {
  hafs: boolean;
  /** Warsh has tajwīd colours of its own, and no word reader. */
  warsh?: boolean;
  tajweedColours: boolean;
  wordReader: boolean;
  /** Whether this device draws the Ḥafṣ colour fonts (tajweed/tajweedSupport.ts). */
  colourFontsDrawn?: boolean;
  /** Whether the word-study set is on the device; left out where it cannot be (the browser). */
  wordStudyHere?: boolean;
}): QuranFeature[] {
  const out: QuranFeature[] = [];
  const coloursHere = input.warsh || (input.hafs && input.colourFontsDrawn !== false);
  if (coloursHere && !input.tajweedColours) out.push('tajweedColours');
  if (input.hafs && !input.wordReader) out.push('wordReader');
  if (input.hafs && input.wordStudyHere === false) out.push('wordStudy');
  return out;
}

/** What each downloads, about: the coloured pages of one ground, and the word study set. */
const TAJWEED_MB = 170;
const WORD_STUDY_MB = 5;

/** How long the page gets to itself before the question, ms. */
export const OFFER_DELAY_MS = 1500;

/**
 * Decide, once per mount, whether to ask. `ready` is the reader's gate:
 * the plain muṣḥaf is on the device and a page is being drawn.
 */
export function useQuranFeaturesOffer(ready: boolean): {
  features: QuranFeature[];
  visible: boolean;
  close: () => void;
} {
  const prefs = useQuranPrefs();
  const [features, setFeatures] = useState<QuranFeature[]>([]);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!ready) return undefined;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    AsyncStorage.getItem(OFFER_KEY)
      .then(async seen => {
        if (!live || seen) return;
        // On the device, or on its way: either way not offered.
        const wordStudyHere = IS_WEB_APP
          ? undefined
          : quranDownloadState().running?.kind === 'wordStudy' || (await hasWordStudyFiles());
        if (!live) return;
        const offer = offerableQuranFeatures({
          hafs: riwayahById(resolveRiwayah(prefs.riwayah)).render === 'glyph',
          warsh: resolveRiwayah(prefs.riwayah) === 'warsh',
          tajweedColours: prefs.tajweedColours,
          wordReader: prefs.wordReader,
          colourFontsDrawn: COLOUR_FONTS_DRAWN,
          wordStudyHere,
        });
        if (offer.length === 0) return;
        timer = setTimeout(() => {
          if (!live) return;
          setFeatures(offer);
          setVisible(true);
        }, OFFER_DELAY_MS);
      })
      .catch(() => undefined);
    return () => {
      live = false;
      if (timer) clearTimeout(timer);
    };
    // Once: what was off when the reader opened is what is offered. A
    // switch flipped in Settings while this waits is picked up by the
    // sheet's own rows, which read the live prefs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);
  const close = () => {
    setVisible(false);
    AsyncStorage.setItem(OFFER_KEY, '1').catch(() => undefined);
  };
  return { features, visible, close };
}

export function QuranFeaturesOfferSheet({
  visible,
  features,
  onClose,
}: {
  visible: boolean;
  features: QuranFeature[];
  onClose: () => void;
}) {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — resolveRiwayah() (pageCache)
  // (tools/compiler-impure.ts; babel.reactCompiler.js has why that matters).
  'use no memo';
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const prefs = useQuranPrefs();
  // The switches start OFF: under "turn on the ones you want" three that were
  // on already read as a choice made for the reader, and one press then
  // started 170 MB. The button says what the choice will download.
  const [picked, setPicked] = useState<Record<QuranFeature, boolean>>({
    tajweedColours: false,
    wordReader: false,
    wordStudy: false,
  });

  const turnOn = () => {
    const next: { tajweedColours?: boolean; wordReader?: boolean } = {};
    for (const f of features) {
      if (!picked[f]) continue;
      // Word study is a download, not a switch: queued behind anything running.
      if (f === 'wordStudy') queueQuranDownload({ kind: 'wordStudy' });
      else next[f] = true;
    }
    if (Object.keys(next).length > 0) setQuranPrefs(next);
    onClose();
  };

  const any = features.some(f => picked[f]);
  const pagesToo = resolveRiwayah(prefs.riwayah) !== 'warsh' && !IS_WEB_APP;
  const megabytes =
    (picked.tajweedColours && features.includes('tajweedColours') && pagesToo ? TAJWEED_MB : 0) +
    (picked.wordStudy && features.includes('wordStudy') ? WORD_STUDY_MB : 0);

  const label = (f: QuranFeature) =>
    f === 'tajweedColours'
      ? {
          title: t('tajweed.title', 'Tajweed colours'),
          subtitle: t(
            'tajweed.settingsBlurb',
            'Tint the letters by their rule, and learn what each colour asks of you',
          ),
        }
      : f === 'wordReader'
        ? {
            title: t('quran.wordReaderTitle', 'Word reader'),
            subtitle: t('quran.wordReaderBlurb', 'Hold a word in the mushaf to hear it on its own'),
          }
        : {
            title: t('downloads.wordStudy', 'Word meanings and grammar'),
            subtitle: t(
              'wordStudy.offerFeature',
              'In the āyah sheet, tap a word to see its meaning, root and grammar. About 5 MB.',
            ),
          };

  return (
    <ResponsiveModal visible={visible} onClose={onClose} closeLabel={t('common.close', 'Close')}>
      <View style={styles.sheet}>
        <View style={styles.head}>
          <Text accessibilityRole="header" style={[typeStyle('title3'), { color: palette.text }]}>
            {t('quran.featuresOfferTitle', 'The mushaf can do more')}
          </Text>
          <Text style={[typeStyle('footnote'), { color: palette.muted }]}>
            {t('quran.featuresOfferBody', {
              defaultValue: 'Turn on the ones you want. Each can be changed later in Settings.',
            })}
          </Text>
        </View>
        <Group>
          {features.map(f => (
            <Row
              key={f}
              testID={`quran-offer-${f}`}
              title={label(f).title}
              subtitle={label(f).subtitle}
              trailing={
                <Switch
                  testID={`quran-offer-switch-${f}`}
                  accessibilityLabel={label(f).title}
                  value={picked[f]}
                  onValueChange={v => setPicked(p => ({ ...p, [f]: v }))}
                  trackColor={{ true: palette.accentSolid, false: solidColor(palette, 'border') }}
                  thumbColor="#ffffff" // tokens-ok-line: a Switch thumb stays light in both states so it reads against an accent track
                />
              }
            />
          ))}
        </Group>
        {features.includes('tajweedColours') && resolveRiwayah(prefs.riwayah) !== 'warsh' && !IS_WEB_APP ? (
          <Text style={[typeStyle('footnote'), styles.note, { color: palette.muted }]}>
            {t('quran.featuresOfferTajweedNote', {
              defaultValue:
                'The coloured pages download in the background over Wi‑Fi, about 170 MB.',
            })}
          </Text>
        ) : null}
        <Pressable
          testID="quran-offer-turn-on"
          accessibilityRole="button"
          accessibilityState={{ disabled: !any }}
          disabled={!any}
          onPress={turnOn}
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: palette.accentSolid },
            any ? null : styles.nothing,
            pressed ? styles.pressed : null,
          ]}>
          <Text style={[typeStyle('headline'), { color: palette.onAccent }]}>
            {megabytes > 0 ? t('quran.featuresOfferTurnOnSize', { size: megabytes }) : t('quran.featuresOfferTurnOn', 'Turn on')}
          </Text>
        </Pressable>
        <Pressable
          testID="quran-offer-not-now"
          accessibilityRole="button"
          onPress={onClose}
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: palette.controlBg },
            pressed ? styles.pressed : null,
          ]}>
          <Text style={[typeStyle('headline'), { color: palette.text }]}>
            {t('onboarding.notNow', 'Not now')}
          </Text>
        </Pressable>
      </View>
    </ResponsiveModal>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: SPACING.md },
  head: { gap: SPACING.xs },
  note: { paddingHorizontal: SPACING.xs },
  button: {
    alignItems: 'center',
    paddingVertical: SPACING.md,
    borderRadius: RADIUS.lg,
  },
  pressed: { opacity: 0.7 },
  nothing: { opacity: 0.4 },
});
