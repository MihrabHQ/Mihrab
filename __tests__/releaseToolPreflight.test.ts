/**
 * Preflight, ported (scripts/release/preflight.ts), run against a fake
 * machine. These are the behavioural tests that replace the shell's
 * grep-the-source ones at the switch-over: each gate is handed the answer
 * that should stop it, and the answer that should not, and says what the
 * shell said.
 */
import {
  caskGate,
  catalystToolchain,
  ciOnMain,
  methodsAreCurrent,
  releaseChecksGreen,
  releaseChecksStarted,
  cycleTouched,
  lessonGate,
  notBehindOrigin,
  onMainAndClean,
  playNotes,
  appNotes,
  storeNotes,
  preflight,
  readRelease,
  tagFree,
  tests,
  toolsPresent,
  unfilledLesson,
  versionMoves,
  xcodeCloudIdle,
} from '../scripts/release/preflight.ts';
import { Asc } from '../scripts/release/asc.ts';
import { GOOD_CASK, GRADLE, ROOT, TAP, World, lines, stopOf } from './fixtures/releaseWorld';

const rel = { version: '2.28.0', tag: 'v2.28.0', oldVersion: '2.27.1', oldCode: 282, code: 283 };

function world() {
  const w = new World();
  w.file(`${ROOT}/android/app/build.gradle`, GRADLE);
  return w;
}

describe('the release being cut', () => {
  it('reads the old version and code from build.gradle and counts up by one', () => {
    const w = world();
    expect(readRelease(w.ctx(), '2.28.0')).toEqual(rel);
  });

  it('steps over the codes internal test builds spent on Play', () => {
    const w = world();
    w.file(`${ROOT}/android/play-internal-codes.txt`, '# spent on the internal track\n283 2026-12-11 abc1234\n284 2026-12-12 def5678\n');
    expect(readRelease(w.ctx(), '2.28.0')).toEqual({ ...rel, code: 285 });
  });

  it('counts up by one when every internal build is older than the shipped release', () => {
    const w = world();
    w.file(`${ROOT}/android/play-internal-codes.txt`, '279 2026-11-01 abc1234\n');
    expect(readRelease(w.ctx(), '2.28.0')).toEqual(rel);
  });
});

describe('P1 tools', () => {
  it('stops on the first tool missing, by name', async () => {
    const w = world().on('/bin/sh -c command -v', c => ({ code: c.line.endsWith('python3') ? 1 : 0 }));
    expect(await stopOf(() => toolsPresent(w.ctx()))).toBe('python3 is not installed');
  });
});

describe('P2 the Catalyst toolchain is asked for in preflight (2.22.0)', () => {
  it('passes with the selected Xcode and says which', async () => {
    const w = world().on('xcodebuild -version', { stdout: 'Xcode 27.0\nBuild version 27A1\n' });
    const ctx = w.ctx();
    await catalystToolchain(ctx);
    expect(lines(ctx)).toEqual(['ok P2 Catalyst toolchain: Xcode 27.0']);
  });

  it('stops when no Xcode runs', async () => {
    const w = world().on('xcodebuild -version', { code: 1 });
    expect(await stopOf(() => catalystToolchain(w.ctx()))).toBe(
      'no working Xcode for the Catalyst build — see above',
    );
  });

  it('is not asked at all under SKIP_CATALYST=1', async () => {
    const w = world();
    w.env.SKIP_CATALYST = '1';
    await catalystToolchain(w.ctx());
    expect(w.calls).toEqual([]);
  });

  it('names a CATALYST_DEVELOPER_DIR that is not there', async () => {
    const w = world();
    w.env.CATALYST_DEVELOPER_DIR = '/Applications/Xcode-beta.app/Contents/Developer';
    const ctx = w.ctx();
    expect(await stopOf(() => catalystToolchain(ctx))).toBeDefined();
    expect(w.err.join('\n')).toContain('CATALYST_DEVELOPER_DIR is not a directory');
  });
});

describe('P3 on main, tracked files clean', () => {
  it('refuses another branch', async () => {
    const w = world().on('git rev-parse --abbrev-ref HEAD', { stdout: 'rewrite\n' });
    expect(await stopOf(() => onMainAndClean(w.ctx()))).toBe('not on main');
  });

  it('refuses tracked changes, and lists them, but not untracked files', async () => {
    const w = world()
      .on('git rev-parse --abbrev-ref HEAD', { stdout: 'main\n' })
      .on('git status --porcelain', { stdout: ' M android/app/build.gradle\n' })
      .on('git status --short', { stdout: ' M android/app/build.gradle\n' });
    expect(await stopOf(() => onMainAndClean(w.ctx()))).toBe(
      'working tree has tracked changes — commit or stash them first',
    );
    expect(w.out).toContain('     M android/app/build.gradle');
    expect(w.ran('git status --porcelain')[0].args).toContain('--untracked-files=no');
  });

  it('puts back the privacy manifest a pod install reorders, rather than stopping on it', async () => {
    const w = world()
      .on('git rev-parse --abbrev-ref HEAD', { stdout: 'main\n' })
      .on('git diff --name-only HEAD --', { stdout: 'ios/PrayerApp/PrivacyInfo.xcprivacy\n' })
      .on('git checkout HEAD --', {})
      .on('git status --porcelain', {});
    const ctx = w.ctx();
    await onMainAndClean(ctx);
    expect(w.ran('git checkout HEAD --')[0].args).toEqual(['checkout', 'HEAD', '--', 'ios/PrayerApp/PrivacyInfo.xcprivacy']);
    expect(lines(ctx)).toEqual([
      'ok P3 put back what a build rewrites: ios/PrayerApp/PrivacyInfo.xcprivacy',
      'ok P3 on main, tracked files clean',
    ]);
  });
});

describe('P4 not behind origin', () => {
  it('stops when origin/main has commits main does not (the dataset bot)', async () => {
    const w = world()
      .on('git fetch --quiet origin', {})
      .on('git rev-list main..origin/main', { stdout: 'abc123\n' });
    expect(await stopOf(() => notBehindOrigin(w.ctx()))).toBe(
      'origin/main has commits main does not — pull first',
    );
  });

  it('fast-forwards a main that is only behind — the commonest stop of all', async () => {
    const w = world()
      .on('git fetch --quiet origin', {})
      .on('git rev-list main..origin/main', { stdout: 'abc123\ndef456\n' })
      .on('git rev-list origin/main..main', {})
      .on('git status --porcelain', {})
      .on('git rev-parse --abbrev-ref HEAD', { stdout: 'main\n' })
      .on('git diff --name-only main origin/main', {})
      .on('git merge --ff-only', {});
    const ctx = w.ctx();
    await notBehindOrigin(ctx);
    expect(w.ran('git merge --ff-only')).toHaveLength(1);
    expect(lines(ctx)).toEqual(['ok P4 main brought up to date with origin (2 commits)']);
  });

  it('still stops when main has its own commits, or uncommitted changes', async () => {
    for (const [ahead, dirty] of [['f00\n', ''], ['', ' M src/App.tsx\n']]) {
      const w = world()
        .on('git fetch --quiet origin', {})
        .on('git rev-list main..origin/main', { stdout: 'abc123\n' })
        .on('git rev-list origin/main..main', { stdout: ahead })
        .on('git status --porcelain', { stdout: dirty })
        .on('git rev-parse --abbrev-ref HEAD', { stdout: 'main\n' });
      expect(await stopOf(() => notBehindOrigin(w.ctx()))).toBe('origin/main has commits main does not — pull first');
      expect(w.ran('git merge')).toHaveLength(0);
    }
  });

  it('stops when origin moved the version under it — the run read the old one', async () => {
    const w = world()
      .on('git fetch --quiet origin', {})
      .on('git rev-list main..origin/main', { stdout: 'abc123\n' })
      .on('git rev-list origin/main..main', {})
      .on('git status --porcelain', {})
      .on('git rev-parse --abbrev-ref HEAD', { stdout: 'main\n' })
      .on('git diff --name-only main origin/main', { stdout: 'android/app/build.gradle\n' })
      .on('git merge --ff-only', {});
    expect(await stopOf(() => notBehindOrigin(w.ctx()))).toBe(
      'main was brought up to date and android/app/build.gradle changed with it — run the release again',
    );
  });

  it('stops when origin cannot be reached', async () => {
    const w = world().on('git fetch', { code: 128 });
    expect(await stopOf(() => notBehindOrigin(w.ctx()))).toBe('cannot reach origin');
  });
});

describe('P5 the tag is free — a pushed tag is never moved', () => {
  it('stops on a local tag', async () => {
    const w = world().on('git rev-parse v2.28.0', { stdout: 'abc\n' });
    expect(await stopOf(() => tagFree(w.ctx(), rel))).toBe('tag v2.28.0 already exists locally');
  });

  it('stops on a remote tag, read from captured output', async () => {
    const w = world()
      .on('git rev-parse v2.28.0', { code: 128 })
      .on('git ls-remote', { stdout: 'abc\trefs/tags/v2.28.0\n' });
    expect(await stopOf(() => tagFree(w.ctx(), rel))).toBe(
      'tag v2.28.0 already exists on origin — pick the next version',
    );
  });

  it('passes when neither has it', async () => {
    const w = world().on('git rev-parse v2.28.0', { code: 128 }).on('git ls-remote', {});
    const ctx = w.ctx();
    await tagFree(ctx, rel);
    expect(lines(ctx)).toEqual(['ok P5 v2.28.0 is free']);
  });
});

describe('P6 the version moves', () => {
  it('refuses the version already in the tree', () => {
    const w = world();
    expect(() => versionMoves(w.ctx(), { ...rel, version: '2.27.1' })).toThrow('version is already 2.27.1');
  });
});

describe("P7 Play's 500-character limit, before the tag (2.13.0, 2.26.0)", () => {
  const notes = (w: World, texts: Record<string, string>) => {
    for (const [loc, t] of Object.entries(texts)) {
      w.file(`${ROOT}/fastlane/metadata/android/${loc}/changelogs/283.txt`, t);
    }
  };

  it('counts characters, not bytes: 500 Arabic letters fit', () => {
    const w = world();
    notes(w, { 'en-US': 'x'.repeat(500), 'sv-SE': 'å'.repeat(500), ar: 'ب'.repeat(500) });
    const ctx = w.ctx();
    playNotes(ctx, rel);
    expect(lines(ctx)).toEqual([
      'ok P7 release notes for en-US (500 chars)',
      'ok P7 release notes for sv-SE (500 chars)',
      'ok P7 release notes for ar (500 chars)',
    ]);
  });

  it('stops on the Swedish note at 503', () => {
    const w = world();
    notes(w, { 'en-US': 'x', 'sv-SE': 'å'.repeat(503), ar: 'x' });
    expect(() => playNotes(w.ctx(), rel)).toThrow(
      "sv-SE/changelogs/283.txt is 503 characters — Play's limit is 500",
    );
  });

  it('stops on a missing note for the NEW versionCode', () => {
    const w = world();
    notes(w, { 'en-US': 'x', 'sv-SE': 'x' });
    expect(() => playNotes(w.ctx(), rel)).toThrow('missing release notes: ar/changelogs/283.txt');
  });
});

describe("P7 each store's What's New names its own platform and no other", () => {
  const play = (w: World, text: string) => {
    for (const loc of ['en-US', 'sv-SE', 'ar']) w.file(`${ROOT}/fastlane/metadata/android/${loc}/changelogs/283.txt`, text);
    return w;
  };
  const ios = (w: World, loc: string, text: string) => w.file(`${ROOT}/fastlane/metadata/ios/${loc}/changelogs/283.txt`, text);

  it.each([
    ['• iPhone: the Dynamic Island shows the next prayer.', 'iPhone'],
    ['• Faster on iOS and Android.', 'iOS'],
    ['• Mac: the menu bar item is back.', 'Mac'],
    ['• CarPlay.', 'CarPlay'],
    ['• Also on the App Store.', 'App Store'],
    ['• Windows: install with winget.', 'Windows'],
    ['• آيفون: النشاط المباشر.', 'آيفون'],
    ['• على ماك: شريط القوائم.', 'ماك'],
  ])("Play's note is stopped on %s", (line, named) => {
    const w = play(world(), `• Qatar offline.\n${line}`);
    expect(() => storeNotes(w.ctx(), rel)).toThrow(`en-US/changelogs/283.txt names "${named}"`);
  });

  it("Play's note may name Android, and words that only look like a platform pass", () => {
    const w = play(world(), '• Android: choose the app\'s icon.\n• En macka. Machine. Pineapple. Biosphere.\n• أماكن الصلاة.\n• The preferred time window.');
    expect(() => storeNotes(w.ctx(), rel)).not.toThrow();
  });

  it("with no note of its own, the App Store gets Play's without the lines about Android", () => {
    const w = play(world(), '• Qatar offline.\n• Android: choose the icon.');
    const ctx = w.ctx();
    storeNotes(ctx, rel);
    expect(lines(ctx)).toEqual(["ok P7 App Store What's New: Play's notes, with the lines about Android left out"]);
  });

  it('stops when that leaves nothing: Apple wants What\'s New on an update', () => {
    const w = play(world(), '• Android: choose the icon.');
    expect(() => storeNotes(w.ctx(), rel)).toThrow(/nothing left once the lines about Android are out/);
  });

  it("an App Store note of its own answers for an Android-only Play note", () => {
    const w = ios(play(world(), '• Android: choose the icon.'), 'en-US', '• iPhone: the next prayer on the CarPlay Dashboard.');
    const ctx = w.ctx();
    storeNotes(ctx, rel);
    expect(lines(ctx)).toEqual(["ok P7 App Store What's New: its own note in 1 language, Play's for the rest"]);
  });

  it('an App Store note that names Android, Windows or Play is a stop, not a line dropped', () => {
    for (const [line, named] of [['• As on Android.', 'Android'], ['• Also for Windows.', 'Windows'], ['• Like on Google Play.', 'Google Play']]) {
      const w = ios(play(world(), '• Qatar offline.'), 'sv', `• Qatar offline.\n${line}`);
      expect(() => storeNotes(w.ctx(), rel)).toThrow(`ios/sv/changelogs/283.txt names "${named}"`);
    }
  });

  it('stops on a character App Store Connect refuses the listing for', () => {
    const w = world().file(`${ROOT}/fastlane/metadata/ios/en-US/changelogs/283.txt`, '• The ✕ can be pressed again.\n');
    expect(() => storeNotes(w.ctx(), rel)).toThrow('ios/en-US/changelogs/283.txt has "✕", which App Store Connect does not take');
  });

  it("holds an App Store note to Apple's 4000 characters", () => {
    const w = ios(play(world(), '• Qatar offline.'), 'ar-SA', 'ب'.repeat(4001));
    expect(() => storeNotes(w.ctx(), rel)).toThrow("ios/ar-SA/changelogs/283.txt is 4001 characters — the App Store's limit is 4000");
  });
});

describe('P7 the in-app note', () => {
  it('passes when the English in-app note exists', () => {
    const w = world();
    w.file(`${ROOT}/release-notes/en/283.txt`, '• A change\n');
    const ctx = w.ctx();
    appNotes(ctx, rel);
    expect(lines(ctx)).toEqual(['ok P7 in-app release notes for en']);
  });

  it('stops when it is missing, because Play\'s 500 characters leave most of a release out', () => {
    expect(() => appNotes(world().ctx(), rel)).toThrow('missing in-app release notes: release-notes/en/283.txt');
  });
});

describe('P8 the cask keeps the widgets through an upgrade', () => {
  it('passes the legacy postflight with chronod and pluginkit', () => {
    const w = world().file(TAP, GOOD_CASK);
    const ctx = w.ctx();
    caskGate(ctx, rel);
    expect(lines(ctx)).toEqual([
      'ok P8 cask restarts chronod after install (legacy, unsandboxed postflight)',
      'ok P8 cask re-registers the widget extension',
    ]);
  });

  it('rejects postflight_steps, whose sandboxed run step cannot register the extension (2026-09-14)', () => {
    const w = world().file(TAP, GOOD_CASK.replace('postflight do', 'postflight_steps do'));
    expect(() => caskGate(w.ctx(), rel)).toThrow(/cask uses postflight_steps/);
  });

  it('does not take a comment that mentions the words for the block', () => {
    const cask = GOOD_CASK.replace('  postflight do', '  # postflight do is required\n  preflight do');
    const w = world().file(TAP, cask);
    expect(() => caskGate(w.ctx(), rel)).toThrow('cask has no chronod postflight — Macs upgrading to v2.28.0 would freeze their widgets');
  });

  it('stops without pluginkit, after the chronod ✓', () => {
    const w = world().file(TAP, GOOD_CASK.replace(/.*pluginkit.*\n/, ''));
    const ctx = w.ctx();
    expect(() => caskGate(ctx, rel)).toThrow(/would LOSE their widgets/);
    expect(lines(ctx)[0]).toMatch(/^ok P8 cask restarts chronod/);
  });

  it('stops when there is no tap to bump', () => {
    const w = world();
    expect(() => caskGate(w.ctx(), rel)).toThrow(`cask not found at ${TAP} — clone the tap before releasing`);
  });

  it('warns, and checks nothing, under SKIP_CATALYST=1', () => {
    const w = world();
    w.env.SKIP_CATALYST = '1';
    const ctx = w.ctx();
    caskGate(ctx, rel);
    expect(lines(ctx)).toEqual([
      'warn P8 SKIP_CATALYST=1 — no Mac build, no Mac asset, no cask bump',
      'warn P8   Mac users stay on whatever the cask says today; only Android and iOS move',
    ]);
  });
});

describe('P9 the last lesson is written', () => {
  const journal = (tail: string) =>
    `# Release log\n\nA release leaves \`**Lesson:** _(unfilled)_\` when …\n\n## 2.27.0 (281)\n\n**Lesson:** none needed.\n${tail}`;

  it('matches only a whole line — the header quotes the marker', () => {
    expect(unfilledLesson(journal(''))).toBeNull();
  });

  it('an unwritten lesson is a reminder, not a stop — it stopped eight releases that had done nothing wrong', () => {
    const w = world().file(`${ROOT}/docs/release-log.md`, journal('\n## 2.27.1 (282)\n\nChanged…\n\n**Lesson:** _(unfilled)_\n'));
    const ctx = w.ctx();
    expect(() => lessonGate(ctx)).not.toThrow();
    expect(lines(ctx)).toEqual([
      "warn P9 the last release's lesson is unwritten — fill in its '**Lesson:**' line in docs/release-log.md when you can",
    ]);
  });
});

describe('P10 CI on main is not already red', () => {
  const gh = (w: World, row: string) => w.on('gh run list', { stdout: `${row}\n` });

  it('reads the last COMPLETED run, not the newest', async () => {
    const w = gh(world(), 'success|Release 2.27.1 (282)|https://x/1');
    const ctx = w.ctx();
    await ciOnMain(ctx);
    expect(w.ran('gh run list')[0].args).toEqual(
      expect.arrayContaining(['--workflow=ci.yml', '--branch', 'main', '--status', 'completed']),
    );
    expect(lines(ctx)).toEqual(['ok P10 CI on main is success']);
  });

  it('treats no completed runs as a fresh clone, not a failure', async () => {
    const w = gh(world(), '');
    const ctx = w.ctx();
    await ciOnMain(ctx);
    expect(lines(ctx)).toEqual(['ok P10 CI on main is not reporting (no completed runs)']);
  });

  it.each(['failure', 'cancelled', 'timed_out', 'action_required'])('stops on %s', async c => {
    const w = gh(world(), `${c}|Fix | the thing|https://x/2`);
    expect(await stopOf(() => ciOnMain(w.ctx()))).toBe(
      `CI on main last concluded '${c}' on "Fix " — fix it before releasing on top of it: https://x/2`,
    );
  });
});

describe('P10 the release checks are green on the very commit', () => {
  const jobs = (steps: object[]) => ({ stdout: JSON.stringify({ jobs: [{ name: 'CI / jest 1/4', conclusion: 'success', steps: [{}] }, { name: 'Native / Mac Catalyst', conclusion: 'failure', steps }] }) });
  const run = (o: object) => ({ databaseId: 5, status: 'completed', conclusion: 'success', url: 'https://x/5', ...o });
  const at = (...lists: object[][]) => {
    let i = 0;
    return world()
      .on('git rev-parse HEAD', { stdout: 'c0ffee1234\n' })
      .on('gh workflow run', {})
      .on('gh run view', jobs([{ name: 'Build', conclusion: 'failure' }]))
      .on('gh run list', () => ({ stdout: JSON.stringify(lists[Math.min(i++, lists.length - 1)]) }));
  };
  const green = 'ok P10 the release checks are green on c0ffee1: CI, Android, iOS, the Mac, desktop and web';

  it('green there already: nothing is started', async () => {
    const w = at([run({})]);
    const ctx = w.ctx();
    await releaseChecksStarted(ctx);
    await releaseChecksGreen(ctx);
    expect(w.ran('gh workflow run')).toHaveLength(0);
    expect(w.ran('gh run list')[0].args).toEqual(expect.arrayContaining(['--workflow=release-checks.yml', '--commit', 'c0ffee1234']));
    expect(lines(ctx)).toEqual([green]);
  });

  it('not run there: started, and waited for', async () => {
    const w = at([], [run({ status: 'in_progress', conclusion: '' })], [run({})]);
    const ctx = w.ctx();
    await releaseChecksStarted(ctx);
    await releaseChecksGreen(ctx);
    expect(w.ran('gh workflow run').map(r => r.args)).toEqual([['workflow', 'run', 'release-checks.yml', '--ref', 'main']]);
    expect(w.slept).toBe(60_000);
    expect(lines(ctx)).toEqual(['ok P10 the release checks are started on c0ffee1', green]);
  });

  it('a commit that only moved the downloaded tables stands on the checks of the one before it, and no other does', async () => {
    const pushed = (file: string) =>
      at([], [run({})]).on('git diff --name-only c0ffee1234^ c0ffee1234', { stdout: `${file}\n` }).on('git rev-parse c0ffee1234^', { stdout: 'beef5678\n' });
    const w = pushed('data/prayer-times/namazvakti/v1/index.json');
    const ctx = w.ctx();
    await releaseChecksStarted(ctx);
    expect(w.ran('gh workflow run')).toHaveLength(0);
    expect(w.ran('gh run list').map(r => r.args[r.args.indexOf('--commit') + 1])).toEqual(['c0ffee1234', 'beef5678']);
    // A table the app is built with is not one of them.
    const built = pushed('src/providers/data/muisSeed.json');
    await releaseChecksStarted(built.ctx());
    expect(built.ran('gh workflow run')).toHaveLength(1);
  });

  it('stops on a red one, before jest and after it', async () => {
    const w = at([run({ conclusion: 'cancelled' }), run({ conclusion: 'failure' })]);
    const says = 'the release checks failed on c0ffee1 — fix it first: https://x/5';
    expect(await stopOf(() => releaseChecksStarted(w.ctx()))).toBe(says);
    expect(await stopOf(() => releaseChecksGreen(w.ctx()))).toBe(says);
  });

  it('one GitHub had no Mac for is waited for, not called broken: it is run again by itself', async () => {
    const w = at([run({ conclusion: 'failure' })], [run({ conclusion: 'failure' })], [run({})]).on('gh run view', jobs([]));
    const ctx = w.ctx();
    await releaseChecksGreen(ctx);
    expect(w.ran('gh workflow run')).toHaveLength(0);
    expect(lines(ctx)).toEqual([green]);
  });

  it('one that was cancelled is started again, once, and a queue that does not move is given up on', async () => {
    const w = at([run({ conclusion: 'cancelled' })]);
    expect(await stopOf(() => releaseChecksGreen(w.ctx()))).toContain('have not finished in 3 hours');
    expect(w.ran('gh workflow run')).toHaveLength(1);
  });

  it('starts nothing in a dry run, and says so', async () => {
    const w = at([]);
    const ctx = w.ctx({ dryRun: true });
    await releaseChecksStarted(ctx);
    await releaseChecksGreen(ctx);
    expect(w.ran('gh workflow run')).toHaveLength(0);
    expect(lines(ctx)[0]).toContain('the release checks have not run on c0ffee1 yet');
  });
});

describe('P11 tests', () => {
  it('runs jest with NODE_ENV=test, then tsc, then what the compiler draws', async () => {
    const w = world().on('npx jest', {}).on('npx tsc', {}).on('node tools/compiler', {});
    const ctx = w.ctx();
    await tests(ctx);
    expect(w.ran('npx jest')[0].opts.env).toEqual({ NODE_ENV: 'test' });
    expect(lines(ctx)).toEqual(['ok P11 jest', 'ok P11 tsc', 'ok P11 compiled draws what the code as written draws']);
  });

  it('stops where compiled and as written differ; a compiler not yet lived with is said, not held', async () => {
    const differs = world().on('npx jest', {}).on('npx tsc', {}).on('node tools/compiler-differential.ts', { code: 1 });
    expect(await stopOf(() => tests(differs.ctx()))).toBe("compiled and as written differ — run 'node tools/compiler-differential.ts'");
    const w = world().on('npx jest', {}).on('npx tsc', {}).on('node tools/compiler-differential.ts', {})
      .on('node tools/compiler-soak.ts --check', { code: 1, stderr: '✗ what is compiled has changed since 2026-11-25\n' });
    const ctx = w.ctx();
    await tests(ctx);
    expect(lines(ctx).at(-1)).toBe('warn P11 the React Compiler: what is compiled has changed since 2026-11-25');
  });

  it('stops on jest before running tsc', async () => {
    const w = world().on('npx jest', { code: 1 }).on('npx tsc', {});
    expect(await stopOf(() => tests(w.ctx()))).toBe("jest failed — run 'NODE_ENV=test npx jest'");
    expect(w.ran('npx tsc')).toHaveLength(0);
  });
});

describe("P13 the methods are mihrab-methods' of today", () => {
  const beside = () => world().file(`${ROOT}/../mihrab-methods/.git`, '');
  it('passes on a checkout that is current and copies that match', async () => {
    const ctx = beside().on('git fetch', {}).on('git rev-list', { stdout: '' }).on('node', {}).ctx();
    await methodsAreCurrent(ctx);
    expect(lines(ctx)).toEqual(["ok P13 methods and correction lists match mihrab-methods' main"]);
  });
  it('stops on a checkout that is behind (Bulgaria r2, 8 December 2026)', async () => {
    const w = beside().on('git fetch', {}).on('git rev-list', { stdout: 'abc\n' });
    expect(await stopOf(() => methodsAreCurrent(w.ctx()))).toMatch(/^\.\.\/mihrab-methods is behind its origin/);
  });
  it('stops on copies that differ', async () => {
    const w = beside().on('git fetch', {}).on('git rev-list', { stdout: '' }).on('node', { code: 1 });
    expect(await stopOf(() => methodsAreCurrent(w.ctx()))).toMatch(/differ from \.\.\/mihrab-methods/);
  });
  it('says so where there is no checkout, and goes on', async () => {
    const ctx = world().ctx();
    await methodsAreCurrent(ctx);
    expect(lines(ctx)[0]).toMatch(/^warn P13 no \.\.\/mihrab-methods checkout/);
  });
});

describe('P12 no Xcode Cloud run in flight (2.12.0)', () => {
  const asc = (w: World, progress: string, message = 'Release 2.27.1 (282)') => {
    w.file(`/home/mac/.config/mihrab/asc.json`, JSON.stringify({ keyPath: '/k.p8', keyId: 'K', issuerId: 'I' }));
    w.file('/k.p8', require('crypto').generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ type: 'pkcs8', format: 'pem' }));
    w.url('https://api.appstoreconnect.apple.com/v1/ciProducts?limit=10', { text: JSON.stringify({ data: [{ id: 'P' }] }) });
    w.url('https://api.appstoreconnect.apple.com/v1/ciProducts/P/buildRuns?limit=1&sort=-number', {
      text: JSON.stringify({
        data: [{ id: 'r', attributes: { number: 740, executionProgress: progress, sourceCommit: { commitSha: 'feedbeef', message } } }],
      }),
    });
  };

  it('stops while a run is RUNNING', async () => {
    const w = world();
    asc(w, 'RUNNING');
    expect(await stopOf(() => xcodeCloudIdle(w.ctx()))).toMatch(/already in flight/);
  });

  it('passes on a finished run', async () => {
    const w = world();
    asc(w, 'COMPLETE');
    const ctx = w.ctx();
    await xcodeCloudIdle(ctx);
    expect(lines(ctx)).toEqual(['ok P12 no Xcode Cloud run in flight']);
  });

  it('reads the run’s state, not its commit message: "RUNNING" in a title is not a run in flight', async () => {
    const w = world();
    asc(w, 'COMPLETE', 'Show the RUNNING and PENDING states on the timer');
    const ctx = w.ctx();
    await xcodeCloudIdle(ctx);
    expect(lines(ctx)).toEqual(['ok P12 no Xcode Cloud run in flight']);
  });

  it('passes when App Store Connect cannot be asked at all, as the shell did', async () => {
    const w = world();
    const ctx = w.ctx();
    await xcodeCloudIdle(ctx);
    expect(lines(ctx)).toEqual(['ok P12 no Xcode Cloud run in flight']);
  });
});

describe('App Store Connect in a bad moment (scripts/release/asc.ts)', () => {
  const at = (w: World, statuses: number[]) => {
    w.file('/home/mac/.config/mihrab/asc.json', JSON.stringify({ keyPath: '/k.p8', keyId: 'K', issuerId: 'I' }));
    w.file('/k.p8', require('crypto').generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ type: 'pkcs8', format: 'pem' }));
    let i = 0;
    w.url('https://api.appstoreconnect.apple.com/v1/x', () => ({ status: statuses[Math.min(i++, statuses.length - 1)], text: '{"data":1}' }));
    return new Asc(w.io(), '/home/mac');
  };

  it('asks again on 503, twice, and has its answer', async () => {
    const w = world();
    expect(await at(w, [503, 503, 200]).call('/v1/x')).toEqual({ data: 1 });
    expect(w.slept).toBe(25_000);
  });

  it('gives up after four, and not before', async () => {
    const w = world();
    await expect(at(w, [502]).patch('/v1/x', {})).rejects.toThrow('HTTP 502');
    expect(w.requests).toHaveLength(4);
  });

  it('never POSTs again what may have arrived, only what was turned away', async () => {
    const w = world();
    await expect(at(w, [500]).call('/v1/x', { a: 1 })).rejects.toThrow('HTTP 500');
    expect(w.requests).toHaveLength(1);
    const v = world();
    await at(v, [429, 201]).call('/v1/x', { a: 1 });
    expect(v.requests).toHaveLength(2);
  });
});

describe('which files count as the release cycle', () => {
  it('diffs the cycle paths from the last tag', async () => {
    const w = world()
      .on('git describe', { stdout: 'v2.27.1\n' })
      .on('git diff --name-only v2.27.1..HEAD', { stdout: 'scripts/release.sh\n' });
    expect(await cycleTouched(w.ctx())).toBe('scripts/release.sh');
    const args = w.ran('git diff')[0].args;
    expect(args).toContain('docs/DISTRIBUTION.md');
    expect(args).not.toContain('fastlane');
  });
});

describe('the whole preflight, in order', () => {
  it('lists every quick problem at once, and runs no tests', async () => {
    const w = world()
      .on('/bin/sh -c command -v', {})
      .on('xcodebuild -version', { stdout: 'Xcode 27.0' })
      .on('git rev-parse --abbrev-ref HEAD', { stdout: 'main' })
      .on('git status', {})
      .on('git fetch', {})
      .on('git rev-list main..origin/main', {})
      .on('git rev-parse v2.28.0', { code: 128 })
      .on('git ls-remote', {});
    // No notes and no tap: all three found in one run (2.34.0 took four).
    const ctx = w.ctx();
    expect(await stopOf(() => preflight(ctx, rel))).toBe(
      '3 things to fix before releasing: missing release notes: en-US/changelogs/283.txt; ' +
        'missing in-app release notes: release-notes/en/283.txt; ' +
        'cask not found at /home/mac/git/homebrew-tap/Casks/mihrab.rb — clone the tap before releasing',
    );
    expect(w.out).toContain('    • missing in-app release notes: release-notes/en/283.txt');
    expect(w.ran('npx')).toHaveLength(0);
  });
});
