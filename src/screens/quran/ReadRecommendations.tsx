/**
 * What of the hifz to practise before it is due, then what to read now, as
 * cards of the Qur'an tab's shelf (`QuranShelf`), each one tap from open:
 *
 *   ♥ Practise before it's due   today's portions not yet done, then
 *   An-Naba                      tomorrow's and the day after's, four at
 *   Tomorrow                     most (`practiseAhead`)
 *
 *   ✦ Recommended now            what the sunnah attaches to the hour
 *   Al-Kahf                      (`readSuggestions`), with Al-Kahf and
 *   reason…                      Al-Mulk always there
 *
 * They were two headings above the surah list that opened and closed: a tap
 * to see what was in one, and two rows on the way to the list every time.
 *
 * A reading card opens the reader there; a practice card opens the portion
 * to recite from memory, its ayahs hidden, in the reader's practice mode —
 * which records nothing, so practising ahead never moves the schedule or
 * takes a place in today's revision.
 */
import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppPalette } from '../../hooks/useAppPalette';
import { todaysMaghrib } from '../../hijri/islamicDay';
import { SparkIcon } from '../../quran/audio/PlaybackIcons';
import type { ListenSuggestion } from '../../quran/audio/listenSuggestions';
import { dayOf, EMPTY_HIFZ, hifzInk, isWeak, practiseAhead, runsOf, type HifzRun } from '../../quran/hifz';
import { hifzDueLabel, hifzRunName, hifzRunSoonest, hifzSurahName } from '../../quran/hifzLabels';
import { useQuranHifz } from '../../quran/quranState';
import { readSuggestions } from '../../quran/readSuggestions';
import { HifzIcon } from '../../theme/icons';
import { useRenderClock } from '../../hooks/useRenderClock';
import { ShelfTile } from './ShelfTile';

type Props = {
  /** A card's. */
  width: number;
  /** Share out what is left of a line. */
  grow?: boolean;
  /** Open the reader at a surah and ayah. */
  onRead: (surah: number, ayah: number) => void;
  /** Open a run of hifz portions to practise from memory. */
  onPractise: (run: HifzRun) => void;
};

function ReadRecommendationsImpl({ width, grow, onRead, onPractise }: Props) {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — todaysMaghrib() (published); hifzSurahName() (i18n.language  [src/i18n/index.ts)
  // (tools/compiler-impure.ts; babel.reactCompiler.js has why that matters).
  'use no memo';
  // The time as of this render, as a value the React Compiler sees change
  // (hooks/useRenderClock.ts): the clock read here directly is kept stale.
  const clock = useRenderClock();
  const { t, i18n } = useTranslation();
  const { palette } = useAppPalette();
  const quranHifz = useQuranHifz();
  const hifz = quranHifz ?? EMPTY_HIFZ;
  // Worked out when the header is drawn — arriving on the tab, which is
  // when the hour matters.
  const now = new Date(clock);
  const suggestions = readSuggestions(now, todaysMaghrib());
  const today = dayOf(now.getTime());
  // Cards are runs: what follows on in the muṣḥaf is practised as one stretch.
  // …of one day: tomorrow's share and the day after's are two cards even
  // when the one leads into the other, as they are two rows on the Hifz page.
  const ahead = practiseAhead(hifz, today);
  const practise = [...new Set(ahead.map(p => p.due))].flatMap(day => runsOf(ahead.filter(p => p.due === day)));
  const ink = hifzInk(Boolean(palette.isDark));
  const titleOf = (s: ListenSuggestion) => (s.titleKey ? t(s.titleKey, s.titleDefault ?? '') : hifzSurahName(s.surah, i18n.language));

  const reading = t('quran.listenAgain.suggested', 'Recommended now');
  const practising = t('hifz.practiseAhead', "Practise before it's due");
  return (
    <>
      {practise.map(run => {
        const due = hifzDueLabel(hifzRunSoonest(run), today, t);
        const sub = run.portions.some(isWeak) ? `${due} · ${t('hifz.neededHelpLast', 'needed help last time')}` : due;
        const title = hifzRunName(run, t, i18n.language);
        const id = run.portions[0]?.id ?? '';
        return (
          <ShelfTile
            key={id}
            testID={`practise-${id}`}
            width={width}
            grow={grow}
            icon={<HifzIcon color={ink} size={12} />}
            kicker={practising}
            title={title}
            text={sub}
            label={`${practising}: ${title} — ${sub}`}
            onPress={() => onPractise(run)}
          />
        );
      })}
      {suggestions.map(s => {
        const title = titleOf(s);
        const reason = t(s.reasonKey, s.reasonDefault);
        return (
          <ShelfTile
            key={s.id}
            testID={`read-now-${s.id}`}
            width={width}
            grow={grow}
            icon={<SparkIcon color={String(palette.accentSolid)} size={11} />}
            kicker={reading}
            title={title}
            text={reason}
            label={`${reading}: ${title} — ${reason}`}
            onPress={() => onRead(s.surah, s.ayah)}
          />
        );
      })}
    </>
  );
}

export const ReadRecommendations = memo(ReadRecommendationsImpl);
