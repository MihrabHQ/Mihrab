/**
 * Automatic location names the town without being asked to — so the fix it
 * sends to OpenStreetMap (and Photon when Nominatim is unavailable) is
 * coarse: two decimals, about a kilometre.
 *
 * Also verifies the full fallback chain (Nominatim → Photon → offline bundled
 * place) survives every fault — legal HTTP errors, illegal status rejections,
 * captive-portal HTML, malformed JSON, timeouts, and bad coordinates — without
 * crashing.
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

  it.each([
    ['network error / patched 629', () => Promise.reject(new TypeError('Network request failed'))],
    ['HTTP 429 rate limit', async () => new Response('Too Many Requests', { status: 429 })],
    ['HTTP 403 forbidden', async () => new Response('Forbidden', { status: 403 })],
    ['HTTP 503 unavailable', async () => new Response('Unavailable', { status: 503 })],
    ['captive-portal HTML on 200', async () => new Response('<html>Error 629</html>', { status: 200 })],
    ['null JSON body on 200', async () => new Response('null', { status: 200 })],
    ['non-string city on 200', async () => new Response(JSON.stringify({ address: { city: 12345 } }), { status: 200 })],
    ['AbortError timeout', () => Promise.reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }))],
  ])('falls back to Photon with coarse coordinates when Nominatim gives %s', async (_label, failNominatim) => {
    const urls: string[] = [];
    global.fetch = jest.fn(async (url: RequestInfo | URL) => {
      const s = String(url);
      urls.push(s);
      if (s.includes('nominatim.openstreetmap.org')) {
        return failNominatim();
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

  it.each([
    ['both throw network error', () => Promise.reject(new TypeError('Network request failed'))],
    ['both return HTML on 200', async () => new Response('<html><body>Error</body></html>', { status: 200 })],
    ['both return malformed JSON shape', async () => new Response(JSON.stringify({ features: 'broken', address: null }), { status: 200 })],
    ['both return HTTP 503', async () => new Response('Down', { status: 503 })],
  ])('falls back to the nearest bundled place offline when %s', async (_label, failBoth) => {
    global.fetch = jest.fn(async () => failBoth()) as unknown as typeof fetch;

    const r = await reverseLocality(59.3293235, 18.0685808);
    expect(r).toEqual({ city: 'Stockholm', countryCode: 'SE' });
  });

  it('throws cleanly when both online geocoders fail and no bundled place is nearby', async () => {
    global.fetch = jest.fn(async () => {
      throw new TypeError('Network request failed');
    }) as unknown as typeof fetch;

    await expect(reverseLocality(0, -160)).rejects.toThrow('Network request failed');
  });

  it('rejects non-finite coordinates without calling fetch', async () => {
    const mockFetch = jest.fn();
    global.fetch = mockFetch as unknown as typeof fetch;

    await expect(reverseLocality(Number.NaN, 18.07)).rejects.toThrow('Invalid coordinates');
    expect(mockFetch).not.toHaveBeenCalled();
  });
});
