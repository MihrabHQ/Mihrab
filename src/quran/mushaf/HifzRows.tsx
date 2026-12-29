/**
 * MEMORISING, on the ayah's sheet: one row that says whether this ayah is
 * known by heart, and opens what can be marked from here.
 *
 * It was up to seven rows of one weight among the bookmark, the markers and
 * Play, on every ayah, for a reader who may never memorise. What is already
 * waiting for an answer is shown without a tap: a range just picked on the
 * page, and the drill that just finished.
 */
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { StackActions, type NavigationProp } from '@react-navigation/native';
import { useAppPalette } from '../../hooks/useAppPalette';
import { useRenderClock } from '../../hooks/useRenderClock';
import type { RootStackParamList } from '../../navigation/types';
import { ChevronIcon, HifzIcon } from '../../theme/icons';
import { startRangePick } from '../audio/rangePick';
import type { AyahRange } from '../audio/RecitationControls';
import { ayahCount, ayahIndexOf } from '../ayahIndex';
import {
  dayOf,
  HIFZ_COLOR,
  hifzInk,
  markRange,
  markSurah,
  markUpTo,
  portionAt,
  rangeEndingAt,
  unmarkFrom,
} from '../hifz';
import { clearDrillOffer, useLastDrill } from '../hifzDrill';
import { hifzAyahsName, hifzDueLabel, hifzPortionName } from '../hifzLabels';
import { updateHifz, useQuranState } from '../quranState';
import { PinFace, styles } from './ayahActionSheetParts';

type Props = {
  surah: number;
  ayah: number;
  /** A range picked on the page to be marked as memorised (#157). */
  picked: AyahRange | null;
  onPickDone: () => void;
  onMemorise?: (surah: number, ayah: number) => void;
  onClose: () => void;
  navigation: Pick<NavigationProp<RootStackParamList>, 'dispatch'> | undefined;
};

export function HifzRows({ surah, ayah, picked, onPickDone, onMemorise, onClose, navigation }: Props) {
  const { t, i18n } = useTranslation();
  const { palette } = useAppPalette();
  const { hifz } = useQuranState();
  const today = dayOf(useRenderClock());
  const drill = useLastDrill();
  const [open, setOpen] = useState(false);

  // The portion this ayah sits in, if it is known by heart (#121).
  const here = hifz ? portionAt(hifz, surah, ayah) : undefined;
  const hereLabel = here
    ? t('hifz.sheetKnown', {
        defaultValue: 'By heart · {{when}}',
        when: `${hifzPortionName(here, t, i18n.language)} · ${hifzDueLabel(here, today, t)}`,
      })
    : '';
  const drilled = !here && drill?.surah === surah ? drill : null;
  const now = () => Date.now();

  const row = (o: {
    label: string;
    action: string;
    onPress: () => void;
    testID?: string;
    hint?: string;
    strong?: boolean;
    active?: boolean;
  }) => (
    <Pressable
      key={o.label}
      testID={o.testID}
      accessibilityRole="button"
      accessibilityLabel={o.label}
      accessibilityHint={o.hint}
      accessibilityState={o.active ? { selected: true } : undefined}
      onPress={o.onPress}
      style={({ pressed }) => [
        styles.pinButton,
        { backgroundColor: `${HIFZ_COLOR}${o.strong || o.active ? '33' : '1F'}` },
        pressed && styles.pinPressed,
      ]}>
      <PinFace
        color={HIFZ_COLOR}
        ink={o.active ? hifzInk(Boolean(palette.isDark)) : undefined}
        icon="hifz"
        textColor={palette.text}
        active={o.active ?? false}
        label={o.label}
        action={o.action}
      />
    </Pressable>
  );

  return (
    <View>
      {picked
        ? row({
            testID: 'sheet-hifz-picked',
            strong: true,
            label: t('hifz.sheetPicked', {
              defaultValue: 'Memorised: {{range}}',
              range: hifzAyahsName(surah, picked.from, picked.to, t, i18n.language),
            }),
            action: t('hifz.sheetMark', 'Mark'),
            onPress: () => {
              updateHifz(prev =>
                markRange(prev, ayahIndexOf(surah, picked.from), ayahIndexOf(surah, picked.to), dayOf(now()), now()),
              );
              onPickDone();
            },
          })
        : null}
      {drilled
        ? row({
            label: t('hifz.drilled', {
              defaultValue: 'Drilled {{range}} — memorised',
              range: hifzAyahsName(drilled.surah, drilled.from, drilled.to, t, i18n.language),
            }),
            action: t('hifz.sheetMark', 'Mark'),
            onPress: () => {
              updateHifz(prev =>
                markRange(
                  prev,
                  ayahIndexOf(drilled.surah, drilled.from),
                  ayahIndexOf(drilled.surah, drilled.to),
                  dayOf(now()),
                  now(),
                ),
              );
              clearDrillOffer();
            },
          })
        : null}
      <Pressable
        testID="sheet-hifz"
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={hereLabel || t('hifz.sheetTitle')}
        onPress={() => setOpen(o => !o)}
        style={({ pressed }) => [
          styles.pinButton,
          { backgroundColor: `${HIFZ_COLOR}${here ? '33' : '1F'}` },
          pressed && styles.pinPressed,
        ]}>
        <View style={[styles.pinIcon, { backgroundColor: here ? HIFZ_COLOR : `${HIFZ_COLOR}33` }]}>
          <HifzIcon color={here ? '#fff' : HIFZ_COLOR} size={15} />
        </View>
        <Text style={[styles.pinLabel, { color: palette.text }]}>{hereLabel || t('hifz.sheetTitle')}</Text>
        <View style={styles.hifzFold}>
          <ChevronIcon to={open ? 'up' : 'down'} size={18} color={palette.muted} />
        </View>
      </Pressable>
      {open ? (
        <View>
          {here
            ? row({
                active: true,
                label: hereLabel,
                hint: t(
                  'hifz.sheetNotKnownHint',
                  'Takes this ayah and the rest of the portion out of what is by heart; what comes before it stays.',
                ),
                action: t('hifz.sheetNotKnown', 'Not by heart'),
                onPress: () => updateHifz(prev => unmarkFrom(prev, surah, ayah, now())),
              })
            : null}
          {here
            ? null
            : row({
                label: t('hifz.sheetSurah', 'I know this surah by heart'),
                action: t('hifz.sheetMark', 'Mark'),
                onPress: () => updateHifz(prev => markSurah(prev, surah, dayOf(now()), now(), 'known')),
              })}
          {/* The surah up to here is how a stretch still being learned is marked. */}
          {!here && ayah > 1 && ayah < ayahCount(surah)
            ? row({
                label: t('hifz.sheetUpTo', 'Memorised up to here'),
                action: t('hifz.sheetMark', 'Mark'),
                onPress: () => updateHifz(prev => markUpTo(prev, surah, ayah, dayOf(now()), now())),
              })
            : null}
          {!here && onMemorise
            ? row({
                testID: 'sheet-memorise',
                label: t('recite.memoriseFromHere', 'Memorise from here'),
                action: t('recite.memoriseStart', 'Start'),
                onPress: () => {
                  onMemorise(surah, ayah);
                  onClose();
                },
              })
            : null}
          {/* A stretch in the middle of the surah, by its two ends on the
              page: this ayah is one, the next one tapped is the other
              (rangePick.ts). Nobody has to know their passage runs from 23
              to 31. A surah is often memorised in pieces that do not meet
              (#157), so it is offered beside what is already held of it. */}
          {picked
            ? null
            : row({
                testID: 'sheet-hifz-from-here',
                label: t('hifz.sheetFromHere', 'Memorised from here to…'),
                action: t('hifz.sheetPick', 'Pick the end'),
                onPress: () => {
                  startRangePick(surah, ayah, 'hifz');
                  onClose();
                },
              })}
          {/* The ranges of this surah, with the one this ayah most likely
              ends in the fields. ON THE HIFZ PAGE, NOT OVER THIS SHEET —
              tried twice: as a modal inside this sheet's modal, on Android,
              touches land about a keyboard's lift away from what is drawn
              while the keyboard is up (emulator, 2026-12-11). Pushed, so
              Back is the reader. Marked from the reader, a stretch is one
              being learned. */}
          {navigation
            ? row({
                testID: 'sheet-hifz-ranges',
                label: t('hifz.sheetPart', 'Mark part of this surah'),
                action: t('hifz.sheetRanges', 'Ranges'),
                onPress: () => {
                  const ranges = {
                    surah,
                    ...rangeEndingAt(hifz ?? { portions: [] }, surah, ayah),
                    as: 'learning' as const,
                  };
                  onClose();
                  navigation.dispatch(StackActions.push('Hifz', { ranges }));
                },
              })
            : null}
        </View>
      ) : null}
    </View>
  );
}
