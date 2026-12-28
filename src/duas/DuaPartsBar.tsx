/**
 * The parts of a long group of duas, in one row under its name: a tap goes
 * to the part, and the part being read is the one marked.
 */
import { useEffect, useRef } from 'react';
import { Platform, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { Chip } from '../components/ui';
import { SPACING } from '../theme/tokens';

export function DuaPartsBar({
  parts,
  current,
  rtl,
  onPick,
}: {
  parts: ReadonlyArray<{ id: string; label: string }>;
  current: string;
  rtl: boolean;
  onPick: (id: string) => void;
}) {
  const row = useRef<ScrollViewInstance>(null);
  const places = useRef<Record<string, { x: number; width: number }>>({});
  const width = useRef(0);
  // The marked part is kept in sight as the page is read. A browser counts a
  // mirrored row from its right edge: there the row stays where it was put.
  useEffect(() => {
    const at = places.current[current];
    if (!at || (rtl && Platform.OS === 'web')) return;
    row.current?.scrollTo({ x: Math.max(0, at.x - (width.current - at.width) / 2), animated: true });
  }, [current, rtl]);
  return (
    <ScrollView
      ref={row}
      horizontal
      showsHorizontalScrollIndicator={false}
      onLayout={e => {
        width.current = e.nativeEvent.layout.width;
      }}
      contentContainerStyle={styles.row}
      testID="dua-parts">
      {parts.map(p => (
        <View
          key={p.id}
          onLayout={e => {
            places.current[p.id] = e.nativeEvent.layout;
          }}>
          <Chip label={p.label} selected={p.id === current} onPress={() => onPick(p.id)} compact testID={`dua-part-${p.id}`} />
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: SPACING.xs, paddingTop: SPACING.sm },
});
