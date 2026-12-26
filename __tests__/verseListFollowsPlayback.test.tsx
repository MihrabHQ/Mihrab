/**
 * The verse list keeps to the ayah being recited (useFollowPlayback.ts).
 */
import { act, create, type ReactTestRenderer } from '../jest/tree';
import type { PlaybackStatus } from '../src/quran/audio/playback';

let mockRiwayah = 'hafs';
jest.mock('../src/quran/audio/playback', () => ({
  get queueRiwayah() {
    return mockRiwayah;
  },
}));
import { rowsOfPlaying, useFollowPlayback } from '../src/screens/quran/useFollowPlayback';

const at = (surah: number, ayah: number, playing = true) =>
  ({ active: { surah, ayah }, playing }) as unknown as PlaybackStatus;

const list = { scrollToIndex: jest.fn(), scrollToOffset: jest.fn() };
const listRef = { current: list } as never;
const jumpTo = jest.fn();
const readEarlier = jest.fn();
const onSurah = jest.fn();

function Follow(props: { playback: PlaybackStatus; onScreen?: boolean; count?: number; windowStart?: number }) {
  useFollowPlayback({
    surahNumber: 2,
    onScreen: true,
    count: 286,
    windowStart: 0,
    readEarlier,
    listRef,
    jumpTo,
    onSurah,
    ...props,
  });
  return null;
}

let tree: ReactTestRenderer;
const show = (el: React.ReactElement) => act(async () => (tree ? tree.update(el) : (tree = create(el))) as never);
beforeEach(() => {
  mockRiwayah = 'hafs';
  tree = undefined as never;
  jest.clearAllMocks();
});
const lastRow = () => list.scrollToIndex.mock.calls.at(-1)?.[0].index;

it('goes from one ayah to the next', async () => {
  await show(<Follow playback={at(2, 1)} />);
  expect(list.scrollToIndex).not.toHaveBeenCalled();
  await show(<Follow playback={at(2, 2)} />);
  expect(lastRow()).toBe(1);
});

it('waits for the list, and does not count an ayah as shown before there is one', async () => {
  await show(<Follow playback={at(2, 100)} count={0} />);
  expect(list.scrollToIndex).not.toHaveBeenCalled();
  await show(<Follow playback={at(2, 100)} />);
  expect(lastRow()).toBe(99);
});

it('catches up when the screen comes back', async () => {
  await show(<Follow playback={at(2, 5)} />);
  await show(<Follow playback={at(2, 5)} onScreen={false} />);
  await show(<Follow playback={at(2, 9)} onScreen={false} />);
  expect(lastRow()).toBe(4);
  await show(<Follow playback={at(2, 9)} />);
  expect(lastRow()).toBe(8);
});

it('opens again at an ayah far above the window, and reads up to a near one', async () => {
  await show(<Follow playback={at(2, 3)} windowStart={200} />);
  expect(jumpTo).toHaveBeenCalledWith(3);
  await show(<Follow playback={at(2, 199)} windowStart={200} />);
  expect(readEarlier).toHaveBeenCalledTimes(1);
});

it('goes on into the next surah, but only from the one it was following', async () => {
  await show(<Follow playback={at(36, 4)} />);
  expect(onSurah).not.toHaveBeenCalled();
  await show(<Follow playback={at(2, 286)} />);
  await show(<Follow playback={at(3, 1)} />);
  expect(onSurah).toHaveBeenCalledWith(3, 1);
});

it('counts as the reciter does: the rows are the Hafs text', () => {
  mockRiwayah = 'warsh';
  // Al-Baqarah opens with alif-lam-mim as an ayah of its own in Hafs only.
  expect(rowsOfPlaying({ surah: 2, ayah: 1 } as never, 2)).toEqual([1, 2]);
  expect(rowsOfPlaying({ surah: 2, ayah: 2 } as never, 2)?.[0]).toBe(3);
  expect(rowsOfPlaying({ surah: 3, ayah: 1 } as never, 2)).toBeNull();
});
