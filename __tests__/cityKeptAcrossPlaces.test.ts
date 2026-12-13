/**
 * The place name over the day's times follows the place: a refresh with no
 * label of its own keeps the city already shown only while the place is the
 * same. Switching to a saved location in Cape Town went on reading
 * "Stockholm" over Cape Town's times (seen on a phone, 13 December 2026).
 */
import { cityKept } from '../src/hooks/usePrayerDay';

const stockholm = { phase: 'ready', latitude: 59.3293, longitude: 18.0686, cityName: 'Stockholm' };

describe('the city shown over the times', () => {
  it('is the refresh’s own label when it has one', () => {
    expect(cityKept(stockholm, -33.9249, 18.4241, 'Cape Town')).toBe('Cape Town');
  });
  it('is kept for the same place (the cached re-render before geocoding)', () => {
    expect(cityKept(stockholm, 59.3295, 18.0684, undefined)).toBe('Stockholm');
  });
  it('is not carried to another place', () => {
    expect(cityKept(stockholm, -33.9249, 18.4241, undefined)).toBeUndefined();
  });
  it('is nothing before any place was shown', () => {
    expect(cityKept({ phase: 'loading' }, 59.3293, 18.0686, undefined)).toBeUndefined();
  });
});
