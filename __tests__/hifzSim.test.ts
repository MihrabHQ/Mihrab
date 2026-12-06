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
});
