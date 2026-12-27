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
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ChoiceSheet } from '../../components/ui/ChoiceSheet';
import type { RootStackParamList } from '../../navigation/types';
import { reciteAll, suggestedGrade, useHifzGradeChoices } from '../../screens/quran/HifzEntry';
import { CheckIcon, CountIcon, EyeIcon } from '../../theme/icons';
import { MicIcon, PlayIcon, ReaderIcon } from '../audio/PlaybackIcons';
import { ayahIndexOf } from '../ayahIndex';
import { HIFZ_COLOR, hifzInk, portionSpan } from '../hifz';
import { hifzAyahsName, hifzSurahName } from '../hifzLabels';
import { getQuranState, useQuranHifz } from '../quranState';
import { addRunSitting, joinSittings, keepUnconfirmed, runSittings, takeRunSittings } from './hifzSittings';
import { appReciteSession } from './nativeEngine';
import { setPageReviewHold } from './pageReviewHold';
import { BarButton, BarWords, RailLine, useBarLook, usePageBar } from './pageBar';
import { ReciteFirstSheet, useReciteLine, useReviewRecite } from './useReviewRecite';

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
  // as the cards' review does (tools/compiler-impure.ts).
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
        const [s, a = NaN] = key.split(':').map(Number);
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

type Sitting = ReturnType<typeof useMushafReview>;

/** The review's bar, in the page slider's strip (pageBar.tsx); its grade sheet and the model's first sheet. */
export function MushafReviewBar(props: { sitting: Sitting; surah: number }) {
  const { t, i18n } = useTranslation();
  const { sitting, surah } = props;
  const { review, listen } = sitting;
  const name = review ? hifzAyahsName(surah, review.from, review.to, t, i18n.language) : '';
  usePageBar(
    !review ? null : sitting.reciting ? <Reciting sitting={sitting} review={review} name={name} /> : <ReadingOver sitting={sitting} name={name} />,
    'listening',
    // Reading over is an instruction and one word to press: it stays as it is.
    review && sitting.reciting
      ? { rail: <ReviewButtons sitting={sitting} review={review} />, say: saysMore(listen) ? <ReviewSays sitting={sitting} /> : null, tall: true }
      : null,
  );
  if (!review) return null;
  return (
    <>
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

/** The page open, to read over; then "Hide and recite". */
function ReadingOver({ sitting, name }: { sitting: Sitting; name: string }) {
  const { t } = useTranslation();
  const { listen } = sitting;
  const { dark } = useBarLook();
  const word = t('hifz.startReciting', 'Hide and recite');
  return (
    <>
      <BarWords testID="hifz-page-review-bar" message={t('hifz.preparing', { defaultValue: 'Read {{name}} over', name })} />
      {listen.available && listen.resumeAt != null ? (
        <BarButton
          testID="hifz-continue-reciting"
          label={t('recite.continueFromAyah', { defaultValue: 'Continue from ayah {{ayah}}', ayah: listen.resumeAt })}
          icon={p => <PlayIcon {...p} />}
          tint={hifzInk(dark)}
          onPress={sitting.carryOn}
        />
      ) : null}
      <BarButton testID="hifz-start-reciting" label={word} word={word} on tint={HIFZ_COLOR} onTint={ON_HIFZ} onPress={sitting.hide} />
    </>
  );
}

/** It is asked whether the reader is still reciting. */
const asksStill = (listen: Sitting['listen']) => listen.active && listen.snap?.stillReciting === true;
/** Something other than how far it is: while it goes well there is nothing. */
const saysMore = (listen: Sitting['listen']) => {
  const { snap } = listen;
  if (!snap) return false;
  if (snap.reason || snap.silentInput) return true;
  if (snap.phase === 'preparing' || snap.phase === 'paused' || snap.phase === 'finding') return true;
  return snap.phase === 'listening' && (Boolean(snap.stuck) || Boolean(snap.stepAside) || asksStill(listen));
};

function Reciting({ sitting, review, name }: { sitting: Sitting; review: PageReview; name: string }) {
  const { small } = useBarLook();
  const { listen } = sitting;
  const line = useReciteLine(listen.snap);
  return (
    <>
      <BarWords
        testID="hifz-page-review-bar"
        title={small ? undefined : name}
        sub={`${sitting.marks.size} / ${review.to - review.from + 1}`}
        message={saysMore(listen) ? line : null}
      />
      {asksStill(listen) ? <StillYes /> : null}
      <ReviewButtons sitting={sitting} review={review} />
    </>
  );
}

function StillYes() {
  const { t } = useTranslation();
  const yes = t('recite.stillYes', 'Yes');
  return <BarButton testID="recite-still-yes" label={yes} word={yes} on tint={HIFZ_COLOR} onTint={ON_HIFZ} onPress={() => appReciteSession()?.touch()} />;
}

/** The review's words, over the foot of the page while its buttons are in the margin. */
function ReviewSays({ sitting }: { sitting: Sitting }) {
  const line = useReciteLine(sitting.listen.snap);
  if (!line) return null;
  return (
    <>
      <BarWords testID="hifz-page-review-bar" message={line} />
      {asksStill(sitting.listen) ? <StillYes /> : null}
    </>
  );
}

/** The review's buttons: in the bar, or one under another in the margin, with how far it is over them. */
function ReviewButtons({ sitting, review }: { sitting: Sitting; review: PageReview }) {
  const { t, i18n } = useTranslation();
  const { dark, rail } = useBarLook();
  const { listen } = sitting;
  const snap = listen.snap;
  const hifz = useQuranHifz();
  const next = review.rest?.length ? hifz?.portions.find(x => x.id === review.rest![0]) : undefined;
  const nextName = next ? hifzSurahName(portionSpan(next).surah, i18n.language) : null;
  const leaveLabel = !nextName
    ? t('hifz.reviewDone', 'Done')
    : review.practice
      ? t('hifz.skipTo', { defaultValue: 'On to {{name}} ›', name: nextName })
      : t('hifz.doneThen', { defaultValue: 'Done, then {{name}} ›', name: nextName });
  const tint = hifzInk(dark);
  return (
    <>
      {rail ? <RailLine testID="hifz-page-count" text={`${sitting.marks.size}/${review.to - review.from + 1}`} /> : null}
      <BarButton testID="hifz-show-again" label={t('hifz.showAgain', 'Show the text')} icon={p => <ReaderIcon {...p} />} tint={tint} onPress={() => sitting.setReciting(false)} />
      {listen.active && !asksStill(listen) ? (
        <BarButton
          testID="hifz-page-hold"
          label={t('recite.holdToSeeA11y', 'Hold to see the page. The ayah you are on counts as missed.')}
          icon={p => <EyeIcon {...p} />}
          tint={tint}
          onPressIn={() => sitting.hold(true)}
          onPressOut={() => sitting.hold(false)}
        />
      ) : null}
      {listen.available ? (
        <BarButton
          testID="hifz-recite-mic"
          label={listen.active ? t('recite.micOff', 'Stop listening') : t('recite.micOn', 'Listen while I recite')}
          icon={p => (
            <>
              <MicIcon {...p} filled={listen.active} />
              {listen.active ? <View style={[styles.level, { backgroundColor: p.color, transform: [{ scaleX: 0.3 + 0.7 * Math.min(1, snap?.level ?? 0) }] }]} /> : null}
            </>
          )}
          on={listen.active}
          toggles
          tint={listen.active ? HIFZ_COLOR : tint}
          onTint={ON_HIFZ}
          onPress={() => (listen.active ? listen.stop() : void listen.start())}
        />
      ) : null}
      {review.practice ? (
        <BarButton testID="hifz-count-practice" label={t('hifz.countIt', 'Count it as recited')} icon={p => <CountIcon {...p} />} tint={tint} onPress={() => sitting.setGrading(true)} />
      ) : null}
      <BarButton
        testID="hifz-review-leave"
        label={leaveLabel}
        icon={p => <CheckIcon {...p} />}
        tint={tint}
        onPress={() => (review.practice ? sitting.afterSitting() : sitting.setGrading(true))}
      />
    </>
  );
}

const ON_HIFZ = '#fff'; // tokens-ok-line: a mark on HIFZ_COLOR, as the cards' bar

const styles = StyleSheet.create({
  level: { position: 'absolute', bottom: 2, width: 16, height: 2, borderRadius: 1 },
});
