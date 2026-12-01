/**
 * Nothing about excused periods ever reaches a crash report
 * (docs/ramadan-excused-plan.md §4.6). Source-reading, like the other guard
 * tests: the crash recorder must not import the store, and nothing that
 * reads the store may hand it to `setCrashContext` or the crash trail.
 */
import * as fs from 'fs';
import * as path from 'path';

const SRC = path.join(__dirname, '..', 'src');

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return files(p);
    return /\.tsx?$/.test(e.name) ? [p] : [];
  });
}

describe('excused periods and the crash report', () => {
  it('nothing under src/crash imports the excused store or module', () => {
    const offenders = files(path.join(SRC, 'crash')).filter(f =>
      /from ['"][^'"]*excused\/|require\(['"][^'"]*excused\//.test(fs.readFileSync(f, 'utf8')),
    );
    expect(offenders).toEqual([]);
  });

  it('nothing under src/excused talks to the crash recorder', () => {
    const offenders = files(path.join(SRC, 'excused')).filter(f =>
      /crash|setCrashContext|noteCrashTrail/.test(fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')),
    );
    expect(offenders).toEqual([]);
  });

  it('no crash context or trail line anywhere is built from the excused store', () => {
    const offenders: string[] = [];
    for (const f of files(SRC)) {
      const text = fs.readFileSync(f, 'utf8');
      for (const m of text.matchAll(/(?:setCrashContext|noteCrashTrail)\(([^;]*?)\);/gs)) {
        if (/excused|EXCUSED/.test(m[1])) offenders.push(`${path.relative(SRC, f)}: ${m[0].slice(0, 80)}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('the settings blob, which feeds the crash whitelist, has no excused field', () => {
    const code = fs
      .readFileSync(path.join(SRC, 'settings', 'types.ts'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    expect(code).not.toMatch(/excused/i);
  });
});
