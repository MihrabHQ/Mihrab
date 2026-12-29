import { useId } from 'react';
import { StyleSheet, View, type ColorValue } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useLayoutRtl } from '../i18n/useLayoutRtl';

/**
 * What scrolls sideways fades out at the side there is more behind. Laid
 * over its scroller; it takes no touches.
 */
export function EdgeFade({ side, color, width = 28 }: { side: 'start' | 'end'; color: ColorValue; width?: number }) {
  const id = `edge-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const rtl = useLayoutRtl();
  // An SVG is not mirrored with the page: which physical side it is.
  const left = (side === 'start') !== rtl;
  return (
    <View pointerEvents="none" style={[styles.fade, { width }, side === 'start' ? styles.start : styles.end]}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1={left ? '0' : '1'} y1="0" x2={left ? '1' : '0'} y2="0">
            <Stop offset="0" stopColor={color} stopOpacity={0.95} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  fade: { position: 'absolute', top: 0, bottom: 0 },
  start: { start: 0 },
  end: { end: 0 },
});
