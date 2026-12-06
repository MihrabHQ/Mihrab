/**
 * The ayah sheet's Play section: one choice of what to play, one button.
 *
 * It used to be four buttons that each played something different ("Play
 * from here", "Play this ayah", "Play on repeat", "Play range"), with
 * repeat settings that applied to only some of them, and a range a reader
 * had typed was ignored by the Play button above it. The two range boxes
 * were bare numbers that had to be deleted by hand.
 */
import React from 'react';
import { readFileSync } from 'fs';
import { join } from 'path';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { TextInput } from 'react-native';
import AsyncStorage from '../src/storage/appStorage';

jest.mock('../src/quran/audio/playback', () => ({
  playRange: jest.fn(async () => undefined),
  playFromAyah: jest.fn(async () => undefined),
  playAyahOnRepeat: jest.fn(async () => undefined),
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
import { playAyahOnRepeat, playFromAyah, playRange } from '../src/quran/audio/playback';
import { setQuranPrefs } from '../src/quran/quranState';
import { _resetPlayChoicesForTests, rememberPlayChoice } from '../src/quran/audio/playChoice';

const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');

describe('parseAyahRange', () => {
  it('clamps to the surah and never ends before it starts', () => {
    expect(parseAyahRange('5', '12', 286)).toEqual({ from: 5, to: 12 });
    expect(parseAyahRange('', '', 286)).toEqual({ from: 1, to: 286 });
    expect(parseAyahRange('0', '999', 7)).toEqual({ from: 1, to: 7 });
    expect(parseAyahRange('9', '3', 20)).toEqual({ from: 9, to: 9 });
  });
});

describe('the Play section', () => {
  let tree: ReactTestRenderer;
  const pressables = (role: string) =>
    tree.root.findAll(
      n => n.props.accessibilityRole === role && typeof n.props.onPress === 'function' && typeof n.type !== 'string',
    );
  /** A radio of the "what to play" row (or any segmented choice), by its label. */
  const radio = (label: string) => pressables('radio').find(n => n.props.accessibilityLabel === label)!;
  const choose = (label: string) => act(() => radio(label).props.onPress());
  /** The one Play button: the emphasised action inside the play row. */
  const playButton = () =>
    tree.root
      .findAll(n => n.props.testID === 'recitation-play')[0]
      .findAll(n => n.props.accessibilityRole === 'button' && typeof n.props.onPress === 'function')[0];
  const box = (field: 'from' | 'to') =>
    tree.root.findAllByType(TextInput).find(n => n.props.testID === `recitation-range-${field}`);
  const text = () => JSON.stringify(tree.toJSON());

  beforeEach(async () => {
    for (const f of [playRange, playFromAyah, playAyahOnRepeat]) (f as jest.Mock).mockClear();
    act(() => setQuranPrefs({ repeat: { eachAyah: 1, range: 1, pauseFactor: 0 } }));
    await AsyncStorage.removeItem('mihrab.quran.playChoice.v1');
    _resetPlayChoicesForTests();
    await act(async () => {
      tree = create(<RecitationControls surahNumber={2} ayah={20} />);
    });
  });
  afterEach(() => act(() => tree.unmount()));

  it('opens on "From here": no boxes, no repeats, and a button that says what it does', () => {
    expect(radio('From here').props.accessibilityState).toEqual({ selected: true });
    expect(box('from')).toBeUndefined();
    expect(text()).not.toContain('Repeat');
    expect(text()).not.toContain('Pause between repeats');
    expect(playButton().props.accessibilityLabel).toBe('Play from ayah 20');
    act(() => playButton().props.onPress());
    expect(playFromAyah).toHaveBeenCalledWith(2, 20);
  });

  it('"This ayah": once, a number of times, or until stopped', () => {
    choose('This ayah');
    expect(text()).toContain('Repeat this ayah');
    expect(playButton().props.accessibilityLabel).toBe('Play ayah 20');
    act(() => playButton().props.onPress());
    expect(playRange).toHaveBeenLastCalledWith(
      { surah: 2, ayah: 20 }, { surah: 2, ayah: 20 }, { useRepeats: false });

    choose('3×');
    expect(playButton().props.accessibilityLabel).toBe('Play ayah 20 · 3×');
    // Something repeats now, so the rest between repeats is offered.
    expect(text()).toContain('Pause between repeats');
    act(() => playButton().props.onPress());
    expect(playRange).toHaveBeenLastCalledWith(
      { surah: 2, ayah: 20 }, { surah: 2, ayah: 20 },
      { repeat: { eachAyah: 3, range: 1, pauseFactor: 0 } });

    choose('∞');
    expect(playButton().props.accessibilityLabel).toBe('Play ayah 20 · ∞');
    act(() => playButton().props.onPress());
    expect(playAyahOnRepeat).toHaveBeenCalledWith(2, 20);
  });

  it('"Whole surah" needs no typing', () => {
    choose('Whole surah');
    expect(box('from')).toBeUndefined();
    expect(text()).toContain('Repeat the surah');
    act(() => playButton().props.onPress());
    expect(playRange).toHaveBeenLastCalledWith({ surah: 2, ayah: 1 }, { surah: 2, ayah: 286 }, undefined);
  });

  describe('"Range"', () => {
    beforeEach(() => choose('Range'));

    it('shows two named, numeric boxes: from the tapped ayah to the foot of its page', () => {
      // 2:20 is on page 4 of the Madinah muṣḥaf, which ends at 2:24.
      expect(box('from')!.props.value).toBe('20');
      expect(box('to')!.props.value).toBe('24');
      for (const f of ['from', 'to'] as const) {
        expect(box(f)!.props.keyboardType).toBe('number-pad');
        expect(box(f)!.props.inputMode).toBe('numeric');
      }
      expect(text()).toContain('From ayah');
      expect(text()).toContain('To ayah');
      expect(text()).toContain('Repeat the range');
      expect(playButton().props.accessibilityLabel).toBe('Play 20–24');
    });

    it('a box empties when pressed, and takes the old number back when left empty', () => {
      act(() => box('to')!.props.onFocus());
      expect(box('to')!.props.value).toBe('');
      act(() => box('to')!.props.onBlur());
      expect(box('to')!.props.value).toBe('24');
    });

    it('plays what was typed, digits only, with the saved repeats in the label', () => {
      act(() => box('from')!.props.onFocus());
      act(() => box('from')!.props.onChangeText('5a'));
      act(() => box('from')!.props.onBlur());
      act(() => box('to')!.props.onFocus());
      act(() => box('to')!.props.onChangeText('12'));
      act(() => box('to')!.props.onBlur());
      expect(playButton().props.accessibilityLabel).toBe('Play 5–12');
      act(() => setQuranPrefs({ repeat: { eachAyah: 1, range: 3, pauseFactor: 0 } }));
      expect(playButton().props.accessibilityLabel).toBe('Play 5–12 · 3×');
      act(() => playButton().props.onPress());
      expect(playRange).toHaveBeenLastCalledWith({ surah: 2, ayah: 5 }, { surah: 2, ayah: 12 }, undefined);
    });

    it('keeps the end inside the range: never before the start, never past the surah', () => {
      act(() => box('from')!.props.onFocus());
      act(() => box('from')!.props.onChangeText('40'));
      act(() => box('from')!.props.onBlur());
      // The start moved past the end (24): the end goes with it.
      expect(box('to')!.props.value).toBe('40');
      act(() => box('to')!.props.onFocus());
      // While typing the end, the box says what it will take.
      expect(box('to')!.props.placeholder).toBe('40–286');
      act(() => box('to')!.props.onChangeText('7'));
      act(() => box('to')!.props.onBlur());
      expect(box('to')!.props.value).toBe('40');
      act(() => box('to')!.props.onFocus());
      act(() => box('to')!.props.onChangeText('999'));
      act(() => box('to')!.props.onBlur());
      expect(box('to')!.props.value).toBe('286');
    });

    it("offers the surah's last ayah in one press, until the end is already there", () => {
      const last = () =>
        tree.root.findAll(n => n.props.testID === 'recitation-range-to-last' && typeof n.type !== 'string');
      expect(text()).toContain('To the last ayah (286)');
      act(() => last()[0].props.onPress());
      expect(box('to')!.props.value).toBe('286');
      expect(last().length).toBe(0);
    });

    it('offers the page the reader is on, in one press', () => {
      const page = () =>
        tree.root.findAll(n => n.props.testID === 'recitation-range-this-page' && typeof n.type !== 'string');
      // Page 4 holds 2:17–2:24.
      expect(text()).toContain('This page (17–24)');
      act(() => page()[0].props.onPress());
      expect(box('from')!.props.value).toBe('17');
      expect(box('to')!.props.value).toBe('24');
      expect(page().length).toBe(0);
    });

    it('one step past ten times is until stopped', () => {
      act(() => setQuranPrefs({ repeat: { eachAyah: 2, range: 10, pauseFactor: 1 } }));
      const plus = pressables('button').find(n => n.props.accessibilityLabel === 'Repeat the range +')!;
      act(() => plus.props.onPress());
      expect(playButton().props.accessibilityLabel).toBe('Play 20–24 · ∞');
      act(() => playButton().props.onPress());
      expect(playRange).toHaveBeenLastCalledWith(
        { surah: 2, ayah: 20 }, { surah: 2, ayah: 24 },
        { loop: true, repeat: { eachAyah: 2, range: 1, pauseFactor: 1 } });
      const minus = pressables('button').find(n => n.props.accessibilityLabel === 'Repeat the range −')!;
      act(() => minus.props.onPress());
      expect(playButton().props.accessibilityLabel).toBe('Play 20–24 · 10×');
    });

    it('starts again from the new ayah when the sheet moves', async () => {
      act(() => box('from')!.props.onFocus());
      act(() => box('from')!.props.onChangeText('5'));
      act(() => box('from')!.props.onBlur());
      await act(async () => {
        tree.update(<RecitationControls surahNumber={2} ayah={30} />);
      });
      // 2:30 is on page 6, which ends at 2:37.
      expect(box('from')!.props.value).toBe('30');
      expect(box('to')!.props.value).toBe('37');
    });
  });

  it('brings back the range last played in this surah, when opened inside it', async () => {
    choose('Range');
    for (const [f, v] of [['from', '5'], ['to', '25']] as const) {
      act(() => box(f)!.props.onFocus());
      act(() => box(f)!.props.onChangeText(v));
      act(() => box(f)!.props.onBlur());
    }
    act(() => playButton().props.onPress());
    // Reopened on an ayah inside 5–25: Range, already filled in.
    act(() => tree.unmount());
    await act(async () => {
      tree = create(<RecitationControls surahNumber={2} ayah={9} />);
    });
    expect(radio('Range').props.accessibilityState).toEqual({ selected: true });
    expect(box('from')!.props.value).toBe('5');
    expect(box('to')!.props.value).toBe('25');
    // Opened elsewhere in the surah, it is a new question.
    act(() => tree.unmount());
    await act(async () => {
      tree = create(<RecitationControls surahNumber={2} ayah={40} />);
    });
    expect(radio('From here').props.accessibilityState).toEqual({ selected: true });
    // Another surah has its own memory.
    rememberPlayChoice(67, { mode: 'range', from: 1, to: 5 });
    act(() => tree.unmount());
    await act(async () => {
      tree = create(<RecitationControls surahNumber={67} ayah={3} />);
    });
    expect(box('to')!.props.value).toBe('5');
  });

  it('opened on a surah alone, offers only what needs no ayah', async () => {
    await act(async () => {
      tree.update(<RecitationControls surahNumber={2} />);
    });
    expect(radio('From here')).toBeUndefined();
    expect(radio('This ayah')).toBeUndefined();
    expect(radio('Whole surah').props.accessibilityState).toEqual({ selected: true });
  });
});

describe('the sheet', () => {
  const sheet = read('src/quran/mushaf/AyahActionSheet.tsx');
  it('has no play buttons of its own any more: the controls hold the one', () => {
    expect(sheet).not.toMatch(/playFromAyah|playAyahOnRepeat|quran\.playThisAyah|quran\.playOnRepeat/);
    expect(sheet).toMatch(/<RecitationControls\s+surahNumber=\{surah\}\s+ayah=\{ayah\}/);
  });
  it('speed and reciter come after Play: set once, rarely touched', () => {
    const controls = read('src/quran/audio/RecitationControls.tsx');
    const at = (x: string) => controls.indexOf(x);
    expect(at('testID="recitation-play"')).toBeGreaterThan(-1);
    expect(at("<SectionHead label={t('quran.speed', 'Speed')} tight />")).toBeGreaterThan(
      at('testID="recitation-play"'),
    );
    expect(at("label={t('quran.reciter', 'Reciter')}")).toBeGreaterThan(
      at("<SectionHead label={t('quran.speed', 'Speed')} tight />"),
    );
  });
});
