/**
 * A drilled range, on the page and in the player:
 *   - its end can be chosen by tapping an ayah (rangePick.ts);
 *   - its ayahs are washed on the page while it plays (ayahMarks.ts);
 *   - the player says which time round it is on (playback.ts, MiniPlayer).
 */
import React from 'react';
import { readFileSync } from 'fs';
import { join } from 'path';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

jest.mock('../src/hooks/useAppPalette', () => ({
  useAppPalette: () => ({
    isDark: false,
    palette: new Proxy({}, { get: () => '#123456' }),
  }),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

import '../src/i18n';
import {
  cancelRangePick,
  getRangePick,
  RANGE_PICK_MS,
  startRangePick,
  takeRangePick,
} from '../src/quran/audio/rangePick';
import { RangePickBanner } from '../src/quran/audio/RangePickBanner';
import { ayahTint } from '../src/quran/ayahMarks';

const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');

describe('picking the end on the page', () => {
  afterEach(() => {
    cancelRangePick();
    jest.useRealTimers();
  });

  it('the next ayah tapped in the surah is the other end, in page order', () => {
    startRangePick(67, 12);
    expect(takeRangePick(67, 5)).toEqual({ from: 5, to: 12, purpose: 'play' });
    // Taken once: the tap after it is an ordinary tap.
    expect(takeRangePick(67, 9)).toBeNull();
    startRangePick(67, 12);
    expect(takeRangePick(67, 20)).toEqual({ from: 12, to: 20, purpose: 'play' });
    startRangePick(67, 12);
    expect(takeRangePick(67, 12)).toEqual({ from: 12, to: 12, purpose: 'play' });
  });

  it('a tap in another surah is not an end, and leaves the wait standing', () => {
    startRangePick(67, 12);
    expect(takeRangePick(68, 3)).toBeNull();
    expect(getRangePick()).toMatchObject({ surah: 67, from: 12 });
  });

  it('lapses by itself, so a tap an hour later is not a range', () => {
    jest.useFakeTimers();
    startRangePick(2, 30);
    jest.advanceTimersByTime(RANGE_PICK_MS + 1);
    expect(getRangePick()).toBeNull();
    expect(takeRangePick(2, 40)).toBeNull();
  });

  it('says so over the page while it waits, with a way out', () => {
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(<RangePickBanner />);
    });
    expect(tree.toJSON()).toBeNull();
    act(() => startRangePick(2, 30));
    expect(JSON.stringify(tree.toJSON())).toContain('Tap the ayah the range ends on (from ayah 30)');
    const cancel = tree.root.findAll(
      n => n.props.accessibilityLabel === 'Cancel' && typeof n.props.onPress === 'function',
    )[0];
    act(() => cancel.props.onPress());
    expect(tree.toJSON()).toBeNull();
    expect(getRangePick()).toBeNull();
    act(() => tree.unmount());
  });

  it('is offered in the Range boxes, taken by the sheet, and shown by all three hosts', () => {
    const controls = read('src/quran/audio/RecitationControls.tsx');
    expect(controls).toMatch(/startRangePick\(surahNumber, range\.from\);\s*onStartPlayback\?\.\(\);/);
    const sheet = read('src/quran/mushaf/AyahActionSheet.tsx');
    expect(sheet).toContain('takeRangePick(openedSurah, openedAyah)');
    expect(sheet).toContain('presetRange={pickedRange}');
    for (const host of [
      'src/quran/MushafPhoneReader.tsx',
      'src/quran/MushafSpreadReader.tsx',
      'src/screens/quran/TranslationSurahScreen.tsx',
    ]) {
      expect(read(host)).toContain('<RangePickBanner />');
    }
  });
});

describe('the drilled range on the page', () => {
  const base = { accentColor: '#008000', nightMode: false, bookmarks: [] };

  it('is washed, more faintly than the ayah being recited', () => {
    const tint = ayahTint({
      ...base,
      playing: { surah: 2, ayah: 6 },
      playingRange: { surah: 2, from: 5, to: 8 },
    });
    expect(tint(2, 4)).toBeNull();
    expect(tint(2, 9)).toBeNull();
    expect(tint(3, 5)).toBeNull();
    expect(tint(2, 5)).toBe('rgba(0,128,0,0.07)');
    expect(tint(2, 8)).toBe('rgba(0,128,0,0.07)');
    // The ayah being recited stands out of it.
    expect(tint(2, 6)).toBe('rgba(0,128,0,0.22)');
  });

  it('never hides a mark the reader made', () => {
    const tint = ayahTint({
      ...base,
      khatmahPosition: { surah: 2, ayah: 7 },
      playingRange: { surah: 2, from: 5, to: 8 },
    });
    expect(tint(2, 7)).not.toBe('rgba(0,128,0,0.07)');
    expect(tint(2, 7)).not.toBeNull();
  });

  it('reaches the page from the player through the marks, keyed on its ends alone', () => {
    const core = read('src/quran/mushafReaderCore.tsx');
    expect(core).toContain('const rangeKey = drilled ? `${drilled.surah}:${drilled.from}:${drilled.to}` : \'\';');
    expect(core).toMatch(/\[quran\.bookmarks, plan, readingKey, anchorBookmarkId, islamicDay, rangeKey\]/);
    const surface = read('src/quran/MushafTextPageSurface.tsx');
    expect(surface.match(/\n\s*playingRange,\n/g)?.length).toBe(6);
  });
});

describe('which time round', () => {
  const playback = read('src/quran/audio/playback.ts');

  it('a drill carries its range and its rounds; a listen carries none', () => {
    // Only `playRange` with its repeats sets it…
    expect(playback).toMatch(/drilled = \{ surah: from\.surah, from: from\.ayah, to: to\.ayah, round: 1, rounds \}/);
    expect(playback).toMatch(/const rounds = opts\.loop \? 0 :/);
    expect(playback).toContain('setStatus({ active: from, playing: true, resting: false, range: drilled });');
    // …and every other start, the stop and the queue running out clear it.
    // A range, a listen, and several ranges as one queue (today's revision in the car).
    expect(playback.match(/needsDownload: null, range: null \}\);/g)?.length).toBe(3);
    expect(playback).toContain('setStatus({ active: null, playing: false, loading: false, range: null });');
    expect(playback).toMatch(/function drillEndedAt[\s\S]{0,120}if \(status\.range\) setStatus\(\{ range: null \}\);/);
  });

  it("a new round is the range's last ayah giving way to its first", () => {
    expect(playback).toContain(
      'const turned = r.to > r.from ? prev === r.to && ref.ayah === r.from : prev != null;',
    );
    expect(playback).toContain('if (ref && !resting) noteRangeTrack(ref);');
  });

  it('is said in the player while there is more than one', () => {
    const mini = read('src/quran/audio/MiniPlayer.tsx');
    expect(mini).toMatch(/range && range\.rounds > 1 \? \(/);
    expect(mini).toContain('{`↻ ${range.round}/${range.rounds}`}');
  });
});
