/**
 * Word by word in the verse view (docs/quran-word-study-plan.md §5.4): the
 * blocks over the real page layout, the line under each word, the recited
 * word, a tap, the text fallback and its refusal, the preference, and the
 * screen's wiring — where the mode is off whatever the switch says.
 */
import * as React from 'react';
import { act } from 'react';
import { create, type ReactTestRenderer } from 'react-test-renderer';
import { readFileSync } from 'fs';
import { join } from 'path';
import { Text, View } from 'react-native';

jest.mock('../src/hooks/useAppPalette', () => ({
  useAppPalette: () => ({
    isDark: false,
    palette: { text: '#000', textSolid: '#000', muted: '#666', accentBg: '#efe', accentSolid: '#080' },
  }),
}));
let mockFont = { family: 'QCF_P001' as string | null, failed: false };
jest.mock('../src/quran/useMushafPageFont', () => ({ useMushafPageFont: () => mockFont }));
let mockStudy: { state: string; words: unknown[]; graphs: unknown[] } = { state: 'absent', words: [], graphs: [] };
let mockGlyphRenders = 0;
jest.mock('../src/quran/tajweed/TajweedAyahGlyphs', () => {
  const actual = jest.requireActual('../src/quran/tajweed/TajweedAyahGlyphs');
  return {
    ...actual,
    PageWordGlyph: (props: object) => {
      mockGlyphRenders += 1;
      return actual.PageWordGlyph(props);
    },
  };
});
jest.mock('../src/quran/wordStudy/useWordStudy', () => ({ useWordStudy: () => mockStudy }));

import { _resetActiveWordForTests, publishActiveWord } from '../src/quran/audio/activeWordStore';
import { AyahWordBlocks } from '../src/quran/wordStudy/AyahWordBlocks';
import { parseWordLine } from '../src/quran/wordStudy/parse';
import { coerceQuranState, DEFAULT_QURAN_STATE } from '../src/quran/quranState';

const FATIHAH_1 = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';
const words = [
  { m: 'In (the) name', s: parseWordLine('bi+ POS:N LEM:{som ROOT:smw M GEN') },
  { m: '(of) Allah,', s: parseWordLine('POS:PN LEM:{ll~ah ROOT:Alh GEN') },
  { m: 'the Most Gracious,', s: parseWordLine('Al+ POS:ADJ LEM:r~aHoma`n ROOT:rHm MS GEN') },
  { m: 'the Most Merciful.', s: parseWordLine('Al+ POS:ADJ LEM:r~aHiym ROOT:rHm MS GEN') },
];

const buttons = (r: ReactTestRenderer) =>
  r.root.findAll(n => n.props.accessibilityRole === 'button' && typeof n.props.onPress === 'function');
const captions = (r: ReactTestRenderer) =>
  r.root
    .findAllByType(Text)
    .filter(n => n.props.numberOfLines === 2)
    .map(n => String(n.props.children));
const styleOf = (n: { props: { style?: unknown } }) =>
  Object.assign({}, ...([n.props.style].flat(5).filter(Boolean) as object[])) as Record<string, unknown>;

async function render(over: Partial<React.ComponentProps<typeof AyahWordBlocks>> = {}) {
  const onWord = jest.fn();
  let r!: ReactTestRenderer;
  await act(async () => {
    r = create(
      <AyahWordBlocks
        surah={1}
        ayah={1}
        arabic={FATIHAH_1}
        glyphs="v2"
        line="meaning"
        onWord={onWord}
        fallback={<Text testID="fallback">{FATIHAH_1}</Text>}
        arabicStyle={{ fontSize: 22 }}
        captionSize={11}
        captionLineHeight={14}
        {...over}
      />,
    );
  });
  return { r, onWord };
}

beforeEach(() => {
  _resetActiveWordForTests();
  mockFont = { family: 'QCF_P001', failed: false };
  mockStudy = { state: 'ready', words, graphs: [] };
});

describe('the blocks', () => {
  it('do not draw the glyphs again when only the line under them changes size', async () => {
    const { r } = await render();
    const first = mockGlyphRenders;
    expect(first).toBeGreaterThan(0);
    await act(async () => {
      r.update(
        <AyahWordBlocks
          surah={1}
          ayah={1}
          arabic={FATIHAH_1}
          glyphs="v2"
          line="meaning"
            onWord={jest.fn()}
          fallback={<Text>{FATIHAH_1}</Text>}
          arabicStyle={{ fontSize: 26 }}
          captionSize={14}
          captionLineHeight={18}
        />,
      );
    });
    // Each glyph is a native view that repaints off the UI thread when it is
    // handed props: a text-size step left the verse view's words blank for
    // seconds while dozens of them did, for nothing.
    expect(mockGlyphRenders).toBe(first);
  });

  it('draw each word with its meaning under it, and the medallion last with nothing under it', async () => {
    const { r } = await render();
    expect(buttons(r)).toHaveLength(4);
    expect(captions(r)).toEqual(['In (the) name', '(of) Allah,', 'the Most Gracious,', 'the Most Merciful.']);
    // 4 word blocks and the medallion's, in one wrapping row.
    const flow = r.root.findAllByType(View).find(v => styleOf(v).flexWrap === 'wrap')!;
    expect(flow.props.children.flat().filter(Boolean)).toHaveLength(5);
  });

  it('flow right to left in a row of their own direction, whatever the app’s layout', async () => {
    const { r } = await render();
    const flow = r.root.findAllByType(View).find(v => styleOf(v).flexWrap === 'wrap')!;
    expect(styleOf(flow)).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap', direction: 'rtl' });
  });

  it('show the root, spaced and set apart, when that is the line', async () => {
    const { r } = await render({ line: 'root' });
    expect(captions(r)).toEqual(['⁨س م و⁩', '⁨أ ل ه⁩', '⁨ر ح م⁩', '⁨ر ح م⁩']);
  });

  it('keep a block’s height when a word has no root', async () => {
    mockStudy = { state: 'ready', words: [...words.slice(0, 3), { m: 'x', s: parseWordLine('POS:INL') }], graphs: [] };
    const { r } = await render({ line: 'root' });
    expect(captions(r)[3]).toBe(' ');
  });

  it('wash the word being recited, and only it', async () => {
    const { r } = await render();
    act(() => publishActiveWord({ surah: 1, ayah: 2, wordIndex: 2 }));
    const wash = () => buttons(r).filter(b => styleOf({ props: { style: b.props.style({ pressed: false }) } }).backgroundColor === '#08033');
    expect(wash()).toHaveLength(0); // another ayah's word
    act(() => publishActiveWord({ surah: 1, ayah: 1, wordIndex: 2 }));
    // Not `accentBg`: in dark mode that is the accent darkened to near the
    // card's colour, and the wash could not be seen on a device.
    const washed = wash();
    expect(washed).toHaveLength(1);
    expect(washed[0].props.accessibilityLabel).toContain('the Most Gracious,');
    const lit = r.root.findAllByType(Text).filter(n => n.props.numberOfLines === 2 && styleOf(n).color === '#080');
    expect(lit.map(n => n.props.children)).toEqual(['the Most Gracious,']);
  });

  it('open the sheet on the tapped word, by āyah and position', async () => {
    const { r, onWord } = await render();
    act(() => buttons(r)[1].props.onPress());
    expect(onWord).toHaveBeenCalledWith(1, 2);
  });

  it('name each word with its text and its meaning', async () => {
    const { r } = await render();
    expect(buttons(r)[0].props.accessibilityLabel).toBe('بِسْمِ — In (the) name');
  });

  it('name a word without the pause mark after it', async () => {
    const { r } = await render({ arabic: 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ۚ ٱلرَّحِيمِ' });
    expect(buttons(r)[2].props.accessibilityLabel).toBe('ٱلرَّحْمَٰنِ — the Most Gracious,');
  });
});

describe('without the set, or the page fonts', () => {
  it('draw the āyah as it was until the set is ready', async () => {
    mockStudy = { state: 'loading', words: [], graphs: [] };
    const { r } = await render();
    expect(r.root.findAllByProps({ testID: 'fallback' }).length).toBeGreaterThan(0);
    expect(buttons(r)).toHaveLength(0);
  });

  it('cut the words from the text when a page font failed', async () => {
    mockFont = { family: null, failed: true };
    const { r } = await render();
    expect(buttons(r)).toHaveLength(4);
    const shown = r.root.findAllByType(Text).filter(n => n.props.numberOfLines !== 2).map(n => n.props.children);
    expect(shown).toEqual(['بِسْمِ', 'ٱللَّهِ', 'ٱلرَّحْمَٰنِ', 'ٱلرَّحِيمِ']);
  });

  it('draw no blocks rather than a meaning under the wrong word', async () => {
    mockFont = { family: null, failed: true };
    mockStudy = { state: 'ready', words: words.slice(0, 3), graphs: [] }; // three meanings, four words
    const { r } = await render();
    expect(buttons(r)).toHaveLength(0);
    expect(r.root.findAllByProps({ testID: 'fallback' }).length).toBeGreaterThan(0);
  });

  it('put the basmalah of a surah’s first āyah on a line above the blocks', async () => {
    mockFont = { family: null, failed: true };
    const text = `${FATIHAH_1} الٓمٓ`;
    mockStudy = { state: 'ready', words: [{ m: 'Alif Laam Meem', s: parseWordLine('POS:INL') }], graphs: [] };
    const { r } = await render({ surah: 2, ayah: 1, arabic: text });
    const all = r.root.findAllByType(Text).map(n => n.props.children);
    expect(all[0]).toBe(FATIHAH_1);
    expect(buttons(r)).toHaveLength(1);
  });
});

describe('the preference', () => {
  it('is off, with the automatic line, by default and for a blob from before it', () => {
    expect(DEFAULT_QURAN_STATE.prefs).toMatchObject({ wordByWord: false, wordByWordLine: 'auto' });
    expect(coerceQuranState({ version: 1, prefs: {} }).prefs).toMatchObject({ wordByWord: false, wordByWordLine: 'auto' });
    expect(
      coerceQuranState({ version: 1, prefs: { wordByWord: 'yes', wordByWordLine: 'glyph' } }).prefs,
    ).toMatchObject({ wordByWord: false, wordByWordLine: 'auto' });
    expect(coerceQuranState({ version: 1, prefs: { wordByWord: true, wordByWordLine: 'root' } }).prefs).toMatchObject({
      wordByWord: true,
      wordByWordLine: 'root',
    });
  });
});

describe('the verse view', () => {
  const screen = readFileSync(join(__dirname, '..', 'src', 'screens', 'quran', 'TranslationSurahScreen.tsx'), 'utf8');

  it('offers it on Ḥafṣ in the page fonts, never in the browser', () => {
    expect(screen).toMatch(
      /wordStudyOffered =\s*!IS_WEB_APP && shownRiwayah === 'hafs' && riwayahById\(shownRiwayah\)\.render === 'glyph'/,
    );
    expect(screen).toContain('const wordByWord = wordStudyOffered && quran.prefs.wordByWord;');
  });

  it('never over a hidden āyah, in another riwayah’s text, or under a Hifz review even revealed', () => {
    expect(screen).toContain(
      'const studyBlocks = wordByWord && !ownText && joinedInto == null && !maskArabic && !hifzReview && !reciteStates;',
    );
  });

  it('asks before the download, in the app’s own sheet, and turns on with it', () => {
    expect(screen).toContain('if (next && !studyHere) setWordByWordAsk(true);');
    expect(screen).toMatch(/<ChoiceSheet\s+visible=\{wordByWordAsk\}/);
    expect(screen).toContain("queueQuranDownload({ kind: 'wordStudy' });");
  });

  it('opens the sheet on a tapped block’s word, and on the āyah alone from the card', () => {
    expect(screen).toContain('wordAsked={selectedWord != null}');
    expect(screen).toContain('setSelectedWord(undefined);');
    expect(screen).toContain('onWord={openWord}');
  });
});
