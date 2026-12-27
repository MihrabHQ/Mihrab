import type { QuranState } from '../../quran/quranTypes';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../navigation/types';
import { useState } from 'react';
import { portionSpan } from '../../quran/hifz';
import { useHifzGradeChoices, reciteAll, suggestedGrade } from './HifzEntry';
import { ayahIndexOf } from '../../quran/ayahIndex';
import { takeRunSittings, joinSittings, runSittings } from '../../quran/recite/hifzSittings';
import type { Props } from './TranslationSurahScreen';

/** The end of a review: how it went, and what that does to the plan. */
export function useReviewGrade({
  sittingSettled,
  hifzReview,
  quran,
  navigation,
  marks,
  surahNumber,
}: {
  sittingSettled: React.RefObject<boolean>;
  hifzReview: Props['hifzReview'];
  quran: QuranState;
  navigation: NativeStackNavigationProp<RootStackParamList>;
  marks: ReadonlyMap<number, "missed" | "knew">;
  surahNumber: number;
}) {
  // Left as written, as the screen it was part of is (babel.reactCompiler.js).
  'use no memo';
  /** Settled: graded, or carried on to the run's next surah — nothing to keep on leaving. */
  const settleSitting = () => {
    sittingSettled.current = true;
  };
  /** The review's grade sheet, open once the reader says they are done. */
  const [reviewGrading, setReviewGrading] = useState(false);
  /**
   * After a sitting: on to the run's next surah, if it has one — the same
   * screen in place of this one, so a juz' is one sitting and Back still
   * leads out — and otherwise back where the reader came from.
   */
  const afterSitting = () => {
    const rest = hifzReview?.rest ?? [];
    const next = rest.length > 0 ? quran.hifz?.portions.find(p => p.id === rest[0]) : undefined;
    if (next) {
      const span = portionSpan(next);
      navigation.replace('QuranSurah', {
        surahNumber: span.surah,
        scrollToAyah: span.from,
        hifzReview: next.id,
        ...(rest.length > 1 ? { hifzReviewIds: rest } : {}),
        ...(hifzReview?.practice ? { hifzPractice: true } : {}),
        ...(hifzReview?.day ? { hifzDay: true } : {}),
      });
      return;
    }
    if (navigation.canGoBack()) navigation.goBack();
  };
  const marksMissed = [...marks].filter(([, m]) => m === 'missed').length;
  const reviewChoices = useHifzGradeChoices(
    grade => {
      if (hifzReview) {
        // What the sitting marked, as the schedule keeps it; nothing when
        // it marked no ayah either way.
        const missedNow =
          marks.size > 0
            ? [...marks].filter(([, m]) => m === 'missed').map(([a]) => ayahIndexOf(surahNumber, a))
            : undefined;
        // The run's earlier surahs, heard to their ends, are graded with this one.
        const earlier = takeRunSittings();
        if (earlier.length > 0) {
          const all = joinSittings([
            ...earlier,
            { ids: hifzReview.ids ?? [hifzReview.id], missed: missedNow ?? [], checked: marks.size },
          ]);
          reciteAll(all.ids, grade, all.missed);
        } else {
          reciteAll(hifzReview.ids ?? [hifzReview.id], grade, missedNow);
        }
      }
      settleSitting();
      setReviewGrading(false);
      afterSitting();
    },
    hifzReview ? quran.hifz?.portions.find(p => p.id === hifzReview.id) : null,
    suggestedGrade(
      marksMissed + runSittings().reduce((n, r) => n + r.missed.length, 0),
      marks.size + runSittings().reduce((n, r) => n + r.checked, 0),
    ),
  );
  return { settleSitting, reviewGrading, setReviewGrading, afterSitting, reviewChoices };
}
