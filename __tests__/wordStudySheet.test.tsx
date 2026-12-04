/**
 * Word study in the āyah sheet (docs/quran-word-study-plan.md §5.1, §5.6):
 * the word card, the Words tab before and during the download, the
 * selected word's wash, and the sheet's own wiring — Ḥafṣ only, a tap
 * selects, the Tajweed tab still reads the word.
 */
import * as React from 'react';
import { act } from 'react';
import { create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import { readFileSync } from 'fs';
import { join } from 'path';
import { Text } from 'react-native';

let mockLanguage = 'en';
jest.mock('react-i18next', () => ({
  ...jest.requireActual('react-i18next'),
  useTranslation: () => ({
    t: (k: string, d?: unknown) => {
      const opts = d as { defaultValue?: string; count?: number } | string | undefined;
      // A few labels the card reads, so its grammar lines can be checked.
      const known: Record<string, string> = {
        'wordStudy.pos.N': 'noun',
        'wordStudy.f.M': 'masculine',
        'wordStudy.f.GEN': 'genitive',
        'wordStudy.pre.bi': 'the preposition بِ',
        'wordStudy.rootPlaces': '{{count}} places',
      };
      const tpl = known[k] ?? (typeof opts === 'string' ? opts : (opts?.defaultValue ?? k));
      return tpl.replace(/\{\{(\w+)\}\}/g, (_, key) => String((opts as Record<string, unknown>)?.[key] ?? ''));
    },
    i18n: { language: mockLanguage },
  }),
}));
jest.mock('../src/hooks/useAppPalette', () => ({
  useAppPalette: () => ({
    isDark: false,
    palette: {
      bg: '#fff', card: '#eee', text: '#000', textSolid: '#000', muted: '#666', mutedSolid: '#666',
      accent: '#0a0', accentSolid: '#00aa00', accentBg: '#efe', border: '#ccc', danger: '#c00', onAccent: '#fff',
    },
  }),
}));
jest.mock('../src/quran/useMushafPageFont', () => ({
  useMushafPageFont: () => ({ family: 'QCF_P001', failed: false }),
}));
const mockSpeak = jest.fn();
jest.mock('../src/quran/tajweed/TajweedAyahSection', () => ({
  speakWord: (...a: unknown[]) => mockSpeak(...a),
}));
jest.mock('../src/quran/wordStudy/wordStudyStore', () => ({
  wordStudyRoots: async () => ({ سمو: { n: 381, surahs: 60, lemmas: [], at: [] } }),
}));
const mockStart = jest.fn();
jest.mock('../src/quran/quranDownloadManager', () => {
  let state = { running: null as unknown, progress: { done: 0, total: 0, failed: 0 }, last: null as unknown };
  const listeners = new Set<(mockNext: unknown) => void>();
  return {
    quranDownloadState: () => state,
    subscribeQuranDownload: (mockListener: (mockNext: unknown) => void) => {
      listeners.add(mockListener);
      return () => listeners.delete(mockListener);
    },
    startQuranDownload: (job: unknown) => mockStart(job),
    __set: (next: typeof state) => {
      state = next;
      for (const l of listeners) l(state);
    },
  };
});

import { WordCard, WORD_STUDY_CREDIT_URL } from '../src/quran/wordStudy/WordCard';
import { WordsPanel } from '../src/quran/wordStudy/WordsPanel';
import { TajweedAyahGlyphs } from '../src/quran/tajweed/TajweedAyahGlyphs';
import { parseWordLine } from '../src/quran/wordStudy/parse';
import type { WordRecord } from '../src/quran/wordStudy/indexBuild';

const setDownload = (jest.requireMock('../src/quran/quranDownloadManager') as { __set: (s: unknown) => void }).__set;

const BISMI: WordRecord = { m: 'In (the) name', s: parseWordLine('bi+ POS:N LEM:{som ROOT:smw M GEN'), n: 2 };
const texts = (r: ReactTestRenderer) =>
  r.root.findAllByType(Text).map(n => {
    const kids = (n.props.children as unknown[]) ?? [];
    return (Array.isArray(kids) ? kids : [kids]).filter(x => typeof x === 'string').join('');
  });
const press = (node: ReactTestInstance) => act(() => node.props.onPress?.());
const byLabel = (r: ReactTestRenderer, label: string | RegExp) =>
  r.root.findAll(n => typeof n.props.accessibilityLabel === 'string' && !!n.props.onPress && (typeof label === 'string' ? n.props.accessibilityLabel === label : label.test(n.props.accessibilityLabel)))[0];

async function render(el: React.ReactElement) {
  let r!: ReactTestRenderer;
  await act(async () => {
    r = create(el);
  });
  return r;
}

beforeEach(() => {
  mockLanguage = 'en';
  mockSpeak.mockClear();
  mockStart.mockClear();
  setDownload({ running: null, progress: { done: 0, total: 0, failed: 0 }, last: null });
});

describe('the word card', () => {
  it('shows the meaning as the corpus writes it, and reads the word aloud', async () => {
    const r = await render(
      <WordCard surah={1} ayah={1} position={1} word={BISMI} glyphs="v2" open={false} onToggle={() => undefined} />,
    );
    expect(texts(r)).toContain('In (the) name');
    expect(texts(r).join('|')).not.toMatch(/Root|Grammar/);
    press(byLabel(r, 'Listen to this word'));
    expect(mockSpeak).toHaveBeenCalledWith(1, 1, 1);
  });

  it('opens to the root with its count, the lemma, the grammar and the credit', async () => {
    const onToggle = jest.fn();
    const r = await render(
      <WordCard surah={1} ayah={1} position={1} word={BISMI} glyphs="v2" open onToggle={onToggle} />,
    );
    const all = texts(r).join('\n');
    expect(all).toContain('Root \u2068س م و\u2069 · 381 places');
    expect(all).toContain('Grammar');
    expect(all).toContain('Noun · masculine · genitive');
    expect(all).toContain('With: the preposition بِ');
    expect(all).toContain('Quranic Arabic Corpus');
    expect(WORD_STUDY_CREDIT_URL).toBe('https://corpus.quran.com');
    press(byLabel(r, /Show root and grammar/));
    expect(onToggle).toHaveBeenCalled();
  });

  it('its root line opens the root’s page when the sheet can navigate, and is text when it cannot', async () => {
    const onRoot = jest.fn();
    const r = await render(
      <WordCard surah={1} ayah={1} position={1} word={BISMI} glyphs="v2" open onToggle={() => undefined} onRoot={onRoot} />,
    );
    const line = byLabel(r, 'Root ⁨س م و⁩ · 381 places');
    expect(line).toBeDefined();
    press(line);
    expect(onRoot).toHaveBeenCalledWith('سمو');
    const plain = await render(
      <WordCard surah={1} ayah={1} position={1} word={BISMI} glyphs="v2" open onToggle={() => undefined} />,
    );
    expect(byLabel(plain, /^Root /)).toBeUndefined();
  });

  it('in Arabic shows the root where the English meaning would be, and never the meaning', async () => {
    mockLanguage = 'ar';
    const r = await render(
      <WordCard surah={1} ayah={1} position={1} word={BISMI} glyphs="v2" open={false} onToggle={() => undefined} />,
    );
    expect(texts(r)).toContain('Root \u2068س م و\u2069');
    expect(texts(r).join('|')).not.toContain('In (the) name');
  });

  it('in Arabic shows no English gloss of the lemma either', async () => {
    mockLanguage = 'ar';
    const verb: WordRecord = { m: 'we worship,', s: parseWordLine('POS:V IMPF LEM:Eabada ROOT:Ebd 1P') };
    (verb.s[0] as { g?: string }).g = 'to worship';
    const r = await render(
      <WordCard surah={1} ayah={5} position={2} word={verb} glyphs="v2" open onToggle={() => undefined} />,
    );
    expect(texts(r).join('|')).not.toContain('to worship');
    mockLanguage = 'en';
    const en = await render(
      <WordCard surah={1} ayah={5} position={2} word={verb} glyphs="v2" open onToggle={() => undefined} />,
    );
    expect(texts(en).join('|')).toContain('“to worship”');
  });
});

describe('the Words tab', () => {
  const absent = { state: 'absent' as const, words: [], graphs: [] };

  it('says what it is and asks before anything is downloaded', async () => {
    const r = await render(<WordsPanel view={absent} />);
    expect(texts(r).join('\n')).toContain('About 5 MB');
    expect(mockStart).not.toHaveBeenCalled();
    const button = r.root.findAll(n => n.props.accessibilityRole === 'button' && !!n.props.onPress)[0];
    press(button);
    expect(mockStart).toHaveBeenCalledWith({ kind: 'wordStudy' });
  });

  it('shows the download’s progress in place', async () => {
    const r = await render(<WordsPanel view={absent} />);
    act(() => setDownload({ running: { kind: 'wordStudy' }, progress: { done: 42, total: 100, failed: 0 }, last: null }));
    expect(texts(r).join('\n')).toContain('Downloading Word meanings and grammar · 42%');
    expect(r.root.findAll(n => n.props.accessibilityRole === 'button' && !!n.props.onPress)).toHaveLength(0);
  });

  it('says why a download failed and offers it again', async () => {
    setDownload({
      running: null,
      progress: { done: 0, total: 100, failed: 0 },
      last: {
        job: { kind: 'wordStudy' }, complete: false, cancelled: false, failed: 0, interrupted: false, done: 0, total: 100,
        error: { key: 'quran.riwayahWrongFile', fallback: 'The file that arrived is not the one this version of Mihrab expects.' },
      },
    });
    const r = await render(<WordsPanel view={absent} />);
    const all = texts(r).join('\n');
    expect(all).toContain('not the one this version of Mihrab expects');
    expect(all).toContain('Try again');
  });

  it('once it is here, says how to use it', async () => {
    const r = await render(<WordsPanel view={{ state: 'ready', words: [BISMI], graphs: [] }} />);
    expect(texts(r).join('\n')).toContain('Tap a word of the āyah above');
  });
});

describe('the selected word', () => {
  it('is washed behind, and only that word', async () => {
    const r = await render(
      <TajweedAyahGlyphs surah={1} ayah={1} fontSize={24} color="#000" glyphs="v2" markedPosition={2} markColor="#00aa0033" />,
    );
    await act(async () => {
      r.root.findAll(n => typeof n.props.onLayout === 'function')[0].props.onLayout({ nativeEvent: { layout: { width: 600 } } });
    });
    const washed = r.root.findAll(
      n => n.type === Text && (n.props.style as { backgroundColor?: string } | undefined)?.backgroundColor === '#00aa0033',
    );
    expect(washed).toHaveLength(1);
  });

  it('is not washed when nothing is selected', async () => {
    const r = await render(<TajweedAyahGlyphs surah={1} ayah={1} fontSize={24} color="#000" glyphs="v2" />);
    await act(async () => {
      r.root.findAll(n => typeof n.props.onLayout === 'function')[0].props.onLayout({ nativeEvent: { layout: { width: 600 } } });
    });
    expect(r.root.findAll(n => n.type === Text && !!(n.props.style as { backgroundColor?: string })?.backgroundColor)).toHaveLength(0);
  });
});

describe('the sheet', () => {
  const sheet = readFileSync(join(__dirname, '..', 'src', 'quran', 'mushaf', 'AyahActionSheet.tsx'), 'utf8');

  it('offers word study on Ḥafṣ in the page fonts only, and never in the browser', () => {
    expect(sheet).toMatch(
      /wordStudyOffered =\s*!IS_WEB_APP && shownRiwayah === 'hafs' && riwayahById\(shownRiwayah\)\.render === 'glyph'/,
    );
    expect(sheet).toMatch(/\.\.\.\(wordStudyOffered\s*\?\s*\[\['words'/);
    expect(sheet).toMatch(/state\.prefs\.ayahSheetPanel === 'words' && !wordStudyOffered/);
  });

  it('selects with a tap only when the set is here, and still reads the word in the Tajweed tab', () => {
    expect(sheet).toContain("panel === 'tajweed' || studyReady");
    expect(sheet).toContain("if (panel === 'tajweed') speakWord(surah, ayah, w.position);");
    expect(sheet).toContain('if (studyReady) setStudyWord(cur => (cur === w.position ? null : w.position));');
    expect(sheet).toContain('if (w.isEnd) return;');
  });

  it('forgets the selected word on another āyah', () => {
    expect(sheet).toContain('setStudyWord(null);');
  });
});
