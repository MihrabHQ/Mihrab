/**
 * "Test me" (docs/quran-recite-uses-plan.md §4.1.5).
 *
 * The teacher reads an āyah from anywhere in what you hold, and you carry
 * on: the āyah before is shown, the three after are hidden, and Mihrab
 * listens. Heard all three → on to the next place by itself. Not → the three
 * are shown, the words not heard faint, and "Next". Five places, then one
 * line, and an offer for any page that did not carry on: bring it back
 * sooner. Nothing is recorded unless that offer is taken.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppPalette } from '../../hooks/useAppPalette';
import { ayahAtIndex } from '../../quran/ayahIndex';
import { dayOf, demotePortions } from '../../quran/hifz';
import { hifzSurahName } from '../../quran/hifzLabels';
import { loadSurah } from '../../quran/quran';
import { ownSideAlign } from '../../i18n/foreignText';
import { useLayoutRtl } from '../../i18n/useLayoutRtl';
import { updateHifz, useQuranHifz } from '../../quran/quranState';
import { expectedWordsOfAyah } from '../../quran/recite/expected';
import { appReciteSession } from '../../quran/recite/nativeEngine';
import { BLANK_INK } from '../../quran/recite/blankInk';
import { hasReciteModel } from '../../quran/recite/reciteStore';
import { useReciteSnapshot } from '../../quran/recite/sessionStore';
import { pickPlaces, type TestPlace } from '../../quran/recite/testMe';
import { ReciteFirstSheet, useReciteLine } from '../../quran/recite/useReviewRecite';
import { cardEdgeStyle } from '../../theme/chrome';
import { TYPE, arabicTextStyle } from '../../theme/typography';
import { RADIUS, SPACING } from '../../theme/tokens';

type Result = 'carried' | 'not';

export function HifzTestScreen() {
  const { t, i18n } = useTranslation();
  const { palette } = useAppPalette();
  const arabicAlign = ownSideAlign(true, useLayoutRtl());
  const insets = useSafeAreaInsets();
  const hifz = useQuranHifz();
  // Chosen once per visit: the same five places for the whole sitting.
  const [places] = useState<TestPlace[]>(() => pickPlaces(hifz?.portions ?? []));
  const [i, setI] = useState(0);
  const [results, setResults] = useState<Result[]>([]);
  const [shown, setShown] = useState(false);
  const [texts, setTexts] = useState<Record<number, string>>({});
  const [firstSheet, setFirstSheet] = useState(false);
  const [demoted, setDemoted] = useState<Set<string>>(new Set());
  const snap = useReciteSnapshot();
  const place = places[i] ?? null;
  const finished = i >= places.length;
  const mine = snap.where?.kind === 'test' && place != null && snap.where.place === place.from;
  const tried = snap.tried?.kind === 'test' && place != null && snap.tried.place === place.from;
  const line = useReciteLine(mine || tried ? snap : null);
  const decided = useRef(-1);

  // The Arabic of the prompt and the three after it.
  useEffect(() => {
    if (!place) return;
    let live = true;
    void (async () => {
      const out: Record<number, string> = {};
      for (let k = place.prompt; k <= place.to; k++) {
        const { surah, ayah } = ayahAtIndex(k);
        out[k] = (await loadSurah(surah))?.arabic[ayah - 1] ?? '';
      }
      if (live) setTexts(prev => ({ ...prev, ...out }));
    })();
    return () => { live = false; };
  }, [place]);

  // Listening for each place as it comes.
  useEffect(() => {
    if (!place || shown) return;
    void (async () => {
      const session = appReciteSession();
      if (!session) return;
      if (!(await hasReciteModel())) {
        setFirstSheet(true);
        return;
      }
      void session.startRecite({ kind: 'test', place: place.from });
    })();
  }, [place, shown]);

  // Leaving ends it.
  useEffect(() => () => appReciteSession()?.stopRecite('leave'), []);

  const decide = useCallback((r: Result) => {
    if (decided.current === i) return;
    decided.current = i;
    setResults(prev => [...prev, r]);
  }, [i]);

  // All three heard: on to the next place by itself. Words not heard: shown.
  useEffect(() => {
    if (!mine || snap.phase !== 'ended' || snap.endedWhy !== 'end') return;
    const keys = place ? [place.from, place.from + 1, place.to].map(k => {
      const { surah, ayah } = ayahAtIndex(k);
      return `${surah}:${ayah}`;
    }) : [];
    const carried = keys.every(k => snap.ayahs.get(k) === 'knew');
    decide(carried ? 'carried' : 'not');
    if (carried) {
      setShown(false);
      setI(n => n + 1);
    } else {
      setShown(true);
    }
  }, [mine, snap.phase, snap.endedWhy, snap.ayahs, place, decide]);

  const show = () => {
    appReciteSession()?.stopRecite('stop');
    decide('not');
    setShown(true);
  };
  const next = () => {
    setShown(false);
    setI(n => n + 1);
  };

  const nameOf = useCallback(
    (p: TestPlace) => {
      const a = ayahAtIndex(p.from);
      const b = ayahAtIndex(p.to);
      // A place within one surah keeps the form it had ("Al-Mulk 1–30" for the whole of it): one ayah is "Al-Mulk 5".
      if (a.ayah === b.ayah) return `${hifzSurahName(a.surah, i18n.language)} ${a.ayah}`;
      return t('hifz.range', { defaultValue: '{{surah}} {{from}}–{{to}}', surah: hifzSurahName(a.surah, i18n.language), from: a.ayah, to: b.ayah });
    },
    [t, i18n.language],
  );
  const failedPortions = useMemo(() => {
    const out: TestPlace[] = [];
    results.forEach((r, k) => {
      const p = places[k];
      if (r === 'not' && p && !out.some(x => x.portionId === p.portionId)) out.push(p);
    });
    return out;
  }, [results, places]);

  const ayahText = (k: number, hidden: boolean) => {
    const text = texts[k] ?? '';
    const { surah, ayah } = ayahAtIndex(k);
    if (!hidden) {
      // After a miss: the words not heard, faint.
      const states = new Map<number, string>();
      for (const w of snap.words) if (w.surah === surah && w.ayah === ayah) states.set(w.position, w.state);
      const words = expectedWordsOfAyah(surah, ayah, text);
      const muted = new Set(words.filter(w => states.get(w.position) === 'muted').map(w => w.position));
      return (
        <Text style={[styles.arabic, arabicTextStyle('quran'), { color: palette.text, textAlign: arabicAlign }]}>
          {text.split(' ').map((w, n) => (
            <Text key={n} style={muted.has(n + 1) ? { color: palette.muted } : undefined}>
              {w}
              {' '}
            </Text>
          ))}
        </Text>
      );
    }
    return (
      <Text style={[styles.arabic, arabicTextStyle('quran'), { color: BLANK_INK, textAlign: arabicAlign }]} accessibilityLabel={t('recite.hiddenAyah', 'Hidden ayah')}>
        {text}
      </Text>
    );
  };

  if (places.length === 0) {
    return (
      <View style={[styles.center, { backgroundColor: palette.bg }]}>
        <Text testID="hifz-test-none" style={[styles.note, { color: palette.muted }]}>
          {t('recite.testNone', 'Mark more of what you hold to be tested on it.')}
        </Text>
      </View>
    );
  }

  if (finished) {
    const carried = results.filter(r => r === 'carried').length;
    return (
      <ScrollView style={{ backgroundColor: palette.bg }} contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + SPACING.xl }]}>
        <Text testID="hifz-test-summary" style={[styles.title, { color: palette.text }]}>
          {t('recite.testCarriedOn', { defaultValue: '{{n}} of {{of}} carried on.', n: carried, of: places.length })}
        </Text>
        {failedPortions.map(p => (
          <Pressable
            key={p.portionId}
            testID={`hifz-test-sooner-${p.portionId}`}
            accessibilityRole="button"
            disabled={demoted.has(p.portionId)}
            onPress={() => {
              const now = Date.now();
              updateHifz(prev => demotePortions(prev, [p.portionId], 'recent', dayOf(now), now));
              setDemoted(prev => new Set(prev).add(p.portionId));
            }}
            style={({ pressed }) => [styles.offer, { borderColor: palette.accentSolid }, pressed && styles.pressed]}>
            <Text style={[styles.offerText, { color: demoted.has(p.portionId) ? palette.muted : palette.accentSolid }]}>
              {demoted.has(p.portionId)
                ? t('recite.broughtBack', { defaultValue: '{{name}} comes back sooner.', name: nameOf(p) })
                : t('recite.bringBackSooner', { defaultValue: 'Bring {{name}} back sooner?', name: nameOf(p) })}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    );
  }

  const promptAt = ayahAtIndex(place!.prompt);
  return (
    <View style={[styles.flex, { backgroundColor: palette.bg }]}>
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 120 }]}>
        <Text style={[styles.step, { color: palette.muted }]}>
          {t('recite.testProgress', { defaultValue: '{{n}} of {{of}}', n: i + 1, of: places.length })}
        </Text>
        <Text style={[styles.label, { color: palette.muted }]}>
          {t('recite.testCarryFrom', { defaultValue: 'Carry on from {{name}} {{ayah}}', name: hifzSurahName(promptAt.surah, i18n.language), ayah: promptAt.ayah })}
        </Text>
        <View style={[styles.card, { backgroundColor: palette.card, ...cardEdgeStyle(palette) }]}>{ayahText(place!.prompt, false)}</View>
        {[place!.from, place!.from + 1, place!.to].map(k => (
          <View key={k} testID={`hifz-test-ayah-${k}`} style={[styles.card, { backgroundColor: palette.card, ...cardEdgeStyle(palette) }]}>
            {ayahText(k, !shown)}
          </View>
        ))}
      </ScrollView>
      <View style={[styles.bar, { backgroundColor: palette.card, borderTopColor: palette.border ?? palette.muted, paddingBottom: insets.bottom + SPACING.sm }]}>
        <Text style={[styles.line, { color: palette.text }]} numberOfLines={2}>
          {shown ? t('recite.testNotHeard', 'Here is how it goes.') : line ?? t('recite.preparing', 'Getting ready to listen…')}
        </Text>
        {shown ? (
          <Pressable testID="hifz-test-next" accessibilityRole="button" onPress={next} style={({ pressed }) => [styles.action, { backgroundColor: palette.accentSolid }, pressed && styles.pressed]}>
            <Text style={[styles.actionText, { color: palette.onAccent }]}>{t('recite.testNext', 'Next')}</Text>
          </Pressable>
        ) : (
          <Pressable testID="hifz-test-show" accessibilityRole="button" onPress={show} style={({ pressed }) => [styles.action, { borderColor: palette.accentSolid, borderWidth: 1.5 }, pressed && styles.pressed]}>
            <Text style={[styles.actionText, { color: palette.accentSolid }]}>{t('recite.testShow', 'Show')}</Text>
          </Pressable>
        )}
      </View>
      <ReciteFirstSheet visible={firstSheet} onClose={() => setFirstSheet(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: SPACING.xl },
  body: { padding: SPACING.lg, gap: SPACING.md },
  title: { fontSize: TYPE.title3.fontSize, fontWeight: '600' },
  step: { fontSize: TYPE.caption.fontSize },
  label: { fontSize: TYPE.callout.fontSize },
  note: { fontSize: TYPE.callout.fontSize, textAlign: 'center' },
  card: { padding: SPACING.lg, borderRadius: RADIUS.md },
  arabic: { fontSize: 26, lineHeight: 48, writingDirection: 'rtl' },
  bar: {
    position: 'absolute',
    start: 0,
    end: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingTop: SPACING.sm,
    paddingHorizontal: SPACING.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  line: { flex: 1, fontSize: TYPE.callout.fontSize },
  action: { borderRadius: RADIUS.full, paddingHorizontal: SPACING.lg, paddingVertical: SPACING.sm },
  actionText: { fontSize: TYPE.callout.fontSize, fontWeight: '600' },
  offer: { borderWidth: 1.5, borderRadius: RADIUS.md, padding: SPACING.md },
  offerText: { fontSize: TYPE.callout.fontSize, fontWeight: '600' },
  pressed: { opacity: 0.7 },
});
