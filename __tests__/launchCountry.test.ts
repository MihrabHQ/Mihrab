/**
 * The country of the reader's place, remembered between launches
 * (src/boot/launchLoad.ts): the same answer the outlines give, for that place only.
 */
import { setCountryMemory, countryAt, type Located } from '../src/utils/countryAt';
import { print53 } from '../src/utils/print53';

/** Kept on Android alone (launchPrintsNotInBackups). */
beforeEach(() => {
  require('react-native').Platform.OS = 'android';
});


afterEach(() => setCountryMemory(null));

it('is asked before the outlines, and told what they say', () => {
  const put = jest.fn();
  setCountryMemory({ get: () => null, put });
  expect(countryAt(59.3293, 18.0686)).toBe('SE');
  expect(put).toHaveBeenCalledWith(59.3293, 18.0686, { code: 'SE', onLand: true });
});

it('stands for the outlines at the place it knows, and nowhere else', () => {
  const known: Located = { code: 'XX', onLand: true };
  setCountryMemory({ get: (a, b) => (a === 59.86 && b === 17.64 ? known : null), put: jest.fn() });
  expect(countryAt(59.86, 17.64)).toBe('XX');
  expect(countryAt(59.92, 10.75)).toBe('NO');
});

it('is not asked about what is no place', () => {
  const get = jest.fn(() => null);
  setCountryMemory({ get, put: jest.fn() });
  expect(countryAt(NaN, 1)).toBeNull();
  expect(get).not.toHaveBeenCalled();
});

describe('what the launch keeps', () => {
  const store = new Map<string, string>();
  const fresh = () => {
    let mod!: { at: typeof countryAt };
    jest.isolateModules(() => {
      require('react-native').Platform.OS = 'android';
      jest.doMock('../src/boot/launchReads', () => ({
        ...jest.requireActual('../src/boot/launchReads'),
        launchReadNow: (k: string) => store.get(k) ?? null,
        launchKeep: (k: string, v: string) => void store.set(k, v),
      }));
      const { loadForLaunch } = require('../src/boot/launchLoad');
      void loadForLaunch().catch(() => undefined);
      mod = { at: require('../src/utils/countryAt').countryAt };
    });
    return mod;
  };
  beforeEach(() => store.clear());

  it('is the first place asked about, not the saved ones after it, and never the place itself', () => {
    const { at } = fresh();
    expect(at(59.3293, 18.0686)).toBe('SE');
    expect(at(41.0082, 28.9784)).toBe('TR');
    const [kept] = [...store].filter(([k]) => k.includes('keptCountry')).map(([, v]) => v);
    expect(kept).toMatch(/\|SE\|1$/);
    expect(kept).not.toMatch(/59|18\.06/);
  });

  it('is right at the next launch, there and at another place', () => {
    fresh().at(59.3293, 18.0686);
    const { at } = fresh();
    expect(at(33.5731, -7.5898)).toBe('MA');
    expect(fresh().at(33.5731, -7.5898)).toBe('MA');
    expect(fresh().at(59.3293, 18.0686)).toBe('SE');
  });
});

it('print53 tells near things apart, the same way every time', () => {
  expect(print53('a|59.3293|18.0686')).toBe(print53('a|59.3293|18.0686'));
  expect(new Set(Array.from({ length: 5000 }, (_, i) => print53(`v|${i / 1e4}|18`))).size).toBe(5000);
});
