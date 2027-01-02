#!/usr/bin/env node
/**
 * After a method's revision has moved: may the native side still answer for
 * that authority (NativeDays.kt, NativeDays.swift, nativeDays.ts)?
 *
 *   node scripts/ci/native-days.ts <mihrab-methods>
 *
 * Each authority whose revision is not the one compared.json was made for is
 * compared again, every listed place on every certified day, in Kotlin and in
 * Swift (contract-tests/native-methods/README.md). With none off in either it
 * stays on the lists and compared.json says so; else it is taken off all three:
 * its alerts are then made by the app alone, as they were.
 *
 * Where either cannot be RUN here (no compiler, the wrong Java), nothing was
 * compared, so nothing is changed and this exits 2. Taken for a difference, the
 * runner's Java 25 had Indonesia, Kazakhstan and Cape Town off the lists in a
 * pull request (#193, 1 January 2027) though neither side differed.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

type Entry = { revision: number; places: number; days: number; kotlin: number; swift: number };
const ROOT = path.join(import.meta.dirname, '..', '..');
const at = (f: string) => path.join(ROOT, f);
const read = (f: string) => fs.readFileSync(at(f), 'utf8');
const COMPARED = 'contract-tests/native-methods/compared.json';

const methods = process.argv[2];
if (!methods) throw new Error('usage: native-days.ts <mihrab-methods>');

const compared = JSON.parse(read(COMPARED)) as Record<string, Entry>;
const revisions = Object.fromEntries([...read('src/providers/methodRevisions.ts').matchAll(/^\s+([a-z]+):\s*(\d+),/gm)].map(m => [m[1] ?? '', Number(m[2])]));

/**
 * The alerts, and the widgets' days, both native sides are held to, by the app as it computes now
 * (`__tests__/furtherAlerts.test.ts`, `__tests__/furtherDays.test.ts`): written again for a zone whose place
 * is of another revision than the app's. Both, always: the days were left behind when Egypt's and
 * Saudi Arabia's methods moved, and the iPhone's tests failed on them (2 January 2027).
 */
function written(): void {
  const revision = (a: string): number => revisions[a] ?? 0;
  for (const [file, test] of [['further', 'furtherAlerts'], ['further-days', 'furtherDays']]) {
    type Case = { further?: { place?: { authority: string; revision: number } } | null };
    const held = JSON.parse(read(`contract-tests/alerts/${file}.json`)) as Record<string, Case[]>;
    for (const [zone, cases] of Object.entries(held)) {
      if (cases.every(c => !c.further?.place || c.further.place.revision === revision(c.further.place.authority))) continue;
      const r = spawnSync('npx', ['jest', '--ci', '--silent', `${test}.test`], { cwd: ROOT, stdio: 'inherit', env: { ...process.env, TZ: zone, MIHRAB_WRITE_FURTHER: '1' } });
      if (r.status !== 0) throw new Error(`contract-tests/alerts/${file}.json could not be written for ${zone}`);
      console.log(`${file}.json: ${zone} written again`);
    }
  }
}

const moved = Object.keys(revisions).filter(a => compared[a]?.revision !== revisions[a]);
if (moved.length === 0) {
  console.log('Every revision is the one that was compared.');
  written();
  process.exit(0);
}
console.log(`To compare: ${moved.join(', ')}`);

const days = fs.mkdtempSync(path.join(os.tmpdir(), 'native-days-'));
// Without the days there is nothing to compare with: said below, as not compared.
if (spawnSync('npx', ['tsx', at('contract-tests/native-methods/all-days.mts'), path.resolve(methods), days, ...moved], { stdio: 'inherit', cwd: ROOT }).status !== 0) console.log('The days could not be made.');

/** "norway: 358 places, 730 days, 0 differ", as both print it. */
function found(command: string, args: string[]): Record<string, { places: number; days: number; differ: number }> {
  const r = spawnSync(command, args, { cwd: ROOT, encoding: 'utf8', env: { ...process.env, MIHRAB_NATIVE_DAYS: days }, maxBuffer: 1 << 28 });
  const out = `${r.stdout ?? ''}${r.stderr ?? ''}`;
  if (r.status !== 0) console.log(`${command} ${args.join(' ')}: ${r.error?.message ?? r.status}\n${out.slice(-2000)}`);
  return Object.fromEntries([...out.matchAll(/^\s*([a-z]+): (\d+) places, (\d+) days, (\d+) differ/gm)].map(m => [m[1] ?? '', { places: Number(m[2]), days: Number(m[3]), differ: Number(m[4]) }]));
}
const binary = path.join(days, 'methods-swift');
const swiftFiles = [...['ios/Methods', 'ios/Methods/NativeDays'].flatMap(d => fs.readdirSync(at(d)).filter(f => f.endsWith('.swift')).map(f => `${d}/${f}`)), 'contract-tests/swift-native-methods/main.swift'];
const built = spawnSync('swiftc', ['-O', '-o', binary, ...swiftFiles], { cwd: ROOT, stdio: 'inherit' }).status === 0;
const swift = built ? found(binary, ['.', days]) : {};
const kotlin = found('./android/gradlew', ['-p', 'contract-tests/kotlin', 'test', '--tests', '*NativeMethodsTest', '--console=plain']);

const notRun = moved.flatMap(a => [...(swift[a] ? [] : [`${a} in Swift`]), ...(kotlin[a] ? [] : [`${a} in Kotlin`])]);
if (notRun.length) {
  console.error(`Not compared, so nothing is changed: ${notRun.join(', ')}. See what the compiler said above.`);
  process.exit(2);
}

const off: string[] = [];
for (const a of moved) {
  const s = swift[a], k = kotlin[a];
  if (s?.differ === 0 && k?.differ === 0) {
    compared[a] = { revision: revisions[a] ?? 0, places: s.places, days: s.days, kotlin: 0, swift: 0 };
  } else {
    delete compared[a];
    off.push(a);
  }
  console.log(`${a}: Swift ${s?.differ} differ, Kotlin ${k?.differ} differ${off.includes(a) ? ' — taken off the lists' : ''}`);
}
fs.writeFileSync(at(COMPARED), `{\n${Object.keys(compared).sort().map(a => ` ${JSON.stringify(a)}: ${JSON.stringify(compared[a]).replace(/([:,])/g, '$1 ')}`).join(',\n')}\n}\n`);

written();

const all = [...read('src/providers/swedenCorrections.ts').matchAll(/CORRECTION_AUTHORITIES[^=]*= \[(.*)\]/g)].flatMap(m => [...(m[1] ?? '').matchAll(/'([a-z]+)'/g)].map(x => x[1] ?? ''));
const may = all.filter(a => compared[a]);
const put = (f: string, from: RegExp, to: string) => {
  const s = read(f);
  if (!from.test(s)) throw new Error(`${f} is not as it was`);
  fs.writeFileSync(at(f), s.replace(from, to));
};
const quoted = may.map(a => `"${a}"`).join(', ');
put('android/app/src/main/java/com/prayer_times/NativeDays.kt', /(MAY_ANSWER: Set<String> = )setOf\(.*\)/, `$1setOf(${quoted})`);
put('ios/Methods/NativeDays/NativeDays.swift', /(mayAnswer: Set<String> = )\[.*\]/, `$1[${quoted}]`);
put('src/providers/nativeDays.ts', /(NATIVE_DAYS: readonly CorrectionAuthority\[\] = ).*;/, `$1[${may.map(a => `'${a}'`).join(', ')}];`);
