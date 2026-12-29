/**
 * The marks on buttons are drawn (src/theme/icons.tsx), not typed. A typed "‹"
 * grows with the reader's text and is cut by its button, looks different on
 * each phone, and points the wrong way in Arabic: some fifty had crept in.
 */
import { readFileSync } from 'fs';
import { globSync } from 'node:fs';
import { join } from 'path';
import { renderApp, screen } from '../jest/render';
import { ArrowIcon, ChevronIcon } from '../src/theme/icons';
import { segmentsFit } from '../src/components/ui/SegmentedControl';

const ROOT = join(__dirname, '..');
const GLYPHS = '[‹›→←⌕⋯✎✕⌄⌃▾▴▸◂★☆✓]';

it('no button wears a letter for an icon', () => {
  const typed: string[] = [];
  for (const file of globSync('src/**/*.tsx', { cwd: ROOT })) {
    const src = readFileSync(join(ROOT, file), 'utf8');
    for (const m of src.matchAll(new RegExp(`<Text\\b(?:[^<>]|=>)*>\\s*(${GLYPHS})\\s*</Text>`, 'gu'))) {
      typed.push(`${file}: ${m[1]}`);
    }
  }
  expect(typed).toEqual([]);
});

const drawn = async (language: string) => {
  await renderApp(
    <>
      <ChevronIcon color="#000" />
      <ChevronIcon to="back" color="#000" />
      <ChevronIcon to="left" color="#000" />
      <ArrowIcon color="#000" />
    </>,
    { settings: { language: language as never } },
  );
  const paths: string[] = [];
  const walk = (n: unknown) => {
    if (!n || typeof n !== 'object') return;
    const node = n as { props?: { d?: string }; children?: unknown[] };
    if (node.props?.d) paths.push(node.props.d);
    (node.children ?? []).forEach(walk);
  };
  const json = screen.toJSON();
  (Array.isArray(json) ? json : [json]).forEach(walk);
  return paths;
};

it('an arrowhead turns round in Arabic, and a page\'s does not', async () => {
  const [forward, back, left, arrow] = await drawn('en');
  const [forwardAr, backAr, leftAr, arrowAr] = await drawn('ar');
  expect(forward).not.toBe(back);
  expect([forwardAr, backAr]).toEqual([back, forward]);
  expect(leftAr).toBe(left);
  expect(arrowAr).not.toBe(arrow);
});

it('segments are stacked when their words would shrink to a letter', () => {
  const tabs = ['Surah', 'Juz', 'Bookmarks'];
  expect(segmentsFit(tabs, 0, 2)).toBe(true); // not measured yet
  expect(segmentsFit(tabs, 260, 1)).toBe(true);
  expect(segmentsFit(tabs, 260, 2)).toBe(false);
});
