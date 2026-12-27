/**
 * What is asked of the calculation, for the one who has to know whose method
 * a source's day came from and at which point (nativeDays.ts). Nobody
 * listens but for the length of one question.
 */
import type { LocalAdhanParams } from './localAdhan';
import type { CorrectionAuthority } from './swedenCorrections';

export type Heard = Pick<LocalAdhanParams, 'latitude' | 'longitude' | 'school' | 'horizonDipDeg' | 'horizonDipMaghribDeg' | 'horizonMin' | 'twilightDip' | 'afternoonPoint'> & {
  /** The zone the day is written on where it is the place's own; else the phone's. */
  zone?: string;
};
type Listener = (heard: Heard, authority: CorrectionAuthority | undefined) => void;
let listener: Listener | null = null;

export const heard: Listener = (params, authority) => listener?.(params, authority);

export function onCalculation(listening: Listener): () => void {
  listener = listening;
  return () => {
    if (listener === listening) listener = null;
  };
}
