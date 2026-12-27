/**
 * An ayah's words inside its `<Text>`, with the one being recited lit.
 *
 * Reads the recited word from `activeWordStore`, so a card whose ayah is not
 * the one playing never wakes for it, and the card that is redraws its words
 * and nothing round them. The translation view held the polled word itself
 * before, and drew the whole screen four times a second while it played.
 */
import React from 'react';
import { Text } from 'react-native';
import { useAppPalette } from '../../hooks/useAppPalette';
import { countedWordIndices } from './countedWords';
import { useActiveWordSelect } from './activeWordStore';

/** The word of this ayah being recited, counted as the timing data counts; -1 when it is another's. */
export function useRecitedWord(surah: number, ayah: number): number {
  return useActiveWordSelect(w => (w != null && w.surah === surah && w.ayah === ayah ? w.wordIndex : -1));
}

export function RecitedWords({ surah, ayah, arabic }: { surah: number; ayah: number; arabic: string }) {
  const { palette } = useAppPalette();
  const recited = useRecitedWord(surah, ayah);
  if (recited < 0) return <>{arabic}</>;
  const words = arabic.split(' ');
  // The timing counts QPC's words; the text is Tanzil's. Map one onto
  // the other, or the lit word drifts by one past every pause mark and
  // the basmalah lights on every first ayah — see `countedWords.ts`.
  const lit = countedWordIndices(surah, ayah, words)[recited] ?? -1;
  if (lit < 0) return <>{arabic}</>;
  return (
    <>
      {words.map((w, i) => (
        <Text key={i} style={i === lit ? { color: palette.accentSolid, backgroundColor: palette.accentBg } : undefined}>
          {w}
          {i < words.length - 1 ? ' ' : ''}
        </Text>
      ))}
    </>
  );
}
