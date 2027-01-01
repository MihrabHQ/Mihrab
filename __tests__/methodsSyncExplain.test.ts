/**
 * The methods sync rewrites the provider matrix's expected instants only
 * where the renewed lists moved them (scripts/methods-sync-explain.ts, used
 * by .github/workflows/methods-sync.yml): a minute, on a date a list
 * changed. Anything else is left failing for a person.
 */
const { changedDates, explain } = require('../scripts/methods-sync-explain');

const MIN = 60_000;
const t0 = Date.UTC(2026, 11, 31, 0, 0);
const day = [t0, t0 + MIN, t0 + 2 * MIN, t0 + 3 * MIN, t0 + 4 * MIN, t0 + 5 * MIN];
const plus = (i: number, m: number) => day.map((t, k) => (k === i ? t + m * MIN : t));

describe('the methods sync explains the minutes a renewed list moved', () => {
  const before = { from: '2026-10-07', to: '2027-02-28', points: { p: ['2026-12-20 isha -1'] } };
  const after = { from: '2026-10-07', to: '2027-02-28', points: { p: ['2026-12-31 isha +1'] } };

  it('reads the dates a list changed on, both the entries gone and the new', () => {
    expect([...changedDates(before, after)].sort()).toEqual(['2026-12-20', '2026-12-31']);
    expect([...changedDates(null, after)]).toEqual(['2026-12-31']);
    expect([...changedDates(after, after)]).toEqual([]);
  });

  it('explains a minute moved on a date the list changed (Jakarta, December 2026)', () => {
    const v = explain({ 'kemenag|auto|Jakarta|2026-12-31': day }, { 'kemenag|auto|Jakarta|2026-12-31': plus(5, 1) }, new Set(['2026-12-31']));
    expect(v).toEqual({ explained: true, moves: [{ key: 'kemenag|auto|Jakarta|2026-12-31', minutes: [0, 0, 0, 0, 0, 1] }], unexplained: [] });
  });

  it('leaves for a person a move on a date no list changed, more than a minute, or a key added or gone', () => {
    const dates = new Set(['2026-12-31']);
    expect(explain({ 'a|auto|X|2027-01-02': day }, { 'a|auto|X|2027-01-02': plus(0, 1) }, dates).unexplained).toEqual([
      'a|auto|X|2027-01-02: moved on 2027-01-02, a date no renewed list changed',
    ]);
    expect(explain({ 'a|auto|X|2026-12-31': day }, { 'a|auto|X|2026-12-31': plus(0, 2) }, dates).explained).toBe(false);
    expect(explain({}, { 'a|auto|X|2026-12-31': day }, dates).unexplained).toEqual(['a|auto|X|2026-12-31: new']);
    expect(explain({ 'a|auto|X|2026-12-31': day }, {}, dates).unexplained).toEqual(['a|auto|X|2026-12-31: gone']);
  });

  it('has nothing to explain when nothing moved', () => {
    expect(explain({ k: day }, { k: day }, new Set()).explained).toBe(false);
  });
});

describe('a sync pull request reaches a person, and the bot merges only the lists', () => {
  const fs = require('fs');
  const path = require('path');
  const wf = (f: string) => fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', f), 'utf8');

  it('the sync says that its pull request waits on a person, and is not red for it', () => {
    const s = wf('methods-sync.yml');
    // waiting on a person is said and not failed: the board watches the pull request itself
    expect(s).toMatch(/if \[ -n "\$moved" \] \|\| \[ "\$prepared" = golden \] \|\| \[ "\$tsc" != 0 \] \|\| \[ "\$jest" != 0 \]; then\n\s+echo "::notice title=Waits on a person::[^\n]*\n\s+fi/);
    expect(s).toMatch(/repository_dispatch:\n\s+types: \[methods-changed\]/);
  });

  it('the bot waits for every check on the commit, the native builds too', () => {
    const s = wf('bot-merge.yml');
    expect(s).toContain("workflows: ['CI', 'Native builds']");
    expect(s).toMatch(/commits\/\$SHA\/check-runs/);
  });

  it('the bot merges a sync only when it changes the copies under src/providers/data/', () => {
    expect(wf('bot-merge.yml')).toContain("grep -v '^src/providers/data/'");
  });
});
