/**
 * The muṣḥaf's one-time offer of its off-by-default features.
 *
 * What has to hold: it offers only what is off, only on Ḥafṣ, only once;
 * "Turn on" flips exactly the switches left on; and "Not now" is an
 * answer that is not asked again. Word study (#147) is offered while its
 * set is not on the device, and "on" queues its download.
 */
jest.mock('react-native-mmkv', () => require('../jest/noFastStore'));
import * as React from 'react';
import { act } from 'react';
import { create, type ReactTestRenderer } from '../jest/tree';
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('../src/hooks/useAppPalette', () => ({
  useAppPalette: () => ({
    isDark: false,
    palette: {
      isDark: false,
      bg: '#FFFFFF',
      card: '#F5F5F5',
      controlBg: '#EEEEEE',
      text: '#111111',
      muted: '#666666',
      border: '#DDDDDD',
      accent: '#0F5132',
      accentSolid: '#0F5132',
      accentBg: '#E7F0EA',
      onAccent: '#FFFFFF',
      overlay: 'rgba(0,0,0,0.4)',
      danger: '#B91C1C',
    },
  }),
}));

jest.mock('react-i18next', () => ({
  ...jest.requireActual('react-i18next'),
  useTranslation: () => ({
    t: (key: string, opts?: unknown) =>
      typeof opts === 'string'
        ? opts
        : ((opts as { defaultValue?: string })?.defaultValue ?? key),
    i18n: { language: 'en' },
  }),
}));

jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const mockQueue = jest.fn();
jest.mock('../src/quran/quranDownloadManager', () => ({
  ...jest.requireActual('../src/quran/quranDownloadManager'),
  queueQuranDownload: (job: unknown) => mockQueue(job),
}));
let mockStudyHere = true;
jest.mock('../src/quran/wordStudy/wordStudyStore', () => ({
  ...jest.requireActual('../src/quran/wordStudy/wordStudyStore'),
  hasWordStudyFiles: () => Promise.resolve(mockStudyHere),
}));

import {
  OFFER_DELAY_MS,
  OFFER_KEY,
  QuranFeaturesOfferSheet,
  offerableQuranFeatures,
  useQuranFeaturesOffer,
} from '../src/quran/QuranFeaturesOffer';
import { _resetOfferGap, claimOffer } from '../src/home/offerGap';
import { __resetQuranStateForTests, getQuranState, setQuranPrefs } from '../src/quran/quranState';

const mounted: ReactTestRenderer[] = [];
afterEach(async () => {
  await act(async () => {
    while (mounted.length) mounted.pop()!.unmount();
  });
});
beforeEach(async () => {
  await AsyncStorage.clear();
  __resetQuranStateForTests();
  _resetOfferGap();
  mockQueue.mockClear();
  mockStudyHere = true;
});

describe('what is offered', () => {
  it('is what is off', () => {
    expect(offerableQuranFeatures({ hafs: true, tajweedColours: false, wordReader: false })).toEqual([
      'tajweedColours',
      'wordReader',
    ]);
    expect(offerableQuranFeatures({ hafs: true, tajweedColours: true, wordReader: false })).toEqual([
      'wordReader',
    ]);
    expect(offerableQuranFeatures({ hafs: true, tajweedColours: true, wordReader: true })).toEqual([]);
  });
  it('is the colours alone on Warsh, which has no word reader', () => {
    expect(
      offerableQuranFeatures({ hafs: false, warsh: true, tajweedColours: false, wordReader: false }),
    ).toEqual(['tajweedColours']);
  });
  it('is word study while its set is not on the device, on Ḥafṣ only, and never in the browser', () => {
    const on = { tajweedColours: true, wordReader: true };
    expect(offerableQuranFeatures({ hafs: true, ...on, wordStudyHere: false })).toEqual(['wordStudy']);
    expect(offerableQuranFeatures({ hafs: true, ...on, wordStudyHere: true })).toEqual([]);
    expect(offerableQuranFeatures({ hafs: true, ...on })).toEqual([]);
    expect(offerableQuranFeatures({ hafs: false, warsh: true, ...on, wordStudyHere: false })).toEqual([]);
  });
  it('is nothing on a riwayah with neither', () => {
    expect(offerableQuranFeatures({ hafs: false, tajweedColours: false, wordReader: false })).toEqual([]);
  });
});

describe('when it is asked', () => {
  function Probe({ ready, seen }: { ready: boolean; seen: (v: boolean) => void }) {
    const offer = useQuranFeaturesOffer(ready);
    seen(offer.visible);
    return null;
  }

  it('waits for the page, then asks, once', async () => {
    jest.useFakeTimers();
    const seen = jest.fn();
    await act(async () => {
      mounted.push(create(<Probe ready seen={seen} />));
    });
    // The disk answer lands, the delay has not run out.
    await act(async () => {
      await Promise.resolve();
    });
    expect(seen).not.toHaveBeenCalledWith(true);
    await act(async () => {
      jest.advanceTimersByTime(OFFER_DELAY_MS + 1);
    });
    expect(seen).toHaveBeenLastCalledWith(true);
    jest.useRealTimers();
  });

  it('does not ask before the mushaf is on the device', async () => {
    jest.useFakeTimers();
    const seen = jest.fn();
    await act(async () => {
      mounted.push(create(<Probe ready={false} seen={seen} />));
    });
    await act(async () => {
      jest.advanceTimersByTime(OFFER_DELAY_MS * 2);
    });
    expect(seen).not.toHaveBeenCalledWith(true);
    jest.useRealTimers();
  });

  it('does not ask again once answered', async () => {
    jest.useFakeTimers();
    await AsyncStorage.setItem(OFFER_KEY, '1');
    const seen = jest.fn();
    await act(async () => {
      mounted.push(create(<Probe ready seen={seen} />));
    });
    await act(async () => {
      jest.advanceTimersByTime(OFFER_DELAY_MS * 2);
    });
    expect(seen).not.toHaveBeenCalledWith(true);
    jest.useRealTimers();
  });

  it('waits where another sheet was just shown, and is not taken as answered', async () => {
    await claimOffer();
    jest.useFakeTimers();
    const seen = jest.fn();
    await act(async () => {
      mounted.push(create(<Probe ready seen={seen} />));
    });
    await act(async () => {
      await Promise.resolve();
    });
    await act(async () => {
      jest.advanceTimersByTime(OFFER_DELAY_MS + 1);
    });
    expect(seen).not.toHaveBeenCalledWith(true);
    jest.useRealTimers();
    expect(await AsyncStorage.getItem(OFFER_KEY)).toBeNull();
  });

  it('asks someone with both on whose word study is not on the device', async () => {
    jest.useFakeTimers();
    setQuranPrefs({ tajweedColours: true, wordReader: true });
    mockStudyHere = false;
    const seen = jest.fn();
    await act(async () => {
      mounted.push(create(<Probe ready seen={seen} />));
    });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    await act(async () => {
      jest.advanceTimersByTime(OFFER_DELAY_MS + 1);
    });
    expect(seen).toHaveBeenLastCalledWith(true);
    jest.useRealTimers();
  });

  it('does not ask someone who already has both on', async () => {
    jest.useFakeTimers();
    setQuranPrefs({ tajweedColours: true, wordReader: true });
    const seen = jest.fn();
    await act(async () => {
      mounted.push(create(<Probe ready seen={seen} />));
    });
    await act(async () => {
      jest.advanceTimersByTime(OFFER_DELAY_MS * 2);
    });
    expect(seen).not.toHaveBeenCalledWith(true);
    jest.useRealTimers();
  });
});

describe('the answer', () => {
  const press = (r: ReactTestRenderer, id: string) =>
    act(async () => {
      r.root.findByProps({ testID: id }).props.onPress();
    });

  const choose = (r: ReactTestRenderer, feature: string, on = true) =>
    act(async () => {
      r.root.findByProps({ testID: `quran-offer-switch-${feature}` }).props.onValueChange(on);
    });

  it('starts with nothing chosen, and "Turn on" flips what was chosen', async () => {
    const onClose = jest.fn();
    let r!: ReactTestRenderer;
    await act(async () => {
      r = create(
        <QuranFeaturesOfferSheet visible features={['tajweedColours', 'wordReader']} onClose={onClose} />,
      );
      mounted.push(r);
    });
    expect(r.root.findByProps({ testID: 'quran-offer-turn-on' }).props.disabled).toBe(true);
    await choose(r, 'tajweedColours');
    await choose(r, 'wordReader');
    await press(r, 'quran-offer-turn-on');
    expect(getQuranState().prefs.tajweedColours).toBe(true);
    expect(getQuranState().prefs.wordReader).toBe(true);
    expect(onClose).toHaveBeenCalled();
  });

  it('turns on only what was chosen', async () => {
    let r!: ReactTestRenderer;
    await act(async () => {
      r = create(
        <QuranFeaturesOfferSheet visible features={['tajweedColours', 'wordReader']} onClose={() => {}} />,
      );
      mounted.push(r);
    });
    await choose(r, 'wordReader');
    await press(r, 'quran-offer-turn-on');
    expect(getQuranState().prefs.tajweedColours).toBe(false);
    expect(getQuranState().prefs.wordReader).toBe(true);
  });

  it('"Turn on" queues word study’s download, and sets no switch for it', async () => {
    let r!: ReactTestRenderer;
    await act(async () => {
      r = create(<QuranFeaturesOfferSheet visible features={['wordStudy']} onClose={() => {}} />);
      mounted.push(r);
    });
    expect(r.root.findAllByProps({ testID: 'quran-offer-wordStudy' }).length).toBeGreaterThan(0);
    await choose(r, 'wordStudy');
    await press(r, 'quran-offer-turn-on');
    expect(mockQueue).toHaveBeenCalledWith({ kind: 'wordStudy' });
    expect(getQuranState().prefs.wordReader).toBe(false);
  });

  it('does not queue it when it was not chosen', async () => {
    let r!: ReactTestRenderer;
    await act(async () => {
      r = create(<QuranFeaturesOfferSheet visible features={['wordReader', 'wordStudy']} onClose={() => {}} />);
      mounted.push(r);
    });
    await choose(r, 'wordReader');
    await press(r, 'quran-offer-turn-on');
    expect(mockQueue).not.toHaveBeenCalled();
    expect(getQuranState().prefs.wordReader).toBe(true);
  });

  it('"Not now" changes nothing', async () => {
    const onClose = jest.fn();
    let r!: ReactTestRenderer;
    await act(async () => {
      r = create(<QuranFeaturesOfferSheet visible features={['wordReader']} onClose={onClose} />);
      mounted.push(r);
    });
    await press(r, 'quran-offer-not-now');
    expect(getQuranState().prefs.wordReader).toBe(false);
    expect(onClose).toHaveBeenCalled();
  });

  it('offers only the rows it was given', async () => {
    let r!: ReactTestRenderer;
    await act(async () => {
      r = create(<QuranFeaturesOfferSheet visible features={['wordReader']} onClose={() => {}} />);
      mounted.push(r);
    });
    expect(r.root.findAllByProps({ testID: 'quran-offer-wordReader' }).length).toBeGreaterThan(0);
    expect(r.root.findAllByProps({ testID: 'quran-offer-tajweedColours' })).toHaveLength(0);
  });
});
