/**
 * A release cut while the last one is still waiting for App Review takes
 * its place in the queue:
 *
 *   appstore-replace-pending X.Y.Z [--dry-run] [--wait-min N]
 *
 * App Store Connect allows one editable iOS version, so `appstore-metadata
 * --create X.Y.Z` cannot make a new one while another is in review. 2.45.0
 * was cut with 2.44.0 still "Waiting for Review"; the swap was done by hand
 * (docs/release-log.md, 2.45.0) and is this:
 *
 *   1. Wait for a VALID build of X.Y.Z. NOT BEFORE: cancelling first leaves
 *      nothing in the queue for the hour Apple may take to process the new
 *      build, and nothing at all if that build fails.
 *   2. Cancel the review submission that holds the waiting version.
 *   3. Rename that same version to X.Y.Z. Its listing comes with it, and
 *      `appstore-metadata` then writes X.Y.Z's What's New over the old.
 *
 * appstore-submit.py X.Y.Z then attaches the new build and submits, as for
 * any release. What it leaves alone, and says so:
 *
 *   - A version IN_REVIEW. Someone at Apple has it open; pulling it is a
 *     decision for a person, in App Store Connect.
 *   - The old version's What's New. It was never shown to anyone, so
 *     whatever in it is still news belongs in X.Y.Z's notes; it prints the
 *     version so that is not missed again.
 *
 * Google Play needs none of this: a new release on the production track
 * replaces the one in review (scripts/play-release.js publish).
 *
 * Exit status: 0 nothing to replace, or replaced; 1 refused; 3 the build
 * is not VALID yet and the wait ran out — the old version is still in the
 * queue, untouched.
 */
import { AscExit, type Json } from './asc.ts';
import { BUNDLE_ID, type MetaCtx } from './appstoreMetadata.ts';

const WAITING = 'WAITING_FOR_REVIEW';
/** What a version shows once its submission is cancelled. */
const RELEASED_BACK = new Set(['DEVELOPER_REJECTED', 'PREPARE_FOR_SUBMISSION']);
export const NOT_VALID_YET = 3;

export async function replacePendingMain(m: MetaCtx, argv: string[]): Promise<number> {
  try {
    return await run(m, argv);
  } catch (e) {
    if (e instanceof AscExit) {
      m.io.err(e.message);
      return e.code;
    }
    throw e;
  }
}

async function run(m: MetaCtx, argv: string[]): Promise<number> {
  const version = argv[0] ?? '';
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new AscExit('usage: appstore-replace-pending X.Y.Z [--dry-run] [--wait-min N]');
  const dry = argv.includes('--dry-run');
  const waitMin = argv.includes('--wait-min') ? Number(argv[argv.indexOf('--wait-min') + 1]) || 0 : 0;

  const app = (await m.asc.call('/v1/apps?limit=10')).data.find((a: Json) => a.attributes?.bundleId === BUNDLE_ID);
  if (!app) throw new AscExit(`no app with bundle id ${BUNDLE_ID}`);
  const aid = app.id;

  const versions: Json[] = (await m.asc.call(`/v1/apps/${aid}/appStoreVersions?limit=5`)).data.filter(
    (v: Json) => v.attributes?.platform === 'IOS',
  );
  const reviewing = versions.find(v => v.attributes?.appStoreState === 'IN_REVIEW');
  if (reviewing) {
    throw new AscExit(
      `${reviewing.attributes.versionString} is in review right now — not pulled from under the reviewer. ` +
        `Let it finish, or remove it in App Store Connect, then: ./scripts/appstore-submit.py ${version}`,
    );
  }
  const pending = versions.find(v => v.attributes?.appStoreState === WAITING);
  if (!pending) {
    m.say('nothing waiting for review to replace');
    return 0;
  }
  const old = pending.attributes.versionString;
  if (old === version) {
    m.say(`${version} itself is the one waiting for review — nothing to replace`);
    return 0;
  }
  // A version of its own already named X.Y.Z would refuse the rename —
  // AFTER the cancel, leaving nothing in review. Asked before anything.
  const twin = versions.find(v => v.attributes?.versionString === version);
  if (twin) {
    throw new AscExit(
      `${version} already exists as a version of its own (${twin.attributes.appStoreState}), so ${old} cannot be renamed to it — ` +
        `${old} stays in review. Remove one of the two in App Store Connect first.`,
    );
  }

  // 1. The build first: until it is VALID, the old version keeps its place.
  const deadline = m.io.clock.now() + waitMin * 60_000;
  for (;;) {
    const builds: Json[] = (
      await m.asc.call(`/v1/builds?filter[app]=${aid}&filter[preReleaseVersion.version]=${version}&limit=10`)
    ).data;
    if (builds.some(b => b.attributes?.processingState === 'VALID')) break;
    const seen = builds.map(b => `${b.attributes?.version} ${b.attributes?.processingState}`).join(', ');
    if (m.io.clock.now() >= deadline) {
      m.io.err(`no build of ${version} is VALID yet${seen ? ` (${seen})` : ''} — ${old} stays in review, untouched`);
      return NOT_VALID_YET;
    }
    await m.io.clock.sleep(60_000);
  }

  // 2. The submission that holds it. Checked by its items, not assumed.
  const subs: Json[] = (
    await m.asc.call(`/v1/reviewSubmissions?filter[app]=${aid}&filter[platform]=IOS&filter[state]=${WAITING}&limit=5`)
  ).data;
  let holding: Json;
  for (const s of subs) {
    const items: Json[] = (await m.asc.call(`/v1/reviewSubmissions/${s.id}/items?include=appStoreVersion&limit=20`)).data;
    if (items.some(i => i.relationships?.appStoreVersion?.data?.id === pending.id)) {
      holding = s;
      break;
    }
  }
  if (!holding) throw new AscExit(`${old} shows as waiting for review, but no waiting review submission holds it`);

  if (dry) {
    m.say(`would cancel review submission ${holding.id} (${old}) and rename that version ${version}`);
    return 0;
  }
  await m.asc.patch(`/v1/reviewSubmissions/${holding.id}`, {
    data: { type: 'reviewSubmissions', id: holding.id, attributes: { canceled: true } },
  });
  m.say(`cancelled ${old}'s review submission`);

  // The version is renamed once Apple has let go of it: seconds, usually.
  let state = WAITING;
  for (let i = 0; i < 24 && !RELEASED_BACK.has(state); i++) {
    if (i) await m.io.clock.sleep(5_000);
    state = (await m.asc.call(`/v1/appStoreVersions/${pending.id}`)).data?.attributes?.appStoreState;
  }
  if (!RELEASED_BACK.has(state)) {
    throw new AscExit(`${old}'s submission is cancelled but the version is still ${state} — rename it to ${version} in App Store Connect`);
  }

  // 3. The same version, renamed. A refusal here comes after the cancel,
  // so it says so: the old version is out of the queue, and nothing is in.
  try {
    await m.asc.patch(`/v1/appStoreVersions/${pending.id}`, {
      data: { type: 'appStoreVersions', id: pending.id, attributes: { versionString: version } },
    });
  } catch (e) {
    if (!(e instanceof AscExit)) throw e;
    throw new AscExit(
      `${old}'s submission IS cancelled, and the rename to ${version} was refused (${e.message}) — nothing is in review now. ` +
        `Rename the version in App Store Connect, or submit ${old} again there.`,
    );
  }
  m.say(`renamed ${old} to ${version}`);
  m.say(`  ${old}'s What's New was never shown to anyone: anything in it that is still news belongs in ${version}'s notes`);
  return 0;
}
