import type { TFunction } from 'i18next';
import { shortestAngleDiff } from './sensorMath';

/**
 * Which way to turn, in words (issue #146).
 *
 * The dial is a picture and a picture can be misread — the report that
 * prompted this was someone unsure which end of the needle to follow. A
 * sentence cannot: "Turn right 32°", then "Facing the Qibla". Everything
 * here is plain arithmetic on two bearings so it can be tested without a
 * sensor.
 */

/** Within this many degrees, the reader has arrived. */
export const FACING_ENTER_DEG = 3;
/**
 * …and stays arrived until this far off. Two numbers rather than one, or a
 * hand that trembles across the line makes the words flicker and the phone
 * buzz on every crossing.
 */
export const FACING_LEAVE_DEG = 6;

/**
 * Signed degrees from where the phone points to the Qibla, in [-180, 180):
 * positive is clockwise, a turn to the right.
 */
export function qiblaOffset(heading: number, qibla: number): number {
  return shortestAngleDiff(heading, qibla);
}

/** Whether the reader is facing the Qibla, given whether they were. */
export function isFacing(was: boolean, offset: number): boolean {
  const off = Math.abs(offset);
  return was ? off <= FACING_LEAVE_DEG : off <= FACING_ENTER_DEG;
}

export type QiblaTurn =
  | { kind: 'facing' }
  | { kind: 'left' | 'right'; deg: number };

export function qiblaTurn(offset: number, facing: boolean): QiblaTurn {
  if (facing) return { kind: 'facing' };
  // Never "Turn right 0°": not facing and a rounded zero is one degree.
  const deg = Math.max(1, Math.round(Math.abs(offset)));
  return { kind: offset >= 0 ? 'right' : 'left', deg };
}

/**
 * The sentence. The figure is Latin digits in every language and is
 * isolated, so "32°" keeps its order inside an Arabic or Urdu line.
 */
export function turnText(t: TFunction, turn: QiblaTurn): string {
  if (turn.kind === 'facing') return t('compass.facing');
  const degrees = `⁦${turn.deg}°⁩`;
  return turn.kind === 'right'
    ? t('compass.turnRight', { degrees })
    : t('compass.turnLeft', { degrees });
}
