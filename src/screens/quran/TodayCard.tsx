/**
 * What today asks for, in one card at the head of the Qur'an tab: the
 * khatmah's portion and the revision of what is by heart, a row each, in
 * that order whichever of the two there is.
 *
 * With both done, one line that opens: a day finished takes less room, not
 * more. With neither begun there is no card; they are begun from
 * `StartButtons`, further down.
 */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppPalette } from '../../hooks/useAppPalette';
import { useRenderClock } from '../../hooks/useRenderClock';
import type { KhatmahTarget } from '../../quran/khatmahTarget';
import type { QuranCardKhatmah } from '../../quran/quranCardState';
import { cardEdgeStyle } from '../../theme/chrome';
import { CheckIcon, ChevronIcon } from '../../theme/icons';
import { RADIUS } from '../../theme/tokens';
import { TYPE } from '../../theme/typography';
import { DayRow } from './DayRow';
import { HifzEntry, useDrillOffer, useHifzDay } from './HifzEntry';
import { KhatmahCard } from './KhatmahCard';

export function TodayCard({
  khatmah,
  onOpenKhatmah,
}: {
  khatmah: QuranCardKhatmah | null;
  onOpenKhatmah: (target: KhatmahTarget) => void;
}) {
  const clock = useRenderClock();
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const hifz = useHifzDay(clock);
  const drill = useDrillOffer();
  const [open, setOpen] = useState(false);
  if (!khatmah && !hifz && !drill) return null;

  // Pages skipped behind the reader keep the day open: the row says so.
  const allDone = khatmah != null && khatmah.done && !khatmah.gap && hifz != null && hifz.runs.length === 0 && !drill;
  const title = t('quran.todayAllDone', 'Done for today');
  // What is still to come, since what is done is said.
  const sub = allDone
    ? `${t('home.khatmahDaysToGo', { defaultValue: '{{count}} days to go', count: khatmah.daysToGo })} · ${hifz.then}`
    : '';
  return (
    <View style={[styles.card, { backgroundColor: palette.card, ...cardEdgeStyle(palette) }]}>
      {allDone ? (
        <DayRow
          icon={<CheckIcon color={palette.accentSolid} size={18} />}
          title={title}
          sub={open ? null : sub}
          label={`${title} · ${sub}`}
          expanded={open}
          onPress={() => setOpen(o => !o)}>
          <View style={styles.chevron}><ChevronIcon to={open ? 'up' : 'down'} size={12} color={palette.muted} /></View>
        </DayRow>
      ) : null}
      {allDone && !open ? null : (
        <>
          {khatmah ? <KhatmahCard door={khatmah} onOpen={onOpenKhatmah} divided={allDone} /> : null}
          <HifzEntry divided={khatmah != null} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: RADIUS.md },
  chevron: { width: 36, textAlign: 'center', fontSize: TYPE.callout.fontSize, fontWeight: '500' },
});
