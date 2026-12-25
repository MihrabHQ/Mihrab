/**
 * The Words tab's list and its grammar (docs/quran-word-study-plan.md §5.6):
 * the relation lines over the corpus's own graphs for 1:1–1:3, how a node
 * reads — a segment named only where the treebank's count agrees, a hidden
 * node in brackets, a phrase by its words, a reference with its āyah — what
 * a tap selects, and the panel that draws them.
 */
import * as fs from 'fs';
import * as path from 'path';
import * as React from 'react';
import { act } from 'react';
import { create, type ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';

jest.mock('../src/hooks/useAppPalette', () => ({
  useAppPalette: () => ({
    palette: { text: '#000', textSolid: '#000', muted: '#666', accentSolid: '#080', onAccent: '#fff', danger: '#f00' },
  }),
}));
jest.mock('../src/quran/quranDownloadManager', () => ({
  quranDownloadState: () => ({ running: null, progress: { done: 0, total: 0, failed: 0 }, last: null }),
  startQuranDownload: jest.fn(),
  subscribeQuranDownload: () => () => {},
}));
const mockCached: Record<string, { words: unknown[]; graphs: unknown[] }> = {};
jest.mock('../src/quran/wordStudy/wordStudyStore', () => ({
  wordStudyAyahCached: (s: number, a: number) => mockCached[`${s}:${a}`],
}));

import '../src/i18n';
import i18n from 'i18next';
import { parseSyntax, parseWordLine, type Graph } from '../src/quran/wordStudy/parse';
import type { WordRecord } from '../src/quran/wordStudy/indexBuild';
import { nodeText, relationLines, type WordPlace } from '../src/quran/wordStudy/relations';
import { WordsPanel } from '../src/quran/wordStudy/WordsPanel';

const graphs = parseSyntax(fs.readFileSync(path.join(__dirname, 'fixtures', 'wordStudy', 'syntax.txt'), 'utf8'));
const W = (m: string, line: string, n?: number): WordRecord => ({ m, s: parseWordLine(line), ...(n ? { n } : {}) });

const RECORDS: Record<string, WordRecord> = {
  '1:1:1': W('In (the) name', 'bi+ POS:N LEM:{som ROOT:smw M GEN', 2),
  '1:1:2': W('(of) Allah,', 'POS:PN LEM:{ll~ah ROOT:Alh GEN', 1),
  '1:1:3': W('the Most Gracious,', 'Al+ POS:ADJ LEM:r~aHoma`n ROOT:rHm MS GEN', 1),
  '1:1:4': W('the Most Merciful.', 'Al+ POS:ADJ LEM:r~aHiym ROOT:rHm MS GEN', 1),
  '1:2:2': W('(be) to Allah,', 'l:P+ POS:PN LEM:{ll~ah ROOT:Alh GEN', 2),
  '1:3:1': W('The Most Gracious,', 'Al+ POS:ADJ LEM:r~aHoma`n ROOT:rHm MS GEN', 1),
  '1:3:2': W('the Most Merciful.', 'Al+ POS:ADJ LEM:r~aHiym ROOT:rHm MS GEN', 1),
};
const TEXT: Record<string, string> = {
  '1:1:1': 'بِسْمِ',
  '1:1:2': 'ٱللَّهِ',
  '1:1:3': 'ٱلرَّحْمَٰنِ',
  '1:1:4': 'ٱلرَّحِيمِ',
  '1:2:2': 'لِلَّهِ',
  '1:3:1': 'ٱلرَّحْمَٰنِ',
  '1:3:2': 'ٱلرَّحِيمِ',
};
const key = (at: WordPlace) => `${at.surah}:${at.ayah}:${at.position}`;
const record = (at: WordPlace) => RECORDS[key(at)];
const text = (at: WordPlace) => TEXT[key(at)] ?? null;
const t = i18n.t.bind(i18n) as unknown as (k: string, o?: Record<string, unknown>) => string;
const read = (lines: ReturnType<typeof relationLines>) =>
  lines.map(l => `${nodeText(i18n.t, l.dep, text)} | ${t(`wordStudy.rel.${l.label}`)} | ${nodeText(i18n.t, l.head, text)}`);

beforeAll(async () => {
  await i18n.changeLanguage('en');
});

describe('the relation lines', () => {
  it('read 1:1 dependent first, naming the segments of a word with two', () => {
    const lines = relationLines([graphs[0]], { surah: 1, ayah: 1 }, record);
    expect(read(lines)).toEqual([
      'بِسْمِ (noun) | preposition phrase | بِسْمِ (the preposition بِ)',
      'بِسْمِ (preposition phrase) | attached to | (implied verb)',
      'ٱللَّهِ | possessive construction | بِسْمِ (noun)',
      'ٱلرَّحْمَٰنِ | adjective | ٱللَّهِ',
      'ٱلرَّحِيمِ | adjective | ٱللَّهِ',
    ]);
    // A tap selects the dependent: its word, or a phrase's first word.
    expect(lines.map(l => l.select)).toEqual([1, 1, 2, 3, 4]);
  });

  it('give a word shown again from an earlier graph its āyah, and select nothing for it', () => {
    const lines = relationLines([graphs[2]], { surah: 1, ayah: 3 }, record);
    expect(read(lines)[0]).toBe('لِلَّهِ (proper noun) (1:2) | preposition phrase | لِلَّهِ (the preposition لِ) (1:2)');
    expect(lines.map(l => l.select)).toEqual([null, 1, 2]);
  });

  it('name no segment where the treebank’s count and the rule disagree (6:150:2)', () => {
    const g: Graph = { nodes: [[1, 1, 1, 0, false], [1, 1, 1, 1, false]], phrases: [], edges: [{ label: 'gen', dep: 1, head: 0 }] };
    const wrong = { ...RECORDS['1:1:1'], n: 3 };
    const lines = relationLines([g], { surah: 1, ayah: 1 }, () => wrong);
    expect(read(lines)).toEqual(['بِسْمِ | preposition phrase | بِسْمِ']);
  });

  it('read a hidden pronoun with its pronoun, and select nothing for it', () => {
    const g: Graph = {
      nodes: [[1, 5, 1, 0, false], { hidden: 'PRON', pronoun: 'نَحْنُ' }],
      phrases: [],
      edges: [{ label: 'subj', dep: 1, head: 0 }],
    };
    const lines = relationLines([g], { surah: 1, ayah: 5 }, () => undefined);
    expect(read(lines)).toEqual(['(implied pronoun نَحْنُ) | subject of a verb | 1:5:1']);
    expect(lines[0].select).toBeNull();
  });

  it('are in Arabic with the corpus’s own terms', async () => {
    await i18n.changeLanguage('ar');
    const lines = relationLines([graphs[0]], { surah: 1, ayah: 1 }, record);
    expect(read(lines)[1]).toBe('بِسْمِ (جار ومجرور) | متعلق | (فعل محذوف)');
    expect(read(lines)[2]).toBe('ٱللَّهِ | مضاف إليه | بِسْمِ (اسم)');
    await i18n.changeLanguage('en');
  });
});

const FATIHAH_1 = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';
const words = ['1:1:1', '1:1:2', '1:1:3', '1:1:4'].map(k => RECORDS[k]);
const pressables = (r: ReactTestRenderer) =>
  r.root.findAll(n => n.props.accessibilityRole === 'button' && typeof n.props.onPress === 'function');
const texts = (r: ReactTestRenderer) =>
  r.root.findAllByType(Text).map(n => [n.props.children].flat().filter(c => typeof c === 'string').join(''));

async function panel(over: { graphs?: Graph[]; selected?: number | null; onSelect?: (p: number) => void } = {}) {
  let r!: ReactTestRenderer;
  await act(async () => {
    r = create(
      <WordsPanel
        view={{ state: 'ready', words, graphs: over.graphs ?? [graphs[0]] }}
        surah={1}
        ayah={1}
        arabic={FATIHAH_1}
        selected={over.selected ?? null}
        onSelect={over.onSelect ?? (() => undefined)}
      />,
    );
  });
  return r;
}

describe('the Words tab', () => {
  it('lists the āyah’s words in reading order: the word, its meaning, its root', async () => {
    const r = await panel();
    const rows = pressables(r).filter(n => n.props.accessibilityState?.selected !== undefined);
    expect(rows.map(n => n.props.accessibilityLabel)).toEqual([
      'بِسْمِ — In (the) name — س م و',
      'ٱللَّهِ — (of) Allah, — أ ل ه',
      'ٱلرَّحْمَٰنِ — the Most Gracious, — ر ح م',
      'ٱلرَّحِيمِ — the Most Merciful. — ر ح م',
    ]);
  });

  it('marks the selected word’s row, and a tap on a row or a line selects', async () => {
    const onSelect = jest.fn();
    const r = await panel({ selected: 3, onSelect });
    const rows = pressables(r).filter(n => n.props.accessibilityState?.selected !== undefined);
    expect(rows.map(n => n.props.accessibilityState.selected)).toEqual([false, false, true, false]);
    await act(async () => rows[1].props.onPress());
    expect(onSelect).toHaveBeenLastCalledWith(2);
    const lines = pressables(r).filter(n => n.props.accessibilityState === undefined);
    await act(async () => lines[3].props.onPress());
    expect(onSelect).toHaveBeenLastCalledWith(3);
  });

  it('writes a word without the pause mark the text sets after it', async () => {
    let r!: ReactTestRenderer;
    await act(async () => {
      r = create(
        <WordsPanel
          view={{ state: 'ready', words: [RECORDS['1:1:1'], RECORDS['1:1:2']], graphs: [] }}
          surah={2}
          ayah={255}
          arabic={'بِسْمِ ٱللَّهِ ۚ'}
          selected={null}
          onSelect={() => undefined}
        />,
      );
    });
    const rows = pressables(r).filter(n => n.props.accessibilityState?.selected !== undefined);
    expect(rows[1].props.accessibilityLabel.split(' — ')[0]).toBe('ٱللَّهِ');
  });

  it('shows the grammar under the list, and no section at all for an āyah with no graph', async () => {
    const r = await panel();
    expect(texts(r)).toContain('Grammar (iʿrāb)');
    expect(texts(r)).toContain('⁨ٱللَّهِ⁩ — possessive construction → ⁨بِسْمِ⁩ (noun)');
    const none = await panel({ graphs: [] });
    expect(texts(none)).not.toContain('Grammar (iʿrāb)');
  });

  it('in Arabic gives no English meaning, and reads the lines right to left', async () => {
    await i18n.changeLanguage('ar');
    const r = await panel();
    const rows = pressables(r).filter(n => n.props.accessibilityState?.selected !== undefined);
    expect(rows[0].props.accessibilityLabel).toBe('بِسْمِ — س م و');
    expect(texts(r)).toContain('ٱللَّهِ — مضاف إليه ← بِسْمِ (اسم)');
    expect(texts(r).join('\n')).not.toMatch(/name|Allah/);
    await i18n.changeLanguage('en');
  });
});
