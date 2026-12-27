/**
 * The four marks the recitation controls are made of.
 *
 * Drawn, not typed. A glyph like ▶︎ or ✕ is somebody else's artwork at
 * somebody else's weight: it lands at a different size and stroke on
 * every platform and Android skin, some of them render it in colour, and
 * none of them take the accent when the control is active. These are the
 * same 2pt round-capped strokes as the rest of the app's icons, and they
 * take a resolved hex — react-native-svg draws nothing at all when handed
 * a PlatformColor.
 *
 * Shared by the bar under the title bar and by the now-playing row on the
 * Qur'an page, so the same action is the same shape wherever it appears.
 */
import Svg, { Path, Rect } from 'react-native-svg';

export function PlayIcon({ color, size = 18 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M7 4.5 19.5 12 7 19.5V4.5Z" fill={color} />
    </Svg>
  );
}

export function PauseIcon({
  color,
  size = 18,
}: {
  color: string;
  size?: number;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Rect x={6} y={4.5} width={4} height={15} rx={1.4} fill={color} />
      <Rect x={14} y={4.5} width={4} height={15} rx={1.4} fill={color} />
    </Svg>
  );
}

export function NextIcon({ color, size = 18 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M6 5.5v13l9-6.5z" fill={color} />
      <Rect x="16.5" y="5.5" width="2.5" height="13" rx="1" fill={color} />
    </Svg>
  );
}

export function PreviousIcon({ color, size = 18 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M18 5.5v13l-9-6.5z" fill={color} />
      <Rect x="5" y="5.5" width="2.5" height="13" rx="1" fill={color} />
    </Svg>
  );
}

/** Stop the recitation and put the bar away. */
export function CloseIcon({
  color,
  size = 18,
}: {
  color: string;
  size?: number;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M6 6l12 12M18 6 6 18"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
      />
    </Svg>
  );
}

/**
 * Headphones — "the player", as opposed to the muṣḥaf.
 *
 * It was a pair of quavers. The Qur'an is recited, not sung, and a note
 * says music; a reader who objected to the one was right. Headphones say
 * LISTENING and nothing about what is heard. Drawn as one stroked band
 * and two filled cups, so it survives 16 points — a stroked cup at that
 * size is a ring with a hole in it, which reads as anything but an ear.
 */
export function TilawahIcon({
  color,
  size = 18,
}: {
  color: string;
  size?: number;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {/* The band, over the head. */}
      <Path
        d="M4.5 14.5V12a7.5 7.5 0 0 1 15 0v2.5"
        stroke={color}
        strokeWidth={1.9}
        strokeLinecap="round"
      />
      {/* The cups. */}
      <Rect x={3} y={13.5} width={4.6} height={7} rx={1.8} fill={color} />
      <Rect x={16.4} y={13.5} width={4.6} height={7} rx={1.8} fill={color} />
    </Svg>
  );
}

/**
 * A microphone — "listen while I recite".
 *
 * The whole instrument: the capsule, the cradle under it, the stand and its
 * foot. The capsule and a stem alone, which is what this was, read as a pin
 * for a SIM tray; it is the cradle and the foot that say microphone at
 * header size. `filled` is the capsule while it is listening.
 */
export function MicIcon({
  color,
  size = 18,
  filled = false,
}: {
  color: string;
  size?: number;
  filled?: boolean;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {/* The capsule. */}
      <Rect
        x={8.75}
        y={2.5}
        width={6.5}
        height={11.5}
        rx={3.25}
        stroke={color}
        strokeWidth={1.9}
        fill={filled ? color : 'none'}
      />
      {/* The cradle. */}
      <Path
        d="M5.25 11.25v.5a6.75 6.75 0 0 0 13.5 0v-.5"
        stroke={color}
        strokeWidth={1.9}
        strokeLinecap="round"
      />
      {/* The stand and its foot. */}
      <Path d="M12 18.5v3M8.5 21.5h7" stroke={color} strokeWidth={1.9} strokeLinecap="round" />
    </Svg>
  );
}

/** An open book — the muṣḥaf, as opposed to the player. */
export function ReaderIcon({
  color,
  size = 18,
}: {
  color: string;
  size?: number;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 6.5C10.5 5.2 8.6 4.5 6 4.5H3v14h3c2.6 0 4.5.7 6 2 1.5-1.3 3.4-2 6-2h3v-14h-3c-2.6 0-4.5.7-6 2Z"
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <Path d="M12 6.5v14" stroke={color} strokeWidth={2} />
    </Svg>
  );
}

/**
 * An open muṣḥaf on its rehal — the reading tradition.
 *
 * The header's control for WHICH muṣḥaf is open: the book stand is what
 * a Qur'an is read from, and the pages above it say it is a Qur'an. It
 * replaced a pill that named the riwayah in Arabic, which read as a
 * title and was shown only once a second muṣḥaf was on the device; the
 * icon is always there, and tapping it lists the muṣḥafs, installed or
 * not.
 */
export function RiwayahIcon({ color, size = 18 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {/* The pages, open. */}
      <Path
        d="M12 6.2C10.8 5.1 9.3 4.5 7.2 4.5H4v9.3h3.2c2.1 0 3.6.6 4.8 1.7 1.2-1.1 2.7-1.7 4.8-1.7H20V4.5h-3.2c-2.1 0-3.6.6-4.8 1.7Z"
        stroke={color}
        strokeWidth={1.9}
        strokeLinejoin="round"
      />
      <Path d="M12 6.2v9.3" stroke={color} strokeWidth={1.9} strokeLinecap="round" />
      {/* The rehal under them. */}
      <Path
        d="M5 20.5 12 15.5l7 5"
        stroke={color}
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Two arrows crossing: a surah at random, then another. */
export function ShuffleIcon({ color, size = 18 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M3 6h3.5l4 6M3 18h3.5l4-6M14.5 6H21M14.5 18H21"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M18.5 3.5 21 6l-2.5 2.5M18.5 15.5 21 18l-2.5 2.5"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** A four-pointed star: what is recommended now. */
export function SparkIcon({ color, size = 14 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M12 2.5c.6 4.6 2.9 6.9 7.5 7.5-4.6.6-6.9 2.9-7.5 7.5-.6-4.6-2.9-6.9-7.5-7.5 4.6-.6 6.9-2.9 7.5-7.5Z"
        fill={color}
      />
    </Svg>
  );
}
