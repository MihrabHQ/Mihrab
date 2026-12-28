/**
 * The headphones in the muṣḥaf's header (asked for 28 Dec 2026): the
 * recitation's options for the page on screen, with "This page" chosen.
 */
import { act, fireEvent, renderApp, screen } from '../jest/render';

jest.mock('../src/quran/audio/playback', () => ({
  playRange: jest.fn(async () => undefined),
  playFromAyah: jest.fn(async () => undefined),
  playAyahOnRepeat: jest.fn(async () => undefined),
  setPlaybackRate: jest.fn(async () => undefined),
}));
jest.mock('../src/quran/audio/audioStore', () => ({
  surahAudioStatus: jest.fn(async () => ({ have: 0, total: 7, missing: [1] })),
  deleteSurahAudio: jest.fn(async () => undefined),
}));
jest.mock('../src/quran/audio/ReciterPickerSheet', () => ({ ReciterPickerSheet: () => null }));
jest.mock('../src/quran/audio/ReadingVoiceHint', () => ({ ReadingVoiceHint: () => null }));
jest.mock('../src/quran/audio/WholeSurahNotice', () => ({ WholeSurahSurahRow: () => null }));

import { PageListenSheet } from '../src/quran/audio/PageListenSheet';
import { playFromAyah, playRange } from '../src/quran/audio/playback';
import { rememberPlayChoice } from '../src/quran/audio/playChoice';
import { MUSHAF_PAGES, pageAyahSpan } from '../src/quran/pages';
import { ayahsOnPage } from '../src/quran/mushafLayout';
import { setQuranPrefs } from '../src/quran/quranState';

const onClose = jest.fn();
const open = (page: number, language = 'en', opened = 1) =>
  renderApp(<PageListenSheet visible page={page} opened={opened} riwayah="hafs" onClose={onClose} />, { settings: { language: language as never } });

beforeEach(() => {
  jest.clearAllMocks();
  setQuranPrefs({ repeat: { eachAyah: 1, range: 1, pauseFactor: 0 } });
});

it('a page is exactly the ayahs drawn on it, on all 604', () => {
  for (const { page } of MUSHAF_PAGES) {
    const drawn = ayahsOnPage(page);
    const last = drawn[drawn.length - 1];
    expect({ page, ...pageAyahSpan(page) }).toEqual({ page, from: drawn[0], to: last });
  }
});

it('plays the page it is opened on, and closes', async () => {
  await open(42);
  const at = pageAyahSpan(42)!;
  expect(screen.getByText(/Al-Baqarah · p\. 42/)).toBeTruthy();
  await fireEvent.press(screen.getByText(/Play page 42/));
  expect(playRange).toHaveBeenCalledWith(at.from, at.to, undefined);
  expect(onClose).toHaveBeenCalled();
});

it('plays all three surahs of the last page', async () => {
  await open(604);
  await fireEvent.press(screen.getByText(/Play page 604/));
  expect(playRange).toHaveBeenCalledWith({ surah: 112, ayah: 1 }, { surah: 114, ayah: 6 }, undefined);
});

it('is about the surah that was opened where it begins under the end of another', async () => {
  // Page 440: the last ayah of Fāṭir, then Yā-Sīn.
  await open(440, 'en', 36);
  expect(screen.getByText(/Play page 440/)).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Whole surah'));
  await fireEvent.press(screen.getByText(/Play Ya/));
  expect(playRange).toHaveBeenCalledWith({ surah: 36, ayah: 1 }, { surah: 36, ayah: 83 }, undefined);
});

it('goes on from the page when asked to', async () => {
  await open(42);
  await fireEvent.press(screen.getByLabelText('From here'));
  await fireEvent.press(screen.getByText(/Play from ayah 253/));
  expect(playFromAyah).toHaveBeenCalledWith(2, 253);
});

it('a range remembered in the surah does not take the page away', async () => {
  rememberPlayChoice(2, { mode: 'range', from: 250, to: 260 });
  await open(42);
  await act(async () => undefined);
  expect(screen.getByText(/Play page 42/)).toBeTruthy();
});

it('is said in the app\'s language', async () => {
  await open(42, 'ar');
  expect(screen.getByText('استمع إلى هذه الصفحة')).toBeTruthy();
});
