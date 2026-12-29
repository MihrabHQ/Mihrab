/**
 * Two things a reader reported from a Pixel 7 Pro with three-button
 * navigation (Dec 2026).
 *
 * 1. A settings group with no title gave its ⓘ sheet a heading cut from
 *    the first forty characters of the text below it: "Pick how each
 *    prayer announces itself. T". A sheet with nothing to be titled by
 *    has no heading.
 * 2. "Done" in the time picker sat half under the navigation buttons: the
 *    sheet runs to the window's bottom edge and kept nothing clear. The
 *    two other sheets built the same way had the same fault.
 */
import fs from 'fs';
import path from 'path';

const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

describe('an ⓘ sheet for a group with no title', () => {
  it('is not headed by a piece of its own text', () => {
    const group = read('src/screens/settings/SettingsGroup.tsx');
    expect(group).not.toMatch(/footer\.slice\(/);
    expect(group).toContain('title={title}');
    const sheet = read('src/components/ui/InfoSheet.tsx');
    expect(sheet).toContain("{title ? <Text style={[typeStyle('title3'), { color: palette.text }]}>{title}</Text> : null}");
  });

  it('is headed by no cut text anywhere else either', () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.tsx$/.test(e.name) && /title=\{[^}\n]*\.(slice|substring|substr)\(/.test(fs.readFileSync(p, 'utf8'))) {
          // A language code cut to two letters is a key, not a heading.
          if (!/title=\{t\(lang\.slice\(0, 2\)/.test(fs.readFileSync(p, 'utf8'))) offenders.push(p);
        }
      }
    };
    walk(path.join(__dirname, '..', 'src'));
    expect(offenders).toEqual([]);
  });
});

describe('a sheet on the window\'s bottom edge', () => {
  it.each([
    ['src/screens/settings/TimePickerSheet.tsx', 'SPACING.xxl + navigationReserve'],
    ['src/quran/CompanionTextControls.tsx', 'SPACING.xxl + navigationReserve'],
    ['src/quran/audio/ReciterPickerSheet.tsx', 'SPACING.xl + (keyboardInset > 0 ? 0 : navigationReserve)'],
  ])('%s keeps clear of the system navigation', (file, padding) => {
    const src = read(file);
    expect(src).toMatch(/const navigationReserve = use(System|Sheet)NavigationReserve\(\);/);
    expect(src).toContain(`paddingBottom: ${padding}`);
  });
});
