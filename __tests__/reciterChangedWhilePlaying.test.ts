/**
 * A reciter chosen while something plays takes it over there and then. The
 * choice was only written down: the queue kept the files of the voice before
 * him, and he was first heard when another surah was started.
 */
import TrackPlayer, { type Track } from '../src/quran/audio/engine';
import {
  chooseReciter,
  getPlaybackStatus,
  isListening,
  listenFrom,
  playRange,
  previewReciter,
  resumePlayback,
  stopPlayback,
} from '../src/quran/audio/playback';
import { getQuranState, setQuranPrefs } from '../src/quran/quranState';

jest.mock('../src/quran/audio/audioStore', () => ({
  localAudioPathIfAny: jest.fn(async () => null),
  prefetchAyahAudio: jest.fn(),
}));
jest.mock('../src/native/NowPlayingState', () => ({
  setNowPlayingState: jest.fn(),
}));

const tp = TrackPlayer as unknown as Record<string, jest.Mock>;
const queue: Track[] = [];
const heard: Record<string, (e: unknown) => void> = {};
const first = () => queue[0];

/** The player says it is on this ayah, playing or paused. */
function playerAt(surah: number, ayah: number, state: 'playing' | 'paused' = 'playing') {
  heard['playback-active-track-changed']({ track: { id: `${surah}:${ayah}:0`, url: 'x' }, index: 0 });
  heard['playback-state']({ state });
}

beforeEach(async () => {
  tp.addEventListener.mockImplementation((name: string, fn: (e: unknown) => void) => {
    heard[name] = fn;
    return { remove: () => undefined };
  });
  tp.reset.mockImplementation(async () => {
    queue.length = 0;
  });
  tp.add.mockImplementation(async (t: Track | Track[]) => {
    queue.push(...(Array.isArray(t) ? t : [t]));
  });
  tp.getQueue.mockImplementation(async () => [...queue]);
  tp.getActiveTrackIndex.mockImplementation(async () => 0);
  await stopPlayback();
  setQuranPrefs({ riwayah: 'hafs', reciterId: 'husary', shuffleSurahs: false });
  tp.play.mockClear();
});

describe('a reciter chosen while something plays', () => {
  it('goes on with the listen in his voice, from the ayah it is on', async () => {
    await listenFrom(18, 1);
    const before = first().url;
    playerAt(18, 10);
    await chooseReciter('minshawi');
    expect(getQuranState().prefs.reciterId).toBe('minshawi');
    expect(String(first().id)).toMatch(/^18:10:/);
    expect(first().url).not.toBe(before);
    expect(first().artist).not.toBe('');
    expect(getPlaybackStatus()).toMatchObject({ reciterId: 'minshawi', active: { surah: 18, ayah: 10 }, playing: true });
    expect(isListening()).toBe(true);
  });

  it('leaves the queue alone when he is the one already heard', async () => {
    await listenFrom(18, 1);
    tp.reset.mockClear();
    await chooseReciter('husary');
    expect(tp.reset).not.toHaveBeenCalled();
  });

  it('makes no sound while paused, and is the voice heard on Play', async () => {
    await listenFrom(18, 1);
    playerAt(18, 7, 'paused');
    tp.play.mockClear();
    await chooseReciter('minshawi');
    expect(tp.play).not.toHaveBeenCalled();
    await resumePlayback();
    expect(tp.play).toHaveBeenCalledTimes(1);
    expect(String(first().id)).toMatch(/^18:7:/);
    expect(getPlaybackStatus().reciterId).toBe('minshawi');
  });

  it('a passage goes on to its end; a drill begins again, still counted', async () => {
    await playRange({ surah: 2, ayah: 1 }, { surah: 2, ayah: 5 }, { useRepeats: false });
    playerAt(2, 3);
    await chooseReciter('minshawi');
    expect(queue.map(t => String(t.id).split(':')[1])).toEqual(['3', '4', '5']);

    const repeat = { eachAyah: 1, range: 2, pauseFactor: 0 };
    await playRange({ surah: 2, ayah: 1 }, { surah: 2, ayah: 3 }, { repeat });
    playerAt(2, 2);
    await chooseReciter('husary');
    expect(queue.map(t => String(t.id).split(':')[1])).toEqual(['1', '2', '3', '1', '2', '3']);
    expect(getPlaybackStatus().range).toMatchObject({ round: 1, rounds: 2 });
  });

  it('chosen while the first is still loading, only he is heard', async () => {
    const slow = listenFrom(36, 1);
    await new Promise(r => setImmediate(r));
    await Promise.all([slow, chooseReciter('minshawi')]);
    expect(new Set(queue.map(t => t.artist)).size).toBe(1);
    expect(String(first().id)).toMatch(/^36:1:/);
    expect(getPlaybackStatus().reciterId).toBe('minshawi');
  });

  it('after trying voices, the listen they broke into goes on', async () => {
    await listenFrom(18, 1);
    playerAt(18, 10);
    await previewReciter('husary-mujawwad');
    await previewReciter('minshawi');
    expect(String(first().id)).toMatch(/^1:1:/);
    await chooseReciter('minshawi');
    expect(String(first().id)).toMatch(/^18:10:/);
    expect(isListening()).toBe(true);
  });

  it('with nothing playing, only the choice is kept', async () => {
    await chooseReciter('minshawi');
    expect(tp.play).not.toHaveBeenCalled();
    expect(getQuranState().prefs.reciterId).toBe('minshawi');
  });
});
