/**
 * "Memorising" on the ayah's sheet: one row, and what it opens. It was up to
 * seven rows of one weight on every ayah.
 */
import { act, create, type ReactTestRenderer } from '../jest/tree';

jest.mock('../src/hooks/useAppPalette', () => ({
  useAppPalette: () => ({ palette: jest.requireActual('../src/theme/tokens').PALETTE_LIGHT, isDark: false }),
}));
jest.mock('../src/quran/audio/rangePick', () => ({ startRangePick: jest.fn() }));
let mockDrill: { surah: number; from: number; to: number } | null = null;
jest.mock('../src/quran/hifzDrill', () => ({ useLastDrill: () => mockDrill, clearDrillOffer: jest.fn() }));

import '../src/i18n';
import { HifzRows } from '../src/quran/mushaf/HifzRows';
import { startRangePick } from '../src/quran/audio/rangePick';
import { clearDrillOffer } from '../src/quran/hifzDrill';
import { getQuranState, hydrateQuranState, updateHifz } from '../src/quran/quranState';
import { EMPTY_HIFZ, portionAt } from '../src/quran/hifz';

let r: ReactTestRenderer;
const dispatch = jest.fn();
const onClose = jest.fn();
const onPickDone = jest.fn();
const onMemorise = jest.fn();
async function show(ayah: number, picked: { from: number; to: number } | null = null) {
  await act(async () => {
    r = create(
      <HifzRows
        surah={2}
        ayah={ayah}
        picked={picked}
        onPickDone={onPickDone}
        onMemorise={onMemorise}
        onClose={onClose}
        navigation={{ dispatch }}
      />,
    );
  });
}
const buttons = () =>
  r.root.findAll(n => n.props.accessibilityRole === 'button' && typeof n.props.onPress === 'function' && n.props.accessibilityLabel, {
    deep: false,
  });
const labels = () => buttons().map(b => String(b.props.accessibilityLabel));
const press = (id: string) => act(async () => void r.root.findAllByProps({ testID: id })[0].props.onPress());
const held = (ayah: number) => portionAt(getQuranState().hifz ?? EMPTY_HIFZ, 2, ayah) != null;

beforeAll(() => hydrateQuranState());
beforeEach(() => {
  jest.clearAllMocks();
  mockDrill = null;
  updateHifz(() => EMPTY_HIFZ);
});
afterEach(() => act(() => r.unmount()));

it('is one row until it is opened', async () => {
  await show(30);
  expect(labels()).toEqual(['Memorising']);
  await press('sheet-hifz');
  expect(labels()).toHaveLength(6);
  await press('sheet-hifz');
  expect(labels()).toHaveLength(1);
});

it('says so on the row itself where the ayah is known by heart, and can take it out', async () => {
  await show(30, { from: 25, to: 35 });
  await press('sheet-hifz-picked');
  expect(onPickDone).toHaveBeenCalled();
  expect(held(30)).toBe(true);
  act(() => r.unmount());
  await show(30);
  expect(labels()[0]).toMatch(/^By heart/);
  await press('sheet-hifz');
  expect(labels()).toHaveLength(4);
  await act(async () => void buttons()[1].props.onPress());
  expect(held(30)).toBe(false);
  expect(held(29)).toBe(true);
});

it('shows a range just picked, and a drill just finished, without a tap', async () => {
  mockDrill = { surah: 2, from: 1, to: 5 };
  await show(40, { from: 38, to: 40 });
  expect(labels()).toHaveLength(3);
  await act(async () => void buttons()[1].props.onPress());
  expect(clearDrillOffer).toHaveBeenCalled();
  expect(held(3)).toBe(true);
});

it('closes the sheet for what is done elsewhere: the page’s other end, the ranges, listening', async () => {
  await show(30);
  await press('sheet-hifz');
  await press('sheet-hifz-from-here');
  expect(startRangePick).toHaveBeenCalledWith(2, 30, 'hifz');
  await press('sheet-hifz-ranges');
  expect(dispatch.mock.calls[0][0].payload).toMatchObject({ name: 'Hifz', params: { ranges: { surah: 2, from: 1, to: 30, as: 'learning' } } });
  await press('sheet-memorise');
  expect(onMemorise).toHaveBeenCalledWith(2, 30);
  expect(onClose).toHaveBeenCalledTimes(3);
});
