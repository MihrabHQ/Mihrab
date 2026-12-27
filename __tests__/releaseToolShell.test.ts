/**
 * The four scripts people type, run rather than read: copied into a scratch
 * tree whose scripts/release/main.ts is a stub that writes down what it was
 * handed. Each hands over its arguments, keeps the exit status, and says what
 * is wrong on a Node too old to run the tool; release.sh also refuses a shell
 * that will not outlive it.
 */
import { spawnSync } from 'child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import os from 'os';
import path from 'path';

const REPO = path.join(__dirname, '..');
const [major, minor] = process.versions.node.split('.').map(Number);
const canStrip = major > 22 || (major === 22 && minor >= 6);
const d = canStrip ? describe : describe.skip;

const STUB = `import { appendFileSync } from 'node:fs';
const argv = process.argv.slice(2);
appendFileSync(process.env.STUB_OUT as string, JSON.stringify({ argv }) + '\\n');
console.log('stub ' + argv[0]);
process.exit(Number(process.env.STUB_EXIT ?? 0));
`;

/** A scratch repo holding copies of the two scripts and the stub. */
function scratch() {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'mihrab-shell-'));
  const scripts = path.join(dir, 'scripts');
  mkdirSync(path.join(scripts, 'release'), { recursive: true });
  for (const f of ['release.sh', 'verify-release.sh', 'build-catalyst.sh', 'build-ios-appstore.sh']) {
    copyFileSync(path.join(REPO, 'scripts', f), path.join(scripts, f));
    chmodSync(path.join(scripts, f), 0o755);
  }
  writeFileSync(path.join(scripts, 'release', 'package.json'), '{"type":"module"}\n');
  writeFileSync(path.join(scripts, 'release', 'main.ts'), STUB);
  writeFileSync(path.join(scripts, 'xcode-cloud.py'), '');
  mkdirSync(path.join(dir, 'android', 'app'), { recursive: true });
  writeFileSync(path.join(dir, 'android', 'app', 'build.gradle'), 'versionCode 282\nversionName "2.27.1"\n');
  const bin = path.join(dir, 'bin');
  mkdirSync(bin);
  const home = path.join(dir, 'home');
  mkdirSync(home);
  const out = path.join(dir, 'stub.jsonl');
  return {
    dir,
    bin,
    /** A fake command on PATH, ahead of the real one. */
    fake(name: string, body: string) {
      writeFileSync(path.join(bin, name), `#!/bin/bash\n${body}\n`);
      chmodSync(path.join(bin, name), 0o755);
    },
    run(script: string, args: string[], env: Record<string, string> = {}) {
      // No terminal here, so RELEASE_ANYWHERE=1 lets release.sh past its
      // own-session guard; the guard's test below takes it away. STY and
      // TMUX are dropped so a runner inside screen or tmux cannot pass it.
      const { STY: _sty, TMUX: _tmux, ...inherited } = process.env;
      const r = spawnSync('bash', [path.join(scripts, script), ...args], {
        cwd: dir,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...inherited, PATH: `${bin}:${process.env.PATH}`, HOME: home, STUB_OUT: out, NODE_ENV: 'test', RELEASE_ANYWHERE: '1', ...env },
        timeout: 60_000,
      });
      return { status: r.status, text: `${r.stdout}${r.stderr}` };
    },
    stubCalls(): Array<{ argv: string[] }> {
      return existsSync(out) ? readFileSync(out, 'utf8').trim().split('\n').map(l => JSON.parse(l)) : [];
    },
    clean: () => rmSync(dir, { recursive: true, force: true }),
  };
}

d('the work is handed to the TypeScript', () => {
  it('release.sh passes its arguments through and exits with the TypeScript’s status', () => {
    const s = scratch();
    try {
      const r = s.run('release.sh', ['2.28.0', '--dry-run'], { STUB_EXIT: '7' });
      expect(r.status).toBe(7);
      expect(r.text).toContain('stub release');
      expect(s.stubCalls()).toEqual([{ argv: ['release', '2.28.0', '--dry-run'] }]);
    } finally {
      s.clean();
    }
  });

  it('verify-release.sh passes the tag and how it was called', () => {
    const s = scratch();
    try {
      const r = s.run('verify-release.sh', ['v2.28.0'], { STUB_EXIT: '1' });
      expect(r.status).toBe(1);
      const call = s.stubCalls()[0];
      expect(call.argv.slice(0, 3)).toEqual(['verify', 'v2.28.0', '--self']);
      expect(call.argv[3]).toMatch(/scripts\/verify-release\.sh$/);
    } finally {
      s.clean();
    }
  });

  it.each([['build-catalyst.sh', 'catalyst', '--check-toolchain'], ['build-ios-appstore.sh', 'ios-appstore', '--no-upload']])('%s runs %s', (script, cmd, arg) => {
    const s = scratch();
    try {
      expect(s.run(script, [arg], { STUB_EXIT: '3' }).status).toBe(3);
      expect(s.stubCalls()[0].argv).toEqual([cmd, arg]);
    } finally {
      s.clean();
    }
  });

  it.each(['release.sh', 'verify-release.sh', 'build-catalyst.sh', 'build-ios-appstore.sh'])('%s on a Node too old to strip types says so, not "bad option"', script => {
    const s = scratch();
    try {
      s.fake('node', 'case "$1" in -e) exit 1 ;; --version) echo v20.11.0 ;; *) echo "node: bad option: $1" >&2; exit 9 ;; esac');
      const r = s.run(script, ['v2.28.0']);
      expect(r.status).toBe(1);
      expect(r.text).toContain('✗ the release tool needs Node 22.6 or later and this is v20.11.0');
      expect(r.text).not.toContain('bad option');
    } finally {
      s.clean();
    }
  });
});

// 2.45.0: started with `nohup … &` from a shell with no terminal, the
// release died with that shell, mid-tests, with no stop line.
d('release.sh wants a session of its own', () => {
  it('with no terminal and no screen or tmux, it stops before anything and says how to start it', () => {
    const s = scratch();
    try {
      const r = s.run('release.sh', ['2.28.0', '--dry-run'], { RELEASE_ANYWHERE: '', STUB_EXIT: '7' });
      expect(r.status).toBe(1);
      expect(r.text).toContain('no terminal, and not inside screen or tmux');
      expect(r.text).toContain('screen -dmS mihrab-release');
      expect(r.text).toContain('./scripts/release.sh 2.28.0 --dry-run');
      expect(s.stubCalls()).toEqual([]);
    } finally {
      s.clean();
    }
  });

  it('inside screen or tmux it runs', () => {
    const s = scratch();
    try {
      const sessions: Array<Record<string, string>> = [{ STY: '123.mihrab-release' }, { TMUX: '/tmp/tmux-501/default,1,0' }];
      for (const session of sessions) {
        const r = s.run('release.sh', ['2.28.0', '--dry-run'], { RELEASE_ANYWHERE: '', STUB_EXIT: '7', ...session });
        expect(r.status).toBe(7);
      }
      expect(s.stubCalls().length).toBe(2);
    } finally {
      s.clean();
    }
  });

  it('--unreleased only reads, and runs anywhere', () => {
    const s = scratch();
    try {
      const r = s.run('release.sh', ['--unreleased'], { RELEASE_ANYWHERE: '', STUB_EXIT: '0' });
      expect(r.text).not.toContain('no terminal');
      expect(s.stubCalls()).toEqual([{ argv: ['release', '--unreleased'] }]);
    } finally {
      s.clean();
    }
  });
});

d('the TypeScript itself runs under Node', () => {
  const node = (args: string[]) =>
    spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', path.join(REPO, 'scripts/release/main.ts'), ...args], {
      encoding: 'utf8',
      timeout: 60_000,
    });

  it('loads every module and answers --help', () => {
    const r = node(['--help']);
    expect(r.status).toBe(0);
    expect(r.stderr).toContain('usage: main.ts release X.Y.Z');
  });
});

describe('the release tool typechecks as Node will run it', () => {
  it('passes tsc with erasableSyntaxOnly and verbatimModuleSyntax', () => {
    const r = spawnSync(process.execPath, [require.resolve('typescript/bin/tsc'), '-p', path.join(REPO, 'scripts/release')], {
      encoding: 'utf8',
      timeout: 120_000,
    });
    expect(r.stdout + r.stderr).toBe('');
    expect(r.status).toBe(0);
  }, 130_000);
});
