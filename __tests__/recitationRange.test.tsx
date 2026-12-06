/**
 * The range player in the ayah sheet's Play section.
 *
 * Two things a reader ran into: a range they had typed was ignored by the
 * Play button above it, and the two boxes were bare numbers that had to be
 * deleted by hand before a new one could be typed.
 */
import React from 'react';
import { readFileSync } from 'fs';
import { join } from 'path';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { TextInput } from 'react-native';

jest.mock('../src/quran/audio/playback', () => ({
  playRange: jest.fn(async () => undefined),
  setPlaybackRate: jest.fn(async () => undefined),
}));
jest.mock('../src/quran/audio/audioStore', () => ({
  surahAudioStatus: jest.fn(async () => ({ have: 0, total: 7, missing: [1, 2, 3, 4, 5, 6, 7] })),
  deleteSurahAudio: jest.fn(async () => undefined),
}));
jest.mock('../src/hooks/useAppPalette', () => ({
  useAppPalette: () => ({
    isDark: false,
    palette: new Proxy({}, { get: () => '#123456' }),
  }),
}));
jest.mock('../src/quran/audio/ReciterPickerSheet', () => ({ ReciterPickerSheet: () => null }));
jest.mock('../src/quran/audio/ReadingVoiceHint', () => ({ ReadingVoiceHint: () => null }));
jest.mock('../src/quran/audio/WholeSurahNotice', () => ({ WholeSurahSurahRow: () => null }));

import { parseAyahRange, RecitationControls } from '../src/quran/audio/RecitationControls';
import { playRange } from '../src/quran/audio/playback';

const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');

describe('parseAyahRange', () => {
  it('clamps to the surah and never ends before it starts', () => {
    expect(parseAyahRange('5', '12', 286)).toEqual({ from: 5, to: 12 });
    expect(parseAyahRange('', '', 286)).toEqual({ from: 1, to: 286 });
    expect(parseAyahRange('0', '999', 7)).toEqual({ from: 1, to: 7 });
    expect(parseAyahRange('9', '3', 20)).toEqual({ from: 9, to: 9 });
  });
});

describe('the range boxes', () => {
  let tree: ReactTestRenderer;
  const onRangeChange = jest.fn();
  const box = (field: 'from' | 'to') =>
    tree.root.findAllByType(TextInput).find(n => n.props.testID === `recitation-range-${field}`)!;

  beforeEach(async () => {
    onRangeChange.mockClear();
    (playRange as jest.Mock).mockClear();
    await act(async () => {
      tree = create(<RecitationControls surahNumber={2} ayah={20} onRangeChange={onRangeChange} />);
    });
  });
  afterEach(() => act(() => tree.unmount()));

  it('are named, numeric, and start at 1 to the ayah the sheet opened on', () => {
    expect(box('from').props.value).toBe('1');
    expect(box('to').props.value).toBe('20');
    for (const f of ['from', 'to'] as const) {
      expect(box(f).props.keyboardType).toBe('number-pad');
      expect(box(f).props.inputMode).toBe('numeric');
    }
    const texts = JSON.stringify(tree.toJSON());
    expect(texts).toContain('From ayah');
    expect(texts).toContain('To ayah');
    // Nothing typed yet: the host's Play is not taken over.
    expect(onRangeChange).toHaveBeenLastCalledWith(null);
  });

  it('empty when pressed, and take the old number back when left empty', () => {
    act(() => box('to').props.onFocus());
    expect(box('to').props.value).toBe('');
    act(() => box('to').props.onBlur());
    expect(box('to').props.value).toBe('20');
    expect(onRangeChange).toHaveBeenLastCalledWith(null);
  });

  it('report the typed range to the host, digits only', () => {
    act(() => box('from').props.onFocus());
    act(() => box('from').props.onChangeText('5a'));
    act(() => box('from').props.onBlur());
    expect(box('from').props.value).toBe('5');
    expect(onRangeChange).toHaveBeenLastCalledWith({ from: 5, to: 20 });
    act(() => box('to').props.onFocus());
    act(() => box('to').props.onChangeText('12'));
    act(() => box('to').props.onBlur());
    expect(onRangeChange).toHaveBeenLastCalledWith({ from: 5, to: 12 });
  });

  it('keep the end inside the range: never before the start, never past the surah', () => {
    act(() => box('from').props.onFocus());
    act(() => box('from').props.onChangeText('40'));
    act(() => box('from').props.onBlur());
    // The start moved past the end (20): the end goes with it.
    expect(box('to').props.value).toBe('40');
    act(() => box('to').props.onFocus());
    // While typing the end, the box says what it will take.
    expect(box('to').props.placeholder).toBe('40–286');
    act(() => box('to').props.onChangeText('7'));
    act(() => box('to').props.onBlur());
    expect(box('to').props.value).toBe('40');
    act(() => box('to').props.onFocus());
    act(() => box('to').props.onChangeText('999'));
    act(() => box('to').props.onBlur());
    expect(box('to').props.value).toBe('286');
    expect(onRangeChange).toHaveBeenLastCalledWith({ from: 40, to: 286 });
  });

  it('offer the last ayah of the surah in one press, until the end is already there', () => {
    const last = () => tree.root.findAll(n => n.props.testID === 'recitation-range-to-last' && typeof n.type !== 'string');
    expect(last().length).toBeGreaterThan(0);
    expect(JSON.stringify(tree.toJSON())).toContain('To the last ayah (286)');
    act(() => last()[0].props.onPress());
    expect(box('to').props.value).toBe('286');
    expect(onRangeChange).toHaveBeenLastCalledWith({ from: 1, to: 286 });
    expect(last().length).toBe(0);
  });

  it('forget the range when the sheet moves to another ayah', async () => {
    act(() => box('from').props.onFocus());
    act(() => box('from').props.onChangeText('5'));
    act(() => box('from').props.onBlur());
    await act(async () => {
      tree.update(<RecitationControls surahNumber={2} ayah={30} onRangeChange={onRangeChange} />);
    });
    expect(box('from').props.value).toBe('1');
    expect(box('to').props.value).toBe('30');
    expect(onRangeChange).toHaveBeenLastCalledWith(null);
  });
});

describe("the sheet's own Play button", () => {
  const sheet = read('src/quran/mushaf/AyahActionSheet.tsx');
  it('plays the typed range, and says so', () => {
    expect(sheet).toContain('onRangeChange={setSetRange}');
    const at = sheet.indexOf("t('quran.playFromHere', 'Play from here')");
    const button = sheet.slice(at - 300, at + 700);
    expect(button).toMatch(/setRange\s*\?\s*`\$\{t\('quran\.playRange'/);
    expect(button).toMatch(/if \(setRange\) \{\s*void playRange\(\s*\{ surah, ayah: setRange\.from \},\s*\{ surah, ayah: setRange\.to \},/);
  });
});
