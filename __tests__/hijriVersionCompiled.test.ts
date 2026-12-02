/**
 * In a file the React Compiler builds, the Hijri calendar's version has to
 * be READ by what depends on it (`inCalendar`), not only named in a
 * `useMemo` dependency list: the compiler works dependencies out from the
 * code, and it dropped the version from the Ramadan card, the fast check
 * and the Ramadan dates card. Seen on a device: after "Eid is tomorrow" the
 * card kept "Suhoor 04:00" until its next clock tick.
 *
 * This compiles every source file that takes the version, with the build's
 * own Babel config, and checks the compiled code still compares it.
 */
import * as fs from 'fs';
import * as path from 'path';
import { transformFileSync } from '@babel/core';

const ROOT = path.join(__dirname, '..');

function sources(dir: string, out: string[] = []): string[] {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) sources(p, out);
    else if (/\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}

type Taker = { file: string; names: string[]; compiled: string };

const takers: Taker[] = sources(path.join(ROOT, 'src'))
  .map(file => ({ file, src: fs.readFileSync(file, 'utf8') }))
  .filter(f => /useHijriCalendarVersion\(\)/.test(f.src) && !f.file.endsWith('useHijriCalendarVersion.ts'))
  .map(f => ({
    file: path.relative(ROOT, f.file),
    names: [...f.src.matchAll(/(?:const|let)\s+(\w+)\s*=\s*useHijriCalendarVersion\(\)/g)].map(m => m[1]),
    compiled: transformFileSync(f.file, { configFile: path.join(ROOT, 'babel.config.js') })?.code ?? '',
  }))
  .filter(f => f.compiled.includes('compiler-runtime'));

describe('the calendar version survives the React Compiler', () => {
  it('there are compiled files that take it (or this checks nothing)', () => {
    expect(takers.map(t => t.file)).toEqual(
      expect.arrayContaining(['src/screens/home/RamadanCountdownCard.tsx', 'src/screens/home/useFastCheck.tsx']),
    );
  });

  it.each(takers.map(t => [t.file, t] as const))('%s still compares it', (_file, t) => {
    // A bare `useHijriCalendarVersion();` (no name) cannot key anything in a
    // compiled file: the value has to be taken and read.
    expect(t.names.length).toBeGreaterThan(0);
    for (const name of t.names) {
      expect([name, new RegExp(`!==\\s*${name}\\b`).test(t.compiled)]).toEqual([name, true]);
    }
  });

  it.each(takers.map(t => [t.file, t] as const))('%s reads it through inCalendar', (file, t) => {
    const src = fs.readFileSync(path.join(ROOT, file), 'utf8');
    for (const name of t.names) {
      expect(src).toMatch(new RegExp(`inCalendar\\(${name},`));
    }
  });
});
