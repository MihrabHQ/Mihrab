/**
 * A scheduled workflow runs only in MihrabHQ/Mihrab, never in a copy of it.
 *
 * A copy of the repository carries its workflows, and GitHub runs their
 * schedules there too: in December 2026 a renamed copy fetched namazvakti.com
 * under this project's user agent and contact address and committed data.
 * So every job of a workflow with a schedule names the repository it may run
 * in. A new scheduled workflow fails here until it does.
 */
import fs from 'fs';
import path from 'path';

const DIR = path.join(__dirname, '..', '.github', 'workflows');
const HOME = "github.repository == 'MihrabHQ/Mihrab'";

/** Each job's name and its own `if:`, read from the file's text. */
function jobsOf(text: string): { job: string; cond: string | null }[] {
  const lines = text.split('\n');
  const at = lines.findIndex(l => /^jobs:\s*$/.test(l));
  const out: { job: string; cond: string | null }[] = [];
  for (let i = at + 1; i > 0 && i < lines.length; i++) {
    const head = lines[i].match(/^ {2}([A-Za-z0-9_-]+):\s*(#.*)?$/);
    if (!head) continue;
    let cond: string | null = null;
    for (let j = i + 1; j < lines.length && !/^ {2}\S/.test(lines[j]); j++) {
      const m = lines[j].match(/^ {4}if:\s*(.*)$/);
      if (m) { cond = m[1]; break; }
    }
    out.push({ job: head[1], cond });
  }
  return out;
}

const scheduled = fs
  .readdirSync(DIR)
  .filter(f => /\.ya?ml$/.test(f))
  .filter(f => /^ {2}schedule:/m.test(fs.readFileSync(path.join(DIR, f), 'utf8')));

describe('scheduled workflows run only in MihrabHQ/Mihrab', () => {
  it('finds the scheduled workflows', () => {
    expect(scheduled).toEqual(expect.arrayContaining(['namazvakti-dataset.yml', 'national-tables.yml', 'accuracy-figures.yml']));
  });

  it.each(scheduled)('%s: every job names the repository', f => {
    const jobs = jobsOf(fs.readFileSync(path.join(DIR, f), 'utf8'));
    expect(jobs.length).toBeGreaterThan(0);
    for (const { job, cond } of jobs) expect([job, cond?.startsWith(HOME) ?? false]).toEqual([job, true]);
  });

  it('reads a job without the condition as one', () => {
    const jobs = jobsOf('on:\n  schedule:\n    - cron: "0 0 * * *"\njobs:\n  a:\n    if: ' + HOME + '\n    runs-on: x\n  b:\n    runs-on: x\n    steps:\n      - if: ' + HOME + '\n');
    expect(jobs).toEqual([{ job: 'a', cond: HOME }, { job: 'b', cond: null }]);
  });
});
