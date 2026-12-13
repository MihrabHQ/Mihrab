/**
 * THE SECOND ASR'S LISTS, IN FORCE.
 *
 * Two timetables print a second Asr beside their own, and mihrab-methods
 * certifies it with a list of its own (`data/corrections/<a>.extra.json`):
 * Wifaqul Ulama's Shafi'i Asr and the ACJU's Hanafi Asr. The app bundles
 * each list (`data/<a>ExtraCorrections.json`) and takes a newer certified
 * one from the live feed as it does the main lists (`methodCurrency.ts`),
 * so a renewed list reaches phones without an app update.
 *
 * The readers (`wifaqShafiiAsr.ts`, `srilankaHanafiAsr.ts`) ask for the
 * list in force here and drop their index when it changes.
 */
import type { Corrections, CorrectionsSummary } from './swedenCorrections';

export type ExtraAuthority = 'wifaq' | 'srilanka';
export const EXTRA_AUTHORITIES: readonly ExtraAuthority[] = ['wifaq', 'srilanka'];

const BUNDLED: Record<ExtraAuthority, () => Corrections> = {
  wifaq: () => require('./data/wifaqExtraCorrections.json') as Corrections,
  srilanka: () => require('./data/srilankaExtraCorrections.json') as Corrections,
};

const inForce: Partial<Record<ExtraAuthority, Corrections>> = {};
const listeners = new Set<(a: ExtraAuthority) => void>();

export const isExtraAuthority = (a: string): a is ExtraAuthority => (EXTRA_AUTHORITIES as readonly string[]).includes(a);

/** The second Asr's list in force for an authority: the newest certified one this phone has. */
export function extraListInForce(authority: ExtraAuthority): Corrections {
  return (inForce[authority] ??= BUNDLED[authority]());
}

/** Its dates and size, as the certification names a list. */
export function extraSummary(authority: ExtraAuthority): CorrectionsSummary {
  const l = extraListInForce(authority);
  let entries = 0;
  for (const v of Object.values(l.points)) entries += v.length;
  return { from: l.from, to: l.to, entries };
}

/** A short key for the list in force, for the stored times' cache key. */
export function extraKey(authority: ExtraAuthority): string {
  const s = extraSummary(authority);
  return `${s.to}#${s.entries}`;
}

/** Put a newer list in force (one certified for this build's method; `methodCurrency.ts` decides). */
export function setExtraCorrections(authority: ExtraAuthority, list: Corrections): void {
  inForce[authority] = list;
  listeners.forEach(l => l(authority));
}

/** The bundled list back in force (a stored copy that failed its check). */
export function clearExtraCorrections(authority: ExtraAuthority): void {
  delete inForce[authority];
  listeners.forEach(l => l(authority));
}

/** Told when an authority's list in force changes (the readers drop their index). */
export function onExtraCorrectionsChange(listener: (a: ExtraAuthority) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Tests: back to the bundled lists. */
export function _resetExtraCorrectionsForTests(): void {
  for (const a of EXTRA_AUTHORITIES) clearExtraCorrections(a);
}
