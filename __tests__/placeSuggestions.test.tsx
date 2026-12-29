/**
 * Looking for a place: the app's own places while the name is typed, and
 * OpenStreetMap's service once, when Search is pressed. Its usage policy
 * forbids asking it at every letter, and an answer to an earlier question
 * must never stand under a later one.
 */
import { act, fireEvent, renderApp, screen } from '../jest/render';

const mockSearch = jest.fn();
jest.mock('../src/geocoding/nominatim', () => ({
  searchPlaces: (...args: unknown[]) => mockSearch(...args) as unknown,
}));

import '../src/i18n';
import { PlaceSearchSection } from '../src/components/PlaceSearchSection';
import { SUGGESTIONS, suggestPlaces } from '../src/geocoding/suggestPlaces';
import { bigCities } from '../src/geocoding/bigCities';

const PAL = {
  bg: '#fff', text: '#000', muted: '#888', border: '#ddd', accent: '#0a0',
  accentBg: '#efe', card: '#fff', danger: '#a00', flatChrome: false,
} as const;

const first = (q: string, lang = 'en') => suggestPlaces(q, lang)[0]?.displayName;

describe('the places suggested while typing', () => {
  it('knows the big cities by the names people type', () => {
    expect(first('mecca')).toMatch(/^Makkah, /);
    expect(first('Medina')).toMatch(/^Madinah, /);
    expect(first('london')).toMatch(/^London, /);
    expect(first('københ')).toMatch(/^Copenhagen, /);
    expect(first('kobenh')).toMatch(/^Copenhagen, /);
    expect(first('Köln')).toMatch(/^Cologne, /);
    expect(first('New Delhi')).toMatch(/^Delhi, /);
  });

  it('answers in Arabic letters to an Arabic reader', () => {
    expect(first('مكة', 'ar')).toMatch(/^مكة المكرمة، |^مكة المكرمة, /);
    expect(first('القاه', 'ar')).toContain('القاهرة');
    expect(first('北京', 'zh')).toMatch(/^Beijing, /);
  });

  it('finds towns nobody lists as big, with their country', () => {
    expect(first('Sundsv')).toBe('Sundsvall, Sweden');
    expect(first('Sundsv', 'sv')).toBe('Sundsvall, Sverige');
    expect(first('Gavle')).toBe('Gävle, Sweden');
  });

  it('gives a handful, each once', () => {
    for (const q of ['san', 'al', 'ber', 'new']) {
      const names = suggestPlaces(q, 'en').map(p => p.displayName);
      expect(names.length).toBeLessThanOrEqual(SUGGESTIONS);
      expect(new Set(names).size).toBe(names.length);
    }
    expect(suggestPlaces('stockholm', 'en')).toHaveLength(1);
    expect(suggestPlaces('b', 'en')).toEqual([]);
    expect(suggestPlaces('  ', 'en')).toEqual([]);
  });

  it('every big city stands somewhere, and only Jerusalem without a country', () => {
    for (const c of bigCities()) {
      expect(Math.abs(c.latitude)).toBeLessThanOrEqual(90);
      expect(Math.abs(c.longitude)).toBeLessThanOrEqual(180);
      expect(c.name).toBeTruthy();
      expect(c.arabic).toBeTruthy();
    }
    expect(bigCities().filter(c => !c.iso)).toHaveLength(1);
  });
});

describe('the search field', () => {
  const place = (displayName: string) => ({ latitude: 1, longitude: 2, displayName });
  const field = () => screen.getByTestId('place-search');
  const mount = async (onSelectPlace = jest.fn()) => {
    await renderApp(<PlaceSearchSection palette={PAL} onSelectPlace={onSelectPlace} />);
    return onSelectPlace;
  };
  beforeEach(() => mockSearch.mockReset());

  it('asks nobody while typing, and hands over the place tapped', async () => {
    const picked = await mount();
    await fireEvent.changeText(field(), 'Sundsvall');
    await fireEvent.press(screen.getByText('Sundsvall'));
    expect(mockSearch).not.toHaveBeenCalled();
    expect(picked).toHaveBeenCalledWith(expect.objectContaining({ latitude: expect.any(Number) as number }));
  });

  it('asks the service once when Search is pressed', async () => {
    mockSearch.mockResolvedValue([place('Smallville, Kansas, United States')]);
    await mount();
    await fireEvent.changeText(field(), 'Smallville');
    await fireEvent.press(screen.getByTestId('place-search-go'));
    expect(mockSearch).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Smallville')).toBeTruthy();
    expect(screen.getByText('Kansas, United States')).toBeTruthy();
  });

  it('drops an answer that comes after the name has changed', async () => {
    let answer: (rows: unknown[]) => void = () => undefined;
    mockSearch.mockReturnValue(new Promise(r => (answer = r)));
    await mount();
    await fireEvent.changeText(field(), 'Smallville');
    await fireEvent.press(screen.getByTestId('place-search-go'));
    await fireEvent.changeText(field(), 'Sundsvall');
    await act(async () => {
      answer([place('Smallville, Kansas')]);
      await Promise.resolve();
    });
    expect(screen.queryByText('Smallville')).toBeNull();
    expect(screen.getByText('Sundsvall')).toBeTruthy();
  });

  it('says a failure in the reader’s words, not the service’s', async () => {
    mockSearch.mockRejectedValue(new Error('Search failed (HTTP 503)'));
    await mount();
    await fireEvent.changeText(field(), 'Sundsvall');
    await fireEvent.press(screen.getByTestId('place-search-go'));
    expect(screen.queryByText(/503/)).toBeNull();
    expect(screen.getByText(/did not get through|placeSearch\.searchFailed/)).toBeTruthy();
    expect(screen.getByText('Sundsvall')).toBeTruthy();
  });
});
