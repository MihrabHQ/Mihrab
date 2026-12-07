/**
 * A Hifz review on the muṣḥaf page (D10, docs/quran-recite-uses-plan.md
 * §4.5.4), for a reader whose habit is the muṣḥaf.
 *
 * The page opens uncovered, to read over. "Hide and recite" is the eye with
 * the microphone on: the portion's words are blank in their places from the
 * word to be said next, heard words come back, and words of the page outside
 * the portion stay shown, faint (mushafReaderCore). The āyahs are marked as
 * the cards mark them when listening — the hand has no marks here, there are
 * no cards to tap — and the grade sheet opens at the portion's last word.
 * "Hold to see" shows the page while held and counts the āyah being recited
 * as missed, as a peek does in the cards.
 *
 * A run, an unconfirmed sitting left behind, practice and the whole day by
 * ear behave as in the cards' review (TranslationSurahScreen): the same
 * stores (hifzSittings.ts, HifzEntry.tsx), the same rules.
 *
 * Differs from the plan: the hold is a button on the bar, not a hold
 * anywhere on the page — a hold on the page already shows a word's meaning.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ChoiceSheet } from '../../components/ui/ChoiceSheet';
import { useAppPalette } from '../../hooks/useAppPalette';
import type { RootStackParamList } from '../../navigation/types';
import { reciteAll, suggestedGrade, useHifzGradeChoices } from '../../screens/quran/HifzEntry';
import { RADIUS, SPACING } from '../../theme/tokens';
import { TYPE } from '../../theme/typography';
import { ayahCount, ayahIndexOf } from '../ayahIndex';
import { HIFZ_COLOR, hifzInk, portionSpan } from '../hifz';
import { hifzSurahName } from '../hifzLabels';
import { getQuranState, useQuranHifz } from '../quranState';
import { addRunSitting, joinSittings, keepUnconfirmed, runSittings, takeRunSittings } from './hifzSittings';
import { appReciteSession } from './nativeEngine';
import { setPageReviewHold } from './pageReviewHold';
import { setReciteBarHeight } from './barRoom';
import { ReciteFirstSheet, ReciteMicButton, ReciteNoticeButton, useReciteLine, useReviewRecite } from './useReviewRecite';

export type PageReview = {
  id: string;
  ids?: string[];
  rest?: string[];
  from: number;
  to: number;
  practice?: boolean;
  day?: boolean;
  missed?: number[];
};

const NO_HAND: ReadonlySet<number> = new Set();

export function useMushafReview(review: PageReview | undefined, surah: number) {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — runSittings() (hifzSittings.ts), for the suggested grade,
  // as the cards' review does (tools/compiler-impure.js).
  'use no memo';
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const hifz = useQuranHifz();
  const [reciting, setReciting] = useState(review?.day === true);
  const [marks, setMarks] = useState<ReadonlyMap<number, 'missed' | 'knew'>>(new Map());
  const [grading, setGrading] = useState(false);
  const settled = useRef(false);

  const afterSitting = useCallback(() => {
    const rest = review?.rest ?? [];
    const next = rest.length > 0 ? getQuranState().hifz?.portions.find(p => p.id === rest[0]) : undefined;
    if (next) {
      const span = portionSpan(next);
      navigation.replace('QuranSurah', {
        surahNumber: span.surah,
        scrollToAyah: span.from,
        hifzReview: next.id,
        ...(rest.length > 1 ? { hifzReviewIds: rest } : {}),
        ...(review?.practice ? { hifzPractice: true } : {}),
        ...(review?.day ? { hifzDay: true } : {}),
      });
      return;
    }
    if (navigation.canGoBack()) navigation.goBack();
  }, [navigation, review?.rest, review?.practice, review?.day]);

  const missedOf = (m: ReadonlyMap<number, 'missed' | 'knew'>) =>
    [...m].filter(([, v]) => v === 'missed').map(([a]) => ayahIndexOf(surah, a));

  const marksMissed = [...marks].filter(([, m]) => m === 'missed').length;
  const earlier = runSittings();
  const choices = useHifzGradeChoices(
    grade => {
      if (review) {
        const missedNow = marks.size > 0 ? missedOf(marks) : undefined;
        const before = takeRunSittings();
        if (before.length > 0) {
          const all = joinSittings([...before, { ids: review.ids ?? [review.id], missed: missedNow ?? [], checked: marks.size }]);
          reciteAll(all.ids, grade, all.missed);
        } else {
          reciteAll(review.ids ?? [review.id], grade, missedNow);
        }
      }
      settled.current = true;
      setGrading(false);
      afterSitting();
    },
    review ? hifz?.portions.find(p => p.id === review.id) : null,
    suggestedGrade(
      marksMissed + earlier.reduce((n, r) => n + r.missed.length, 0),
      marks.size + earlier.reduce((n, r) => n + r.checked, 0),
    ),
  );

  const listen = useReviewRecite({
    reciting: reciting && review != null,
    day: review?.day === true,
    surah,
    from: review?.from ?? 1,
    to: review?.to ?? 1,
    handMarked: NO_HAND,
    onMark: (a, m) => setMarks(prev => new Map(prev).set(a, m)),
    onDone: heard => {
      if (!review || review.practice) return;
      const all = new Map<number, 'knew' | 'missed'>();
      for (const [key, m] of heard) {
        const [s, a] = key.split(':').map(Number);
        if (s === surah && a >= review.from && a <= review.to && m !== 'unchecked') all.set(a, m);
      }
      if ((review.rest ?? []).length > 0) {
        addRunSitting({ ids: review.ids ?? [review.id], missed: missedOf(all), checked: all.size });
        settled.current = true;
        afterSitting();
      } else {
        setGrading(true);
      }
    },
  });
  const { start: listenStart, resume: listenResume } = listen;
  /** "Continue from āyah 7": the sitting a call or leaving ended, on where it was. */
  const carryOn = useCallback(() => {
    if (!review) return;
    setReciting(true);
    listenResume(review.ids ?? [review.id]);
  }, [review, listenResume]);

  // "Hide and recite" is the eye with the microphone on: it starts listening
  // whether or not the cards' review last had it on.
  const hide = useCallback(() => {
    setMarks(new Map());
    setReciting(true);
    void listenStart();
  }, [listenStart]);

  // Leaving before the sheet keeps what was heard (as the cards do).
  const leaving = useRef<{ ids: string[]; missed: number[]; checked: number; practice: boolean } | null>(null);
  useEffect(() => {
    leaving.current = review
      ? { ids: review.ids ?? [review.id], missed: missedOf(marks), checked: marks.size, practice: review.practice === true }
      : null;
  });
  useEffect(
    () => () => {
      setPageReviewHold(false);
      const l = leaving.current;
      if (!l || l.practice || settled.current) return;
      const kept = takeRunSittings();
      if (l.checked > 0) kept.push({ ids: l.ids, missed: l.missed, checked: l.checked });
      void keepUnconfirmed(kept);
    },
    [],
  );

  const hold = useCallback(
    (on: boolean) => {
      setPageReviewHold(on);
      // A look while listening counts the āyah being recited as missed.
      const cursor = listen.snap?.cursor;
      if (on && listen.active && cursor) appReciteSession()?.peekAyah(cursor.surah, cursor.ayah);
    },
    [listen.snap?.cursor, listen.active],
  );

  return { review, reciting, setReciting, hide, carryOn, marks, grading, setGrading, choices, afterSitting, listen, hold };
}

/** The review's bar at the foot of the page, its grade sheet and the model's first sheet. */
export function MushafReviewBar(props: { sitting: ReturnType<typeof useMushafReview>; surah: number; bottom: number }) {
  const { t, i18n } = useTranslation();
  const { palette } = useAppPalette();
  const { sitting, surah } = props;
  const { review, reciting, listen } = sitting;
  const line = useReciteLine(listen.snap);
  const hifz = useQuranHifz();
  // The room this bar takes is the reader's to give (barRoom.ts).
  useEffect(() => () => setReciteBarHeight(0), []);
  if (!review) return null;
  const ink = hifzInk(Boolean(palette.isDark));
  const name =
    review.from === 1 && review.to === ayahCount(surah)
      ? hifzSurahName(surah, i18n.language)
      : t('hifz.range', {
          defaultValue: '{{surah}} {{from}}–{{to}}',
          surah: hifzSurahName(surah, i18n.language),
          from: review.from,
          to: review.to,
        });
  const next = review.rest?.length ? hifz?.portions.find(x => x.id === review.rest![0]) : undefined;
  const nextName = next ? hifzSurahName(portionSpan(next).surah, i18n.language) : null;
  const leaveLabel = review.practice
    ? nextName
      ? t('hifz.skipTo', { defaultValue: 'On to {{name}} ›', name: nextName })
      : t('hifz.reviewDone', 'Done')
    : nextName
      ? t('hifz.doneThen', { defaultValue: 'Done, then {{name}} ›', name: nextName })
      : t('hifz.reviewDone', 'Done');
  const heard = sitting.marks.size;
  return (
    <>
      <View
        testID="hifz-page-review-bar"
        onLayout={e => setReciteBarHeight(e.nativeEvent.layout.height)}
        style={[
          styles.bar,
          { backgroundColor: palette.card, borderTopColor: palette.border ?? palette.muted, paddingBottom: props.bottom + SPACING.sm },
        ]}>
        {!reciting ? (
          <View style={styles.row}>
            <View style={styles.text}>
              <Text style={[styles.title, { color: palette.text }]} numberOfLines={1}>
                {t('hifz.preparing', { defaultValue: 'Read {{name}} over', name })}
              </Text>
              <Text style={[styles.sub, { color: palette.muted }]} numberOfLines={2}>
                {t('hifz.prepareSub', 'When you are ready, hide it and recite from memory.')}
              </Text>
            </View>
            {listen.available && listen.resumeAt != null ? (
              <Pressable
                testID="hifz-continue-reciting"
                accessibilityRole="button"
                onPress={sitting.carryOn}
                style={({ pressed }) => [styles.outline, { borderColor: ink }, pressed && styles.pressed]}>
                <Text style={[styles.outlineText, { color: ink }]} numberOfLines={1}>
                  {t('recite.continueFromAyah', { defaultValue: 'Continue from ayah {{ayah}}', ayah: listen.resumeAt })}
                </Text>
              </Pressable>
            ) : null}
            <Pressable
              testID="hifz-start-reciting"
              accessibilityRole="button"
              onPress={sitting.hide}
              style={({ pressed }) => [styles.primary, { backgroundColor: HIFZ_COLOR }, pressed && styles.pressed]}>
              <Text style={styles.primaryText}>{t('hifz.startReciting', 'Hide and recite')}</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.text}>
            <Text style={[styles.title, { color: palette.text }]} numberOfLines={1}>
              {review.practice
                ? t('hifz.practising', { defaultValue: 'Practising {{name}} from memory', name })
                : t('hifz.reviewing', { defaultValue: 'Reciting {{name}} from memory', name })}
            </Text>
            <Text style={[styles.sub, { color: palette.muted }]} numberOfLines={1}>
              {line ??
                t('recite.pageReviewSub', {
                  defaultValue: '{{done}} of {{total}} heard — the page shows what you have said',
                  done: heard,
                  total: review.to - review.from + 1,
                })}
            </Text>
            <View style={styles.actions}>
              <Pressable
                testID="hifz-show-again"
                accessibilityRole="button"
                onPress={() => sitting.setReciting(false)}
                style={({ pressed }) => [styles.primary, { backgroundColor: HIFZ_COLOR }, pressed && styles.pressed]}>
                <Text style={styles.primaryText} numberOfLines={1}>
                  {t('hifz.showAgain', 'Show the text')}
                </Text>
              </Pressable>
              {listen.available ? (
                <ReciteMicButton
                  active={listen.active}
                  level={listen.snap?.level ?? 0}
                  onPress={() => (listen.active ? listen.stop() : void listen.start())}
                />
              ) : null}
              <ReciteNoticeButton snap={listen.snap} ink={ink} />
              {listen.active ? (
                <Pressable
                  testID="hifz-page-hold"
                  accessibilityRole="button"
                  accessibilityLabel={t('recite.holdToSeeA11y', 'Hold to see the page. The ayah you are on counts as missed.')}
                  onPressIn={() => sitting.hold(true)}
                  onPressOut={() => sitting.hold(false)}
                  style={({ pressed }) => [styles.outline, { borderColor: ink }, pressed && styles.pressed]}>
                  <Text style={[styles.outlineText, { color: ink }]} numberOfLines={1}>
                    {t('recite.holdToSee', 'Hold to see')}
                  </Text>
                </Pressable>
              ) : null}
              {review.practice ? (
                <Pressable
                  testID="hifz-count-practice"
                  accessibilityRole="button"
                  accessibilityLabel={t('hifz.countIt', 'Count it as recited')}
                  onPress={() => sitting.setGrading(true)}
                  style={({ pressed }) => [styles.outline, { borderColor: ink }, pressed && styles.pressed]}>
                  <Text style={[styles.outlineText, { color: ink }]} numberOfLines={1}>
                    {t('hifz.countItShort', 'Count it')}
                  </Text>
                </Pressable>
              ) : null}
              <View style={styles.spring} />
              <Pressable
                testID="hifz-review-leave"
                accessibilityRole="button"
                accessibilityLabel={leaveLabel}
                hitSlop={8}
                onPress={() => (review.practice ? sitting.afterSitting() : sitting.setGrading(true))}
                style={({ pressed }) => [styles.leave, pressed && styles.pressed]}>
                <Text style={[styles.leaveText, { color: ink }]} numberOfLines={1}>
                  {leaveLabel}
                </Text>
              </Pressable>
            </View>
          </View>
        )}
      </View>
      {listen.available ? <ReciteFirstSheet visible={listen.firstSheet} onClose={() => listen.setFirstSheet(false)} /> : null}
      <ChoiceSheet
        visible={sitting.grading}
        onClose={() => sitting.setGrading(false)}
        title={t('hifz.gradeTitle', { defaultValue: 'How did {{name}} go?', name })}
        choices={sitting.choices}
      />
    </>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    start: 0,
    end: 0,
    bottom: 0,
    paddingTop: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  text: { flex: 1, minWidth: 0 },
  title: { fontSize: TYPE.callout.fontSize, fontWeight: '500' },
  sub: { fontSize: TYPE.footnote.fontSize, marginTop: 1 },
  actions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: SPACING.sm, marginTop: SPACING.sm },
  spring: { flex: 1 },
  primary: { paddingHorizontal: SPACING.lg, paddingVertical: SPACING.sm, borderRadius: RADIUS.full },
  primaryText: { color: '#fff', fontSize: TYPE.callout.fontSize, fontWeight: '600' }, // tokens-ok-line: text on HIFZ_COLOR, as the cards' bar
  outline: {
    minHeight: 44,
    borderRadius: RADIUS.full,
    borderWidth: StyleSheet.hairlineWidth * 2,
    paddingHorizontal: SPACING.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineText: { fontSize: TYPE.footnote.fontSize, fontWeight: '600' },
  leave: { minHeight: 44, justifyContent: 'center', paddingHorizontal: SPACING.xs },
  leaveText: { fontSize: TYPE.footnote.fontSize, fontWeight: '600' },
  pressed: { opacity: 0.7 },
});
