/**
 * Dates and numbers are written in 0 to 9 in every language, as the times,
 * the pages and the counts are: a formatter given the bare language writes ٢٩
 * or ২৯ on the phones that have those digits.
 */
import fs from 'fs';
import path from 'path';
import { dateLocale } from '../src/i18n/dateLocale';
import { labelLine, labelLineHeight } from '../src/theme/typography';

const src = path.join(__dirname, '..', 'src');
const files = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? files(path.join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(dir, e.name)] : [],
  );

it('writes 0–9 whatever the language', () => {
  const day = new Date(2026, 11, 29);
  for (const l of ['ar', 'ur', 'bn', 'hi', 'sv', undefined]) {
    expect(day.toLocaleDateString(dateLocale(l), { day: 'numeric', month: 'long', year: 'numeric' })).toMatch(/29/);
  }
});

it('hands no formatter the bare language', () => {
  const bare: string[] = [];
  for (const f of files(src)) {
    const text = fs.readFileSync(f, 'utf8');
    for (const m of text.matchAll(/\.toLocale(?:Date|Time)?String\(\s*([^,)]*)/g)) {
      if (/language|lang\b|locale\b/.test(m[1]!) && !m[1]!.includes('dateLocale(')) bare.push(`${path.relative(src, f)}: ${m[0]}`);
    }
  }
  expect(bare).toEqual([]);
});

it('a one-line label has room above it on an iPhone, and does not move for it', () => {
  // jest-expo's platform is iOS.
  const line = labelLine(20, 2);
  expect(line.lineHeight).toBe(labelLineHeight(20));
  expect((line.paddingTop ?? 0) + (line.marginTop ?? 0)).toBe(2);
});
