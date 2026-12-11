/**
 * A surah as a line, with what is by heart of it drawn where it lies (#157).
 *
 * The grid's cell used to fill from the bottom by the SHARE held, which says
 * how much and hides where: al-Baqarah 1–15, 20–30 and 100–150 looked the
 * same as its first seventy-seven ayahs. Here each range is a stretch of the
 * line at its own place, so the gaps show as gaps.
 *
 * A row of flexed pieces — held, not held, held… — sized by their ayahs, so
 * it follows the direction of the page with no arithmetic: in Arabic the
 * surah's first ayah is at the right, as it is in the muṣḥaf.
 */
import { StyleSheet, View, type ColorValue } from 'react-native';
import { RADIUS } from '../theme/tokens';
import type { HifzAyahRange } from './hifz';

/** Under this share of the line a range would be a hair: it is drawn this wide so one ayah of al-Baqarah can be seen. */
const LEAST = 0.02;

/** The line cut into pieces: `held` and the gaps between, each with its length in ayahs. */
export function stripPieces(ranges: readonly HifzAyahRange[], total: number): Array<{ held: boolean; length: number }> {
  const out: Array<{ held: boolean; length: number }> = [];
  let at = 1;
  for (const r of ranges) {
    if (r.from > at) out.push({ held: false, length: r.from - at });
    out.push({ held: true, length: r.to - r.from + 1 });
    at = r.to + 1;
  }
  if (at <= total) out.push({ held: false, length: total - at + 1 });
  return out;
}

export function HifzRangeStrip({
  ranges,
  total,
  color,
  track,
  height = 4,
  testID,
}: {
  ranges: readonly HifzAyahRange[];
  /** The surah's ayahs. */
  total: number;
  color: ColorValue;
  /** The line itself, where nothing is held. */
  track: ColorValue;
  height?: number;
  testID?: string;
}) {
  return (
    <View
      testID={testID}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[styles.strip, { height, backgroundColor: track, borderRadius: height / 2 }]}>
      {stripPieces(ranges, total).map((piece, k) => (
        <View
          key={k}
          style={[
            { flexGrow: piece.held ? Math.max(piece.length, total * LEAST) : piece.length },
            styles.piece,
            piece.held ? { backgroundColor: color, borderRadius: height / 2 } : null,
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', overflow: 'hidden', borderRadius: RADIUS.full },
  piece: { flexBasis: 0, flexShrink: 1 },
});
