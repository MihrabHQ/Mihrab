/**
 * Automatic location names the town without being asked to — so the fix it
 * sends to OpenStreetMap (and Photon when Nominatim is unavailable) is
 * coarse: two decimals, about a kilometre.
 *
 * Photon answers when Nominatim cannot: after an error, a captive portal's
 * page, a broken body or a timeout. When neither can, the lookup fails, and the
 * registry keeps the place the reader is in (cityRegistry.test.ts).
 */
import i18n from '../src/i18n';
import { coarseForLookup, nameInLettersOf, reverseLocality, REVERSE_LOOKUP_DECIMALS } from '../src/geocoding/nominatim';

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
    expect(r).toEqual({ city: 'Stockholm', countryCode: 'SE', secondary: true });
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
  ])('fails, for the registry to keep the place, when %s', async (_label, failBoth) => {
    global.fetch = jest.fn(async () => failBoth()) as unknown as typeof fetch;
    await expect(reverseLocality(59.3293235, 18.0685808)).rejects.toThrow();
  });

  it('rejects non-finite coordinates without calling fetch', async () => {
    const mockFetch = jest.fn();
    global.fetch = mockFetch as unknown as typeof fetch;

    await expect(reverseLocality(Number.NaN, 18.07)).rejects.toThrow('Invalid coordinates');
    expect(mockFetch).not.toHaveBeenCalled();
  });
});

/** Photon as it answered on 29 December 2026, with Nominatim down. */
describe("Photon's answers", () => {
  const before = i18n.language;
  afterAll(() => {
    i18n.language = before;
  });

  type Props = Record<string, string>;
  const photon = (language: string, own: Props | null, english: Props | null = own) => {
    i18n.language = language;
    const urls: string[] = [];
    global.fetch = jest.fn(async (url: RequestInfo | URL) => {
      const u = String(url);
      if (u.includes('nominatim')) return new Response('', { status: 503 });
      urls.push(u);
      const p = u.includes('lang=en') ? english : own;
      return new Response(JSON.stringify({ features: p ? [{ properties: p }] : [] }), { status: 200 });
    }) as unknown as typeof fetch;
    return urls;
  };

  it('names the town and never the hotel, the street or the postcode it found', async () => {
    photon('en', { type: 'house', name: 'Banonah Hotel', locality: 'Ajyad', city: 'Mecca', countrycode: 'SA' });
    expect(await reverseLocality(21.42, 39.83)).toEqual({ city: 'Mecca', countryCode: 'SA', secondary: true });
    photon('en', { type: 'house', name: 'Banonah Hotel', county: 'Makkah County', countrycode: 'SA' });
    expect((await reverseLocality(21.42, 39.83)).city).toBe('Makkah County');
    photon('en', { type: 'other', name: 'WC2H 7DE', countrycode: 'GB' });
    await expect(reverseLocality(51.51, -0.13)).rejects.toThrow();
    photon('en', { type: 'city', name: 'Tumba', countrycode: 'SE' });
    expect((await reverseLocality(59.2, 17.8)).city).toBe('Tumba');
  });

  const casablanca = { type: 'street', name: 'Rue 41', city: 'Casablanca ⵜⴰⴷⴷⴰⵔⵜ ⵜⵓⵎⵍⵉⵍⵜ الدار البيضاء', countrycode: 'MA' };
  it.each([
    ['sv', 'Casablanca'],
    ['fr', 'Casablanca'],
    ['ar', 'الدار البيضاء'],
    ['ur', 'الدار البيضاء'],
  ])('takes the name in the letters %s is read in', async (language, name) => {
    photon(language, casablanca);
    expect((await reverseLocality(33.57, -7.59)).city).toBe(name);
  });

  it('asks for English only when the own name cannot be read', async () => {
    let urls = photon('sv', { type: 'house', city: 'مكة', countrycode: 'SA' }, { type: 'house', city: 'Mecca', countrycode: 'SA' });
    expect((await reverseLocality(21.42, 39.83)).city).toBe('Mecca');
    expect(urls).toHaveLength(2);
    urls = photon('sv', { type: 'street', city: 'Göteborg', countrycode: 'SE' }, { type: 'street', city: 'Gothenburg', countrycode: 'SE' });
    expect((await reverseLocality(57.71, 11.97)).city).toBe('Göteborg');
    expect(urls).toHaveLength(1);
  });

  it('asks only for a language Photon has (any other is a 400)', async () => {
    for (const language of ['it', 'sv', 'ar', 'zh']) {
      const urls = photon(language, { type: 'house', city: 'Roma', countrycode: 'IT' });
      await reverseLocality(41.9, 12.5);
      expect(urls[0]).not.toMatch(/lang=/);
    }
    const urls = photon('de', { type: 'house', city: 'Rom', countrycode: 'IT' });
    await reverseLocality(41.9, 12.5);
    expect(urls[0]).toMatch(/&lang=de$/);
  });

  it('keeps a name whole that is in one kind of letters', () => {
    expect(nameInLettersOf('Bozen - Bolzano', 'de')).toBe('Bozen - Bolzano');
    expect(nameInLettersOf("Sidi M'Barek", 'sv')).toBe("Sidi M'Barek");
    expect(nameInLettersOf('東京', 'zh')).toBe('東京');
    expect(nameInLettersOf('東京', 'sv')).toBe('');
  });
});
