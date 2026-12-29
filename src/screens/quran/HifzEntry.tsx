/**
 * Hifz in the Qur'an tab's Today card (#121): the portions to revise today,
 * a row each. The row opens the portion to be recited from memory; its ✓
 * means "recited, it went fine" (a long press asks how it went instead).
 * Under them a line with the count, which opens the Hifz page. Before
 * anything is by heart there is nothing here: `StartButtons` leads to the
 * page.
 *
 * Reads the Qur'an blob (`QuranState.hifz`) through the same store the
 * khatmah does, so a recitation marked on another device arrives here with
 * the next sync.
 */
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { useAppPalette } from '../../hooks/useAppPalette';
import type { RootStackParamList } from '../../navigation/types';
import { ChoiceSheet } from '../../components/ui/ChoiceSheet';
import { ayahIndexOf } from '../../quran/ayahIndex';
import { clearDrillOffer, useLastDrill } from '../../quran/hifzDrill';
import {
  capOf,
  dayOf,
  EMPTY_HIFZ,
  ensureLaid,
  HIFZ_COLOR,
  hifzInk,
  neededHelpLast,
  nextInterval,
  hifzStock,
  markRange,
  portionAt,
  portionSpan,
  recitedToday,
  reviewPortion as recordReview,
  runsOf,
  todaysRevision,
  type HifzGrade,
  type HifzPortion,
  type HifzRun,
} from '../../quran/hifz';
import { hifzAyahsName, hifzDueLabel, hifzRunName, hifzRunSoonest, hifzStockLine } from '../../quran/hifzLabels';
import { updateHifz, useQuranHifz } from '../../quran/quranState';
import { ChevronIcon, HifzIcon } from '../../theme/icons';
import { RADIUS, SPACING } from '../../theme/tokens';
import { TYPE } from '../../theme/typography';
import { useRenderClock } from '../../hooks/useRenderClock';
import { DayRow, DayTick } from './DayRow';

/**
 * The three grades as sheet choices; shared with the Hifz page and the
 * review. Each says what it will do to the portion — "Next in 7 days",
 * "Again tomorrow" — so a grade is a choice about the schedule, not a
 * mood.
 */
export function useHifzGradeChoices(
  onGrade: (grade: HifzGrade) => void,
  portion?: HifzPortion | null,
  /** The grade the sitting's own marks point to, if it had any: offered first. */
  suggested?: HifzGrade | null,
) {
  const { t } = useTranslation();
  const hifz = useQuranHifz();
  const cap = capOf(hifz ?? EMPTY_HIFZ);
  const after = (grade: HifzGrade) => {
    if (!portion) return undefined;
    const days = nextInterval(portion.interval, grade, cap, neededHelpLast(portion));
    const when =
      days <= 1 ? t('hifz.nextTomorrow', 'Again tomorrow') : t('hifz.nextIn', { defaultValue: 'Next in {{count}} days', count: days });
    return grade === suggested ? `${t('hifz.suggested', 'Suggested')} · ${when}` : when;
  };
  const choices = [
    { id: 'fluent', title: t('hifz.gradeFluent', 'Fluent'), subtitle: after('fluent'), onPress: () => onGrade('fluent') },
    { id: 'fine', title: t('hifz.gradeFine', 'Fine'), subtitle: after('fine'), onPress: () => onGrade('fine') },
    { id: 'again', title: t('hifz.gradeAgain', 'Needed help'), subtitle: after('again'), onPress: () => onGrade('again') },
  ];
  return suggested ? [...choices].sort((a, b) => Number(b.id === suggested) - Number(a.id === suggested)) : choices;
}

/**
 * The grade a sitting's marks point to: nothing missed is at least fine;
 * up to one ayah in ten missed is still fine; more needed help. Null when
 * the sitting marked nothing — then there is nothing to go by.
 */
export function suggestedGrade(missed: number, checked: number): HifzGrade | null {
  if (checked <= 0) return null;
  return missed / checked > 0.1 ? 'again' : 'fine';
}

/**
 * Open a portion in the reader to recite it from memory: its ayahs hidden
 * until checked, and a Done that asks how it went (#121).
 */
export function reviewPortion(
  navigation: NativeStackNavigationProp<RootStackParamList>,
  p: HifzPortion,
) {
  reviewPortions(navigation, [p]);
}

/**
 * Open a RUN — portions that follow one another — as one sitting: the
 * reader takes the ones in the first surah together and goes on to the
 * next surah's when they are graded. `practice` (before its day) records
 * nothing.
 */
export function reviewPortions(
  navigation: NativeStackNavigationProp<RootStackParamList>,
  portions: readonly HifzPortion[],
  practice = false,
) {
  const first = portions[0];
  if (!first) return;
  const span = portionSpan(first);
  navigation.navigate('QuranSurah', {
    surahNumber: span.surah,
    scrollToAyah: span.from,
    hifzReview: first.id,
    ...(portions.length > 1 ? { hifzReviewIds: portions.map(p => p.id) } : {}),
    ...(practice ? { hifzPractice: true } : {}),
  });
}

/** Record a recitation of `id` with `grade`, dated now. */
export function recite(id: string, grade: HifzGrade) {
  reciteAll([id], grade);
}

/**
 * Record a sitting: every portion of it recited now. With `missed` (the
 * ayahs the sitting marked, as absolute indices; empty when it marked
 * some and missed none), each portion remembers its own — and when the
 * sitting needed help, only the pages that had a miss are sent back: a
 * juz' is not relearned for one page of it.
 */
export function reciteAll(ids: readonly string[], grade: HifzGrade, missed?: readonly number[]) {
  const now = Date.now();
  updateHifz(prev =>
    ids.reduce((s, id, k) => {
      const p = s.portions.find(x => x.id === id);
      if (!p) return s;
      const mine = missed?.filter(i => i >= p.start && i <= p.end);
      const own: HifzGrade = grade === 'again' && ids.length > 1 && mine && mine.length === 0 ? 'fine' : grade;
      return recordReview(s, id, own, dayOf(now), now + k, mine);
    }, prev),
  );
}

/** The stock put in the muṣḥaf's order, once (`ensureLaid`), wherever Hifz is first seen after the update. */
export function useHifzLaid() {
  const hifz = useQuranHifz();
  const pending = hifz != null && (hifz.laid ?? 0) < 1 && hifz.portions.length > 0;
  useEffect(() => {
    if (!pending) return;
    const now = Date.now();
    updateHifz(prev => ensureLaid(prev, dayOf(now), now));
  }, [pending]);
}

/** The drill that just finished, while its range is still not marked. */
export function useDrillOffer() {
  const drill = useLastDrill();
  const hifz = useQuranHifz();
  // Marked meanwhile, by the sheet or the grid: nothing left to offer.
  const kept =
    drill != null &&
    hifz != null &&
    portionAt(hifz, drill.surah, drill.from) != null &&
    portionAt(hifz, drill.surah, drill.to) != null;
  return kept ? null : drill;
}

/** The day's revision, or null with nothing by heart: what is to recite, and the line that says how it stands. */
export function useHifzDay(clock: number) {
  const { t } = useTranslation();
  const hifz = useQuranHifz() ?? EMPTY_HIFZ;
  if (hifz.portions.length === 0) return null;
  const today = dayOf(clock);
  const revision = todaysRevision(hifz, today);
  // Rows are runs: what follows on in the muṣḥaf is one stretch, one row.
  const runs = runsOf(revision.shown);
  const waiting = new Set(revision.shown.map(p => p.id));
  const more = runsOf(revision.due.filter(p => !waiting.has(p.id))).length;
  const done = runsOf(recitedToday(hifz, today)).length;
  const says = hifz.pausedAt
    ? t('hifz.pausedShort', 'Paused')
    : runs.length === 0
      ? done > 0
        ? t('hifz.allDone', "Today's revision done")
        : t('hifz.nothingDue', 'Nothing to revise today')
      : t('hifz.doneOf', { defaultValue: '{{done}} of {{total}} recited', done, total: done + runs.length });
  const then =
    more > 0
      ? t('hifz.more', { defaultValue: '{{count}} more tomorrow', count: more })
      : hifzStockLine(hifzStock(hifz), t);
  return { today, runs, says, then };
}

/**
 * The drill that just finished, as a row: its range, and Mark — the one
 * step from learning a range to keeping it (#121).
 */
function DrillOffer({ divided }: { divided: boolean }) {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — hifzSurahName() (i18n.language  [src/i18n/index.ts)
  // (tools/compiler-impure.ts; babel.reactCompiler.js has why that matters).
  'use no memo';
  const { t, i18n } = useTranslation();
  const { palette } = useAppPalette();
  const drill = useDrillOffer();
  if (!drill) return null;
  const range = hifzAyahsName(drill.surah, drill.from, drill.to, t, i18n.language);
  const label = t('hifz.drilled', { defaultValue: 'Drilled {{range}} — memorised', range });
  return (
    <View style={[styles.offer, divided ? [styles.divided, { borderTopColor: palette.border }] : null]}>
      <Text style={[styles.sub, styles.offerText, { color: palette.muted }]} numberOfLines={2}>
        {label}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label} — ${t('hifz.sheetMark', 'Mark')}`}
        hitSlop={8}
        onPress={() => {
          const now = Date.now();
          updateHifz(prev =>
            markRange(
              prev,
              ayahIndexOf(drill.surah, drill.from),
              ayahIndexOf(drill.surah, drill.to),
              dayOf(now),
              now,
            ),
          );
          clearDrillOffer();
        }}
        style={({ pressed }) => [styles.markChip, { backgroundColor: HIFZ_COLOR }, pressed && styles.pressed]}>
        <Text style={styles.markChipText}>{t('hifz.sheetMark', 'Mark')}</Text>
      </Pressable>
    </View>
  );
}

export function HifzEntry({ divided = false }: { /** Something is above it in the card. */ divided?: boolean }) {
  // The time as of this render, as a value the React Compiler sees change
  // (hooks/useRenderClock.ts): the clock read here directly is kept stale.
  const clock = useRenderClock();
  const { t, i18n } = useTranslation();
  const { palette } = useAppPalette();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const day = useHifzDay(clock);
  const ink = hifzInk(Boolean(palette.isDark));
  const [grading, setGrading] = useState<HifzRun | null>(null);
  const gradeChoices = useHifzGradeChoices(grade => {
    if (grading) reciteAll(grading.portions.map(p => p.id), grade);
    setGrading(null);
  }, grading?.portions[0]);
  useHifzLaid();
  if (!day) return <DrillOffer divided={divided} />;

  const { runs, today, says, then } = day;
  const revise = t('hifz.today', 'Revise today');
  const icon = <HifzIcon color={HIFZ_COLOR} size={18} />;
  const wash = `${HIFZ_COLOR}26`;
  const openPage = () => navigation.navigate('Hifz');
  return (
    <>
      {runs.map((run, i) => {
        const name = hifzRunName(run, t, i18n.language);
        const soonest = hifzRunSoonest(run);
        return (
          <DayRow
            key={run.portions[0]?.id}
            icon={i === 0 ? icon : undefined}
            wash={wash}
            title={name}
            // Due today is what the row says already; overdue is worth adding.
            sub={soonest.due < today ? `${revise} · ${hifzDueLabel(soonest, today, t)}` : revise}
            label={`${name} — ${t('hifz.reciteFromMemory', 'Recite from memory')}`}
            onPress={() => reviewPortions(navigation, run.portions)}
            divided={divided || i > 0}>
            <DayTick
              ink={ink}
              label={t('hifz.recitedA11y', { defaultValue: 'Recited {{name}}', name })}
              hint={t('hifz.gradeTitle', { defaultValue: 'How did {{name}} go?', name })}
              onPress={() => reciteAll(run.portions.map(p => p.id), 'fine')}
              onLongPress={() => setGrading(run)}
            />
          </DayRow>
        );
      })}
      {runs.length === 0 ? (
        <DayRow icon={icon} wash={wash} title={says} sub={then} label={`${says} · ${then}`} onPress={openPage} divided={divided} />
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t('hifz.door', 'Hifz')} — ${says}`}
          hitSlop={{ bottom: 8 }}
          onPress={openPage}
          style={({ pressed }) => [styles.foot, pressed && styles.pressed]}>
          <Text style={[styles.sub, { color: palette.muted }]} numberOfLines={2}>
            {`${says} · ${then} `}
            <ChevronIcon size={13} color={palette.accentSolid} />
          </Text>
        </Pressable>
      )}
      <DrillOffer divided />
      <ChoiceSheet
        visible={grading !== null}
        onClose={() => setGrading(null)}
        title={t('hifz.gradeTitle', {
          defaultValue: 'How did {{name}} go?',
          name: grading ? hifzRunName(grading, t, i18n.language) : '',
        })}
        choices={gradeChoices}
      />
    </>
  );
}

const styles = StyleSheet.create({
  markChip: { paddingHorizontal: SPACING.md, paddingVertical: SPACING.xs, borderRadius: RADIUS.full },
  markChipText: { color: '#fff', fontSize: TYPE.footnote.fontSize, fontWeight: '600' },
  sub: { fontSize: TYPE.footnote.fontSize },
  offer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    paddingHorizontal: SPACING.md,
  },
  divided: { borderTopWidth: StyleSheet.hairlineWidth },
  offerText: { flex: 1, minWidth: 0 },
  // Under the rows' text, past their icon.
  foot: { paddingStart: SPACING.md + 36 + SPACING.md, paddingEnd: SPACING.md, paddingBottom: SPACING.md },
  pressed: { opacity: 0.6 },
});
