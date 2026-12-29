/**
 * The list of reciters opens at the one who is chosen. It opened at the top,
 * and with forty-four of them the one in use was out of sight.
 */
import { FlatList, TextInput } from 'react-native';
import { act, create } from '../jest/tree';
import { ReciterPickerSheet } from '../src/quran/audio/ReciterPickerSheet';
import { setQuranPrefs } from '../src/quran/quranState';

jest.mock('../src/quran/audio/playback', () => ({
  chooseReciter: jest.fn(async () => undefined),
  isPreviewing: () => false,
  previewReciter: jest.fn(),
  stopPlayback: jest.fn(),
  usePlaybackStatus: () => ({ active: null, playing: false, loading: false, reciterId: 'husary' }),
}));

jest.mock('../src/hooks/useAppPalette', () => ({
  useAppPalette: () => ({ isDark: false, palette: new Proxy({}, { get: () => '#123456' }) }),
}));
jest.mock('../src/hooks/useSheetNavigationReserve', () => ({ useSheetNavigationReserve: () => 0 }));
jest.mock('../src/responsive/sheetSides', () => ({ useSheetSides: () => null }));
import '../src/i18n';

async function open(reciterId: string) {
  let tree!: ReturnType<typeof create>;
  await act(async () => {
    setQuranPrefs({ reciterId, riwayah: 'hafs' });
    tree = create(<ReciterPickerSheet visible onClose={() => undefined} />);
  });
  const list = () => tree.root.findByType(FlatList);
  const to = jest.spyOn(FlatList.prototype, 'scrollToIndex').mockReset().mockImplementation(() => undefined);
  const grow = () => act(async () => list().props.onContentSizeChange(300, 3000));
  const index = list().props.data.findIndex((r: { id: string }) => r.id === reciterId);
  return { tree, list, to, grow, index };
}

it('opens at the chosen reciter, and stays with him while the rows grow', async () => {
  const { list, to, grow, index } = await open('minshawi');
  expect(index).toBeGreaterThan(12);
  // Laid out from the start, or there is nowhere to scroll to.
  expect(list().props.initialNumToRender).toBeGreaterThan(index);
  await grow();
  await grow();
  expect(to).toHaveBeenCalledTimes(2);
  expect(to).toHaveBeenLastCalledWith(expect.objectContaining({ index, animated: false }));
});

it('lets go once the reader scrolls, and once they search', async () => {
  const one = await open('minshawi');
  await act(async () => one.list().props.onScrollBeginDrag());
  await one.grow();
  expect(one.to).not.toHaveBeenCalled();

  const two = await open('minshawi');
  await act(async () => two.tree.root.findByType(TextInput).props.onChangeText('sudais'));
  await two.grow();
  expect(two.to).not.toHaveBeenCalled();
});

it('an old search is gone at the next opening', async () => {
  const { tree } = await open('minshawi');
  await act(async () => tree.root.findByType(TextInput).props.onChangeText('sudais'));
  await act(async () => tree.update(<ReciterPickerSheet visible={false} onClose={() => undefined} />));
  await act(async () => tree.update(<ReciterPickerSheet visible onClose={() => undefined} />));
  expect(tree.root.findByType(TextInput).props.value).toBe('');
});
