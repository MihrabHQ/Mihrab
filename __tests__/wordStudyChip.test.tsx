/**
 * The word reader's chip (docs/quran-word-study-plan.md §5.3): after a hold
 * on the page, the word's meaning for four seconds; after the notice when
 * nothing played; a tap opens the sheet on the word whatever tab it keeps;
 * Ḥafṣ only, and nothing without the set.
 */
import * as React from 'react';
import { act } from 'react';
import { create, type ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';

let mockLanguage = 'en';
jest.mock('react-i18next', () => ({
  ...jest.requireActual('react-i18next'),
  useTranslation: () => ({
    t: (k: string, d?: unknown) => {
      const opts = d as { defaultValue?: string } | string | undefined;
      const tpl = typeof opts === 'string' ? opts : (opts?.defaultValue ?? k);
      return tpl.replace(/\{\{(\w+)\}\}/g, (_, key) => String((opts as Record<string, unknown>)?.[key] ?? ''));
    },
    i18n: { language: mockLanguage },
  }),
}));
jest.mock('../src/hooks/useAppPalette', () => ({
  useAppPalette: () => ({
    isDark: false,
    palette: { card: '#eee', text: '#000', textSolid: '#000', muted: '#666', border: '#ccc' },
  }),
}));
jest.mock('../src/i18n/useLayoutRtl', () => ({ useLayoutRtl: () => false }));
jest.mock('../src/quran/useMushafPageFont', () => ({
  useMushafPageFont: () => ({ family: 'QCF_P001', failed: false }),
}));
const mockReaders: Array<(w: unknown) => void> = [];
const mockSilents: Array<(why: string) => void> = [];
jest.mock('../src/quran/audio/wordReader', () => ({
  onWordReaderRead: (fn: (w: unknown) => void) => {
    mockReaders.push(fn);
    return () => mockReaders.splice(mockReaders.indexOf(fn), 1);
  },
  subscribeWordReaderSilent: (fn: (why: string) => void) => {
    mockSilents.push(fn);
    return () => mockSilents.splice(mockSilents.indexOf(fn), 1);
  },
}));
let mockHere = true;
jest.mock('../src/quran/wordStudy/wordStudyStore', () => {
  const { parseWordLine } = jest.requireActual('../src/quran/wordStudy/parse');
  return {
    wordStudyAyah: async (surah: number, ayah: number) =>
      mockHere && surah === 1 && ayah === 1
        ? {
            words: [
              { m: 'In (the) name', s: parseWordLine('bi+ POS:N LEM:{som ROOT:smw M GEN') },
              { m: '(of) Allah,', s: parseWordLine('POS:PN LEM:{ll~ah ROOT:Alh GEN') },
            ],
            graphs: [],
          }
        : null,
  };
});

import { CHIP_MS, WordReaderChip } from '../src/quran/wordStudy/WordReaderChip';
import { NOTICE_MS } from '../src/quran/WordReaderNotice';

const held = (position: number) => ({ surah: 1, ayah: 1, position, isEnd: false, text: '', advance: 1 });
const texts = (r: ReactTestRenderer) =>
  r.root.findAllByType(Text).map(n => {
    const kids = n.props.children as unknown;
    return (Array.isArray(kids) ? kids : [kids]).filter(x => typeof x === 'string').join('');
  });
const chip = (r: ReactTestRenderer) =>
  r.root.findAll(n => n.props.accessibilityRole === 'button' && typeof n.props.onPress === 'function')[0] ?? null;

async function lift(position: number) {
  await act(async () => {
    for (const l of mockReaders) l(held(position));
  });
}

let onOpen: jest.Mock;
async function render(riwayah: 'hafs' | 'warsh' = 'hafs', hidden = false) {
  let r!: ReactTestRenderer;
  await act(async () => {
    r = create(<WordReaderChip riwayah={riwayah} hidden={hidden} onOpen={onOpen} />);
  });
  return r;
}

beforeEach(() => {
  jest.useFakeTimers();
  mockLanguage = 'en';
  mockHere = true;
  onOpen = jest.fn();
});
afterEach(() => {
  jest.useRealTimers();
});

describe('the word reader’s chip', () => {
  it('shows the held word’s meaning, then goes after four seconds', async () => {
    const r = await render();
    expect(chip(r)).toBeNull();
    await lift(2);
    expect(texts(r)).toContain('(of) Allah,');
    act(() => jest.advanceTimersByTime(CHIP_MS - 1));
    expect(chip(r)).not.toBeNull();
    act(() => jest.advanceTimersByTime(1));
    expect(chip(r)).toBeNull();
  });

  it('is replaced by the next hold', async () => {
    const r = await render();
    await lift(2);
    await lift(1);
    expect(texts(r)).toContain('In (the) name');
    expect(texts(r)).not.toContain('(of) Allah,');
  });

  it('opens the sheet on the word, asked for, and goes', async () => {
    const r = await render();
    await lift(2);
    act(() => chip(r)!.props.onPress());
    expect(onOpen).toHaveBeenCalledWith({ surah: 1, ayah: 1 }, 1, 2, true);
    expect(chip(r)).toBeNull();
  });

  it('stands aside while the notice says why nothing played, then shows for its own four seconds', async () => {
    const r = await render();
    await lift(2);
    act(() => {
      for (const s of mockSilents) s('no-timing');
    });
    expect(chip(r)).toBeNull();
    act(() => jest.advanceTimersByTime(NOTICE_MS));
    expect(texts(r)).toContain('(of) Allah,');
    act(() => jest.advanceTimersByTime(CHIP_MS));
    expect(chip(r)).toBeNull();
  });

  it('in Arabic shows the root, not the English', async () => {
    mockLanguage = 'ar';
    const r = await render();
    await lift(1);
    expect(texts(r)).toContain('Root ⁨س م و⁩');
    expect(texts(r).join('|')).not.toContain('In (the) name');
  });

  it('shows nothing without the set, on another riwayah, or with the sheet up', async () => {
    mockHere = false;
    const none = await render();
    await lift(1);
    expect(chip(none)).toBeNull();

    mockHere = true;
    mockReaders.length = 0;
    const warsh = await render('warsh');
    expect(mockReaders).toHaveLength(0);
    expect(chip(warsh)).toBeNull();

    const up = await render('hafs', true);
    await lift(1);
    expect(chip(up)).toBeNull();
  });
});
