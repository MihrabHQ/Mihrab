/**
 * The search banner tells the truth about what a tap did.
 *
 * `PlaceSearchSection` lives in two kinds of host: ones where tapping a
 * result applies the location immediately (LocationCard, LocationSetup) and
 * ones where the tap only stages a draft to be named and saved
 * (SavedLocationsCard). The banner must not say "Location applied" in the
 * second kind — that lie sent people back to an unchanged home screen. The
 * `confirmVariant` prop picks the honest copy.
 */
import { fireEvent, renderApp, screen } from '../jest/render';
import { placeSearch as en } from '../src/i18n/locales/en.json';
import { PlaceSearchSection } from '../src/components/PlaceSearchSection';

const mockPlace = {
  latitude: 57.7089,
  longitude: 11.9746,
  displayName: 'Göteborg, Västra Götaland County, Sweden',
};

jest.mock('../src/geocoding/nominatim', () => ({
  searchPlaces: jest.fn(() => Promise.resolve([mockPlace])),
}));

const PAL = {
  bg: '#fff', text: '#000', muted: '#888', border: '#ddd', accent: '#0a0',
  accentBg: '#efe', card: '#fff', danger: '#a00', flatChrome: false,
} as const;

/** Press Search and tap the one result. */
const pickAResult = async (variant?: 'applied' | 'selected') => {
  await renderApp(<PlaceSearchSection palette={PAL} onSelectPlace={() => {}} confirmVariant={variant} />);
  await fireEvent.changeText(screen.getByPlaceholderText(/./), 'Goteborg');
  await fireEvent.press(screen.getByTestId('place-search-go'));
  await fireEvent.press(await screen.findByRole('button', { name: mockPlace.displayName }));
};

describe('PlaceSearchSection confirmation banner', () => {
  it('says "selected" (not "applied") when confirmVariant=selected', async () => {
    await pickAResult('selected');
    expect(screen.getByText(en.selectedTitle)).toBeTruthy();
    expect(screen.queryByText(en.appliedTitle)).toBeNull();
  });

  it('still says "applied" by default (immediate-apply hosts)', async () => {
    await pickAResult();
    expect(screen.getByText(en.appliedTitle)).toBeTruthy();
    expect(screen.queryByText(en.selectedTitle)).toBeNull();
  });
});
