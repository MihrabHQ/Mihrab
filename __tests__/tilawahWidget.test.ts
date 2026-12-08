/**
 * The Tilawah widget: its controls are the Tilawah page's, and its card is
 * the listen's — not the reader's recitation.
 */
type MockStatus = { active: null | { surah: number; ayah: number }; playing: boolean; loading: boolean };
const mockState: { status: MockStatus; listening: boolean } = {
  status: { active: null, playing: false, loading: false },
  listening: false,
};
const mockPlayback = {
  getPlaybackStatus: jest.fn((): MockStatus => mockState.status),
  isListening: jest.fn((): boolean => mockState.listening),
  listenFrom: jest.fn(async () => undefined),
  listenNextSurah: jest.fn(async () => undefined),
  listenPreviousSurah: jest.fn(async () => undefined),
  pausePlayback: jest.fn(async () => undefined),
  resumePlayback: jest.fn(async () => undefined),
  setShuffleSurahs: jest.fn(),
  skipToNextAyah: jest.fn(async () => undefined),
  skipToPreviousAyah: jest.fn(async () => undefined),
  surahAfter: jest.fn((n: number) => (n >= 114 ? null : n + 1)),
  subscribePlayback: jest.fn(() => () => undefined),
};
jest.mock('../src/quran/audio/playback', () => new Proxy({}, { get: (_t, k) => (mockPlayback as Record<string | symbol, unknown>)[k] }));

let mockPlace: null | { surah: number; ayah: number; reciterId: string; at: number; pausedAt: null } = null;
jest.mock('../src/quran/audio/listenProgress', () => ({
  getListenProgress: () => mockPlace,
  loadListenProgress: jest.fn(async () => undefined),
  subscribeListenProgress: jest.fn(() => () => undefined),
}));

const mockPrefs = { shuffleSurahs: false, riwayah: 'hafs', reciterId: 'alafasy' };
jest.mock('../src/quran/quranState', () => ({
  getQuranState: () => ({ prefs: mockPrefs }),
  hydrateQuranState: jest.fn(async () => undefined),
  setQuranPrefs: jest.fn((p: Partial<typeof mockPrefs>) => Object.assign(mockPrefs, p)),
  subscribeQuranState: jest.fn(() => () => undefined),
}));

import { runTilawahWidgetAction } from '../src/widget/tilawahWidgetTask';
import { tilawahWidgetState } from '../src/widget/tilawahWidget';

beforeEach(() => {
  jest.clearAllMocks();
  mockState.status = { active: null, playing: false, loading: false };
  mockState.listening = false;
  mockPlace = { surah: 18, ayah: 10, reciterId: 'alafasy', at: 0, pausedAt: null };
  mockPrefs.shuffleSurahs = false;
});

describe('with a listen loaded, the controls are the page’s own', () => {
  beforeEach(() => {
    mockState.listening = true;
    mockState.status = { active: { surah: 18, ayah: 12 }, playing: true, loading: false };
  });

  it('play pauses a listen that plays, and resumes one that is paused', async () => {
    await runTilawahWidgetAction('play');
    expect(mockPlayback.pausePlayback).toHaveBeenCalled();
    mockState.status.playing = false;
    await runTilawahWidgetAction('play');
    expect(mockPlayback.resumePlayback).toHaveBeenCalled();
    expect(mockPlayback.listenFrom).not.toHaveBeenCalled();
  });

  it('the arrows move by surah and by ayah as the transport does', async () => {
    await runTilawahWidgetAction('nextSurah');
    await runTilawahWidgetAction('prevSurah');
    await runTilawahWidgetAction('nextAyah');
    await runTilawahWidgetAction('prevAyah');
    expect(mockPlayback.listenNextSurah).toHaveBeenCalledTimes(1);
    expect(mockPlayback.listenPreviousSurah).toHaveBeenCalledTimes(1);
    expect(mockPlayback.skipToNextAyah).toHaveBeenCalledTimes(1);
    expect(mockPlayback.skipToPreviousAyah).toHaveBeenCalledTimes(1);
  });
});

describe('with nothing of Tilawah loaded, they start the listen at its kept mockPlace', () => {
  it('play carries on where the listen stopped', async () => {
    await runTilawahWidgetAction('play');
    expect(mockPlayback.listenFrom).toHaveBeenCalledWith(18, 10);
  });

  it('play starts Al-Fātiḥah when there has never been a listen', async () => {
    mockPlace = null;
    await runTilawahWidgetAction('play');
    expect(mockPlayback.listenFrom).toHaveBeenCalledWith(1, 1);
  });

  it('is not the reader’s recitation: play over it starts the listen, not a resume', async () => {
    mockState.status = { active: { surah: 2, ayah: 255 }, playing: true, loading: false };
    await runTilawahWidgetAction('play');
    expect(mockPlayback.pausePlayback).not.toHaveBeenCalled();
    expect(mockPlayback.listenFrom).toHaveBeenCalledWith(18, 10);
    await runTilawahWidgetAction('nextSurah');
    expect(mockPlayback.listenNextSurah).not.toHaveBeenCalled();
    expect(mockPlayback.listenFrom).toHaveBeenLastCalledWith(19, 1);
  });

  it('a surah back goes to this surah’s start first, then the one before', async () => {
    await runTilawahWidgetAction('prevSurah');
    expect(mockPlayback.listenFrom).toHaveBeenLastCalledWith(18, 1);
    mockPlace = { surah: 18, ayah: 1, reciterId: '', at: 0, pausedAt: null };
    await runTilawahWidgetAction('prevSurah');
    expect(mockPlayback.listenFrom).toHaveBeenLastCalledWith(17, 1);
  });

  it('the ayah arrows step from the kept ayah, over a surah’s end', async () => {
    await runTilawahWidgetAction('nextAyah');
    expect(mockPlayback.listenFrom).toHaveBeenLastCalledWith(18, 11);
    await runTilawahWidgetAction('prevAyah');
    expect(mockPlayback.listenFrom).toHaveBeenLastCalledWith(18, 9);
    mockPlace = { surah: 18, ayah: 110, reciterId: '', at: 0, pausedAt: null };
    await runTilawahWidgetAction('nextAyah');
    expect(mockPlayback.listenFrom).toHaveBeenLastCalledWith(19, 1);
    mockPlace = { surah: 19, ayah: 1, reciterId: '', at: 0, pausedAt: null };
    await runTilawahWidgetAction('prevAyah');
    expect(mockPlayback.listenFrom).toHaveBeenLastCalledWith(18, 110);
  });

  it('next surah follows the shuffle’s step', async () => {
    mockPlayback.surahAfter.mockReturnValueOnce(77);
    await runTilawahWidgetAction('nextSurah');
    expect(mockPlayback.surahAfter).toHaveBeenCalledWith(18);
    expect(mockPlayback.listenFrom).toHaveBeenLastCalledWith(77, 1);
  });
});

it('shuffle is the page’s chip: the preference and the queue', async () => {
  await runTilawahWidgetAction('shuffle');
  expect(mockPrefs.shuffleSurahs).toBe(true);
  expect(mockPlayback.setShuffleSurahs).toHaveBeenLastCalledWith(true);
});

describe('the card', () => {
  it('is the listen’s place, paused, while nothing of Tilawah plays', () => {
    mockState.status = { active: { surah: 2, ayah: 255 }, playing: true, loading: false };
    const s = tilawahWidgetState();
    expect([s.surah, s.ayah, s.ayahCount]).toEqual([18, 10, 110]);
    expect(s.playing).toBe(false);
    expect(s.position).toBe('Ayah 10 of 110');
    expect(s.title).toBe('Al-Kahf');
  });

  it('follows the listen while it plays', () => {
    mockState.listening = true;
    mockState.status = { active: { surah: 18, ayah: 12 }, playing: true, loading: false };
    const s = tilawahWidgetState();
    expect([s.surah, s.ayah, s.playing]).toEqual([18, 12, true]);
  });
});
