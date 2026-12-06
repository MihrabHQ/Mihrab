/**
 * A year of each kind of reader (docs/hifz-revision-plan.md §2–3), played
 * by `tools/hifz-sim/sim.ts`. `HIFZ_SIM_PRINT=1 npx jest hifzSim` prints
 * the table.
 */
import { PERSONAS, simulate, table } from '../tools/hifz-sim/sim';

describe('a year of Hifz, by reader', () => {
  const reports = PERSONAS.map(p => simulate(p));
  if (process.env.HIFZ_SIM_PRINT) {
    // eslint-disable-next-line no-console
    console.log(`\n${table(reports)}\n`);
  }
  it('plays every reader to the end', () => {
    expect(reports).toHaveLength(PERSONAS.length);
    for (const r of reports) expect(r.pagesHeld).toBeGreaterThan(0);
  });

  // The targets of the plan's §3, as far as the schedule alone answers for them.
  it.each(reports.map(r => [r.name, r] as const))('%s: a good year', (_name, r) => {
    const cycle = PERSONAS.find(p => p.name === r.name)!.cap ?? 30;
    // No crumbs: nothing under a third of a page but a whole surah.
    expect(r.crumbs).toBe(0);
    // Nothing waits much past the cycle — except through a month away.
    if (r.name !== 'Returner') expect(r.longestWait).toBeLessThanOrEqual(cycle + 3);
    // A day's old stock is a stretch of the muṣḥaf, not pages from all over it.
    if (r.pagesHeld > 20) expect(r.contiguity).toBeGreaterThanOrEqual(0.9);
    // A handful of rows, whatever is held: the day's stretch of the old
    // stock, and the weak pages that are on their way back, each alone
    // (a seven-day cycle of the whole Qur'an is ninety pages a day).
    expect(r.maxRows).toBeLessThanOrEqual(cycle === 7 ? 18 : 9);
    // Nobody who turns up is left behind.
    expect(r.backlog).toBeLessThanOrEqual(1);
    // The whole Qur'an with its history, in a blob that is synced whole.
    expect(r.bytes).toBeLessThan(170_000);
  });
});
