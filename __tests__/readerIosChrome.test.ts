/**
 * Two iOS-only reports from the v2.9 build, both about a floating chrome
 * the platform draws over the app:
 *
 *   • the download strip appeared UNDER the navigation header;
 *   • an ayah could not be selected in fullscreen.
 *
 * Source-pinned, because both are layout and presentation contracts that
 * no unit can observe — see the same idiom in the widget tests.
 */
import fs from 'fs';
import path from 'path';

import { MODAL_ORIENTATIONS } from '../src/components/modalOrientations';

const read = (p: string) =>
  fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

describe('the download card clears the floating header', () => {
  const source = read('src/quran/MushafReader.tsx');

  it('starts past the header, or the cutout in fullscreen', () => {
    // Both platforms float the header (MushafSurahScreen's
    // `headerTransparent`). In fullscreen there is none, and what was here
    // before sat under the camera: the safe-area top reads 0 with the status
    // bar hidden, so the cutout's own inset is consulted too.
    expect(source).toMatch(/:\s*insets\.top\s*\n?\s*:[\s\S]{0,200}headerHeight;/);
    expect(source).toMatch(/Math\.max\(cutout\.top, insets\.top\)/);
    expect(source).toMatch(/<TopActivity\s+headerless=\{props\.isFullscreen\}\s+pillAt="center"\s+top=\{besideBar \? insets\.top \+ VERTICAL_BAR_TITLE_H : activityTop\}/);
  });

  // It lies over the page: neither reader is laid out differently for it.
  it('and the page is laid out as if it were not there', () => {
    for (const reader of ['src/quran/MushafPhoneReader.tsx', 'src/quran/MushafSpreadReader.tsx']) {
      expect(read(reader)).not.toContain('chromeCleared');
    }
  });
});

describe('a modal in the reader can open in landscape', () => {
  // RN defaults `supportedOrientations` to portrait only, and on iOS that
  // is a rule UIKit enforces: from a landscape muṣḥaf the presentation is
  // refused and the tap does nothing at all.
  it('offers both orientations, and not upside down', () => {
    expect(MODAL_ORIENTATIONS).toEqual(['portrait', 'landscape']);
  });

  it.each([
    'src/quran/mushaf/AyahActionSheet.tsx',
    'src/quran/mushaf/ShareAyahModal.tsx',
    'src/quran/RiwayahPicker.tsx',
    'src/quran/audio/ReciterPickerSheet.tsx',
    'src/quran/CompanionTextControls.tsx',
  ])('%s declares them', file => {
    expect(read(file)).toContain(
      'supportedOrientations={MODAL_ORIENTATIONS}',
    );
  });
});
