/**
 * The release tool's command line.
 *
 *   node --experimental-strip-types --no-warnings scripts/release/main.ts <command>
 *
 *   release X.Y.Z [--dry-run] | release --unreleased
 *   verify vX.Y.Z
 *   catalyst [--check-toolchain]
 *   ios-appstore [--no-upload]
 *   xcode-cloud runs|start|why|shipped|ensure|pause|resume …
 *   appstore-metadata [--dry-run] [--create X.Y.Z]
 *   appstore-replace-pending X.Y.Z [--dry-run] [--wait-min N]
 *   store-notes CODE     each store's What's New names its own platform only (preflight P7c)
 *
 * Nobody is expected to type these: release.sh, verify-release.sh,
 * build-catalyst.sh and build-ios-appstore.sh call them. They are here so
 * each part can also be run, and read, on its own.
 */
import * as path from 'node:path';
import * as os from 'node:os';
import { Asc } from './asc.ts';
import { appstoreMetadataMain } from './appstoreMetadata.ts';
import { buildCatalyst } from './catalyst.ts';
import { replacePendingMain } from './replacePending.ts';
import type { Ctx } from './common.ts';
import { buildIosAppStore } from './iosAppStore.ts';
import type { Io } from './io.ts';
import { realIo } from './io.ts';
import { ReleaseStop, Reporter } from './report.ts';
import { storeNotes } from './preflight.ts';
import { release } from './release.ts';
import { verify } from './verify.ts';
import { xcodeCloudMain } from './xcodeCloud.ts';

export const USAGE = `usage: main.ts release X.Y.Z [--dry-run] | release --unreleased | verify vX.Y.Z
       | catalyst [--check-toolchain] | ios-appstore [--no-upload]
       | xcode-cloud <command> | appstore-metadata [--dry-run] [--create X.Y.Z]
       | appstore-replace-pending X.Y.Z [--dry-run] [--wait-min N] | store-notes CODE`;

/** `--name value` from an argument list. */
export function option(argv: string[], name: string): string | undefined {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
}

function toolCtx(io: Io, root: string, home: string, style: 'release' | 'verify' = 'release'): Ctx {
  return { io, root, home, report: new Reporter(io, style), dryRun: false, wouldDo: [] };
}

async function halted(f: () => Promise<number>): Promise<number> {
  try {
    return await f();
  } catch (e) {
    if (e instanceof ReleaseStop) return 1;
    throw e;
  }
}

export async function main(io: Io, root: string, home: string, argv: string[]): Promise<number> {
  const [cmd, ...rest] = argv;
  const ascCtx = () => ({ asc: new Asc(io, home), io, root, say: (l: string) => io.out(l) });
  switch (cmd) {
    case 'release':
      return release(io, root, home, rest);
    case 'verify':
      if (!rest[0]) {
        io.err('usage: verify-release.sh vX.Y.Z');
        return 1;
      }
      return halted(() => verify(toolCtx(io, root, home, 'verify'), rest[0], { self: option(rest, '--self') }));
    case 'catalyst':
      return halted(() => buildCatalyst(toolCtx(io, root, home), rest));
    case 'ios-appstore':
      return halted(() => buildIosAppStore(toolCtx(io, root, home), rest));
    case 'xcode-cloud':
      return xcodeCloudMain(ascCtx(), rest);
    case 'appstore-metadata':
      return appstoreMetadataMain(ascCtx(), rest);
    case 'appstore-replace-pending':
      return replacePendingMain(ascCtx(), rest);
    case 'store-notes': {
      // One line: the ✓'s words or the stop's, and the status says which.
      const ctx: Ctx = { ...toolCtx(io, root, home), report: new Reporter(io, 'release', true) };
      const code = Number(rest[0]);
      try {
        storeNotes(ctx, { version: '', tag: '', oldVersion: '', oldCode: code - 1, code });
      } catch (e) {
        if (!(e instanceof ReleaseStop)) throw e;
        io.out(e.message);
        return 1;
      }
      io.out(ctx.report.outcomes.at(-1)?.text ?? '');
      return 0;
    }
    default:
      io.err(USAGE);
      return cmd === '--help' || cmd === '-h' ? 0 : 1;
  }
}

// Run only as a program, never when a test imports this file.
const invokedAs = process.argv[1] ?? '';
if (/scripts[\\/]release[\\/]main\.ts$/.test(invokedAs)) {
  const root = path.resolve(path.dirname(invokedAs), '..', '..');
  // Exit once the output is flushed, rather than when the event loop is
  // empty: a request still open must not hold the release. (A pipe on macOS is
  // written asynchronously, hence the callback rather than a bare exit.)
  const finish = (code: number) => process.stdout.write('', () => process.exit(code));
  main(realIo(), root, os.homedir(), process.argv.slice(2)).then(finish, e => {
    process.stderr.write(`${e instanceof Error ? e.stack ?? e.message : String(e)}\n`);
    finish(1);
  });
}
