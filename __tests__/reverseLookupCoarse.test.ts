/**
 * Automatic location names the town without being asked to — so the fix it
 * sends to OpenStreetMap (and Photon when Nominatim is unavailable) is
 * coarse: two decimals, about a kilometre.
 */
import { coarseForLookup, reverseLocality, REVERSE_LOOKUP_DECIMALS } from '../src/geocoding/nominatim';

describe('the reverse lookup sends a town, not a doorstep', () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });

  it('rounds to two decimals', () => {
    expect(REVERSE_LOOKUP_DECIMALS).toBe(2);
    expect(coarseForLookup(59.329323)).toBe('59.33');
    expect(coarseForLookup(-6.208763)).toBe('-6.21');
  });

  it('puts only the coarse coordinates in the request', async () => {
    const urls: string[] = [];
    global.fetch = jest.fn(async (url: RequestInfo | URL) => {
      urls.push(String(url));
      return new Response(JSON.stringify({ address: { city: 'Stockholm', country_code: 'se' } }), { status: 200 });
    }) as unknown as typeof fetch;
    const r = await reverseLocality(59.3293235, 18.0685808);
    expect(r).toEqual({ city: 'Stockholm', countryCode: 'SE' });
    expect(urls).toHaveLength(1);
    expect(urls[0]).toMatch(/[?&]lat=59\.33&lon=18\.07&/);
    expect(urls[0]).not.toMatch(/59\.329|18\.068/);
  });

  it('falls back to Photon with coarse coordinates when Nominatim fails', async () => {
    const urls: string[] = [];
    global.fetch = jest.fn(async (url: RequestInfo | URL) => {
      const s = String(url);
      urls.push(s);
      if (s.includes('nominatim.openstreetmap.org')) {
        throw new TypeError('Network request failed');
      }
      return new Response(
        JSON.stringify({
          features: [{ properties: { city: 'Stockholm', countrycode: 'se' } }],
        }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;

    const r = await reverseLocality(59.3293235, 18.0685808);
    expect(r).toEqual({ city: 'Stockholm', countryCode: 'SE' });
    const photonUrl = urls.find(u => u.includes('photon.komoot.io/reverse'));
    expect(photonUrl).toBeDefined();
    expect(photonUrl).toMatch(/[?&]lat=59\.33&lon=18\.07(&|$)/);
    expect(photonUrl).not.toMatch(/59\.329|18\.068/);
  });

  it('falls back to the nearest bundled place offline when both Nominatim and Photon fail', async () => {
    global.fetch = jest.fn(async () => {
      throw new TypeError('Network request failed');
    }) as unknown as typeof fetch;

    const r = await reverseLocality(59.3293235, 18.0685808);
    expect(r).toEqual({ city: 'Stockholm', countryCode: 'SE' });
  });

  it('throws when both online geocoders fail and no bundled place is nearby', async () => {
    global.fetch = jest.fn(async () => {
      throw new TypeError('Network request failed');
    }) as unknown as typeof fetch;

    await expect(reverseLocality(0, -160)).rejects.toThrow('Network request failed');
  });
});
