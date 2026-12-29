#!/usr/bin/env node
/**
 * Whether a run that went red is run again: yes where nothing but GitHub's
 * own machines was at fault, and the run is still the newest of its kind.
 *
 * WHY. Since November 2026 GitHub has been short of Macs, for hours at a
 * time: a job waits fifteen minutes and is cancelled with "The job was not
 * acquired by Runner of type hosted even after multiple attempts". In the
 * three weeks to 25 December that was 361 jobs here, and most of the red
 * runs on main. A machine that is lost while it works is the same thing, and
 * so is one that did not get as far as our own steps.
 *
 * WHAT IS NOT RUN AGAIN
 *   - a run in which one job really failed: a second attempt would only bury it
 *     (a job that does no more than sum up the others is not one: see SUMS_UP);
 *   - a run that a newer one of the same workflow, branch and event has
 *     replaced: it would take a Mac from the run that matters. One in five
 *     re-runs did, on the days Macs were scarcest.
 *
 * The first attempts come soon: a job mostly has its Mac within a minute, and
 * one that has not is often passed over while jobs that came after it are
 * served (137 of 270 were), so asking anew beats waiting. Then it waits longer
 * each time, for some eight hours in all: the shortages of 22 to 25 December
 * outlasted the three attempts there were before.
 *
 * On a runner: REPO, RUN (the run's id) and GH_TOKEN; .github/workflows/runner-retry.yml.
 */
import { execFileSync } from 'child_process';

/** Minutes before the second attempt, the third, … One more attempt than there are entries. */
export const WAITS = [0, 5, 10, 20, 30, 45, 60, 60, 60];

/** What GitHub writes on a job it had no machine for. */
export const NO_MACHINE = /was not acquired by Runner/;
/** … and on one whose machine went away as it worked. A job that eats all the memory looks the same: twice, not nine times. */
export const LOST_MACHINE = /lost communication with the server|received a shutdown signal/;
const LOST_ATTEMPTS = 2;
/**
 * The steps before and after our own: the machine's setting up, and GitHub's
 * own actions, which fetch and keep things. One of them that failed, or stood
 * still until the job's time was up (a checkout did, 29 December 2026), says
 * nothing of the code. Not the dependency review, whose answer is one.
 */
const NOT_OURS = /^(Set up job|Complete job|(Post )?Run (actions\/(checkout|setup-node|setup-java|cache|upload-artifact|download-artifact)|gradle\/actions\/setup-gradle)@)/;

/** The step of a job that is red only because another is (ci.yml's `test`). */
const SUMS_UP = 'Every job is green';

export type Job = { id: number; name: string; conclusion: string | null; steps?: Array<{ name: string; conclusion: string | null }> };
export type Run = { id: number; run_attempt: number; status: string; name: string; workflow_id: number; head_branch: string; event: string };

const fine = (c: string | null) => !c || c === 'success' || c === 'skipped' || c === 'neutral';

/** The jobs that did not end well, but for those that only sum the others up. */
export function badJobs(jobs: Job[]): Job[] {
  return jobs.filter(j => !fine(j.conclusion) && !(j.steps ?? []).some(s => s.name === SUMS_UP && !fine(s.conclusion)));
}

/** Red in none of our own steps, and in one of theirs. */
export function theirs(j: Job): boolean {
  const red = (j.steps ?? []).filter(s => !fine(s.conclusion));
  return red.length > 0 && red.every(s => NOT_OURS.test(s.name));
}

/**
 * Whether nothing went wrong but that GitHub had no machine: every job that
 * did not end well never did a thing. For a reader who has the jobs and not
 * GitHub's notes (scripts/release/preflight.ts).
 */
export function neverStarted(jobs: Job[]): boolean {
  const bad = badJobs(jobs);
  return bad.length > 0 && bad.every(j => (j.steps ?? []).length === 0);
}

/**
 * `notes(job)` gives what GitHub wrote on it; `newest` is the id of the newest
 * run of the same workflow, branch and event.
 */
export function verdict(run: Run, jobs: Job[], notes: (job: Job) => string[], newest: number): { wait: number | null; why: string } {
  const no = (why: string) => ({ wait: null, why });
  const bad = badJobs(jobs);
  if (!bad.length) return no('no job failed (cancelled as a whole, e.g. by a newer push)');
  for (const j of bad) {
    const said = notes(j).join('\n');
    if (NO_MACHINE.test(said)) continue;
    if (!LOST_MACHINE.test(said) && !theirs(j)) return no(`"${j.name}" failed on its own`);
    if (run.run_attempt >= LOST_ATTEMPTS) return no(`"${j.name}" was let down by its machine ${run.run_attempt} times`);
  }
  if (newest !== run.id) return no('a newer run has replaced it');
  const wait = WAITS[run.run_attempt - 1];
  if (wait === undefined) return no(`${run.run_attempt} attempts, and still no machine`);
  return { wait, why: `no machine for ${bad.map(j => `"${j.name}"`).join(', ')}` };
}

async function main() {
  const { REPO: repo, RUN: id } = process.env;
  const api = (p: string) => JSON.parse(execFileSync('gh', ['api', `repos/${repo}/${p}`], { encoding: 'utf8', maxBuffer: 64 << 20 }));
  const read = () => api(`actions/runs/${id}`) as Run;
  const newestLike = (r: Run) =>
    (api(`actions/workflows/${r.workflow_id}/runs?branch=${encodeURIComponent(r.head_branch)}&event=${r.event}&per_page=1`).workflow_runs[0]?.id ?? r.id) as number;
  const run = read();
  const jobs = api(`actions/runs/${id}/attempts/${run.run_attempt}/jobs?per_page=100`).jobs as Job[];
  const v = verdict(run, jobs, j => (api(`check-runs/${j.id}/annotations`) as Array<{ message?: string }>).map(a => a.message ?? ''), newestLike(run));
  const say = `${run.name} #${id}, attempt ${run.run_attempt}`;
  if (v.wait === null) {
    console.log(`${say}: ${v.why}. Left as it is.`);
  } else {
    console.log(`${say}: ${v.why}. Run again${v.wait ? ` in ${v.wait} min` : ''}.`);
    await new Promise(done => setTimeout(done, v.wait! * 60_000));
    // A newer push, a person or the status board may have been quicker.
    const now = read();
    if (now.run_attempt !== run.run_attempt || now.status !== 'completed') console.log('Running again already.');
    else if (newestLike(run) !== run.id) console.log('A newer run has replaced it meanwhile.');
    else execFileSync('gh', ['run', 'rerun', String(id), '--failed', '-R', repo!], { stdio: 'inherit' });
  }
}

if (process.argv[1] === import.meta.filename) void main();
