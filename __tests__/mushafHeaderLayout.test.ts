/**
 * The muṣḥaf header: the riwayah beside the back arrow, audio with the
 * view controls on the right. The right side had grown to four controls;
 * the left held only the arrow.
 */
import { readFileSync } from 'fs';
import path from 'path';

const src = readFileSync(
  path.join(__dirname, '..', 'src', 'screens', 'quran', 'MushafSurahScreen.tsx'),
  'utf8',
);
const left = src.slice(src.indexOf('headerLeft: () =>'), src.indexOf('headerRight: () =>'));
const right = src.slice(src.indexOf('headerRight: () =>'));

describe('the muṣḥaf header', () => {
  it('puts the riwayah beside the back arrow, and over the page while the index is up', () => {
    // The two controls are made once and placed by the header's two forms.
    expect(src).toMatch(/const backButton = navigation\.canGoBack\(\) \? \(\s*<TabBackButton/);
    // Always there, not only once a second muṣḥaf is installed: the picker
    // it opens is how a reader learns there are others.
    expect(src).toContain('const riwayahChip = (');
    expect(src).not.toContain('riwayahChoiceExists');
    expect(src).toMatch(/<RiwayahIcon color=\{ink\} size=\{desktopSize\(22\)\}/);
    expect(left).toMatch(/\{backButton\}\s*\{riwayahChip\}/);
    // With the index up (Mac, iPad), the pill stands at the page's leading
    // edge: the arrow, a fixed space the index's width, then the pill.
    expect(left).toMatch(/unstable_headerLeftItems:\s*Platform\.OS === 'ios' && sidebarUp && riwayahChip/);
    expect(left).toContain('SIDEBAR_WIDTH - RIWAYAH_PAST_INDEX');
    expect(left.indexOf('{backButton}</View>')).toBeLessThan(left.indexOf('{riwayahChip}'));
  });

  it('puts the other reader on the right, where the headphones were, and the riwayah alone by the arrow', () => {
    // The headphones left the muṣḥaf header: the recitation settings are in
    // the ayah sheet and on the Tilawah tab. Verse by verse took their place.
    expect(src).toContain('const viewChip = onToggleMode ? (');
    expect(left).not.toContain('{viewChip}');
    expect(right).toContain('{viewChip}');
    expect(src).not.toContain('<TilawahIcon');
    expect(src).not.toContain("t('quran.playbackSettings'");
  });

  it('keeps the page colour off the phone’s header: it is in the muṣḥaf picker there', () => {
    expect(right).toContain("{deviceClass !== 'phone' ? <MushafToneHeaderButton color={ink} size={desktopSize(18)} /> : null}");
    const picker = readFileSync(path.join(__dirname, '..', 'src', 'quran', 'RiwayahPicker.tsx'), 'utf8');
    expect(picker).toContain("const TONES: readonly MushafToneChoice[] = ['paper', 'sepia', 'night', 'auto'];");
    expect(picker).toContain('onPress={() => setQuranPrefs(prefsForTone(tone))}');
  });

  it('keeps verse by verse on the right, before the page tone and fullscreen', () => {
    expect(right).not.toContain('riwayahChip');
    expect(right.indexOf('{viewChip}')).toBeLessThan(right.indexOf('<MushafToneHeaderButton color={ink}'));
    // The phone's fullscreen is in its page bar; the spread reader, which
    // has none, has it here, last.
    expect(right).toMatch(/deviceClass !== 'phone' \? \(\s*<MushafFullscreenHeaderButton color=\{ink\}[^>]*onPress=\{toggleFullscreen\}/);
    expect(right.indexOf('<MushafToneHeaderButton color={ink}')).toBeLessThan(right.indexOf('<MushafFullscreenHeaderButton'));
  });

  it("draws the arrow only when there is somewhere to go back to, in the page's ink", () => {
    // The page's ink — except over the index in a browser, where the arrow
    // stands on the sidebar's colours.
    expect(src).toMatch(/navigation\.canGoBack\(\) \? \(\s*<TabBackButton[\s\S]{0,300}color=\{webSpread && sidebarUp \? String\(palette\.textSolid\) : ink\}/);
  });

  it('carries the riwayah into the vertical bar’s column too, first after the arrow', () => {
    // Beside an iPhone's vertical bar there is no header: the screen draws
    // its own column, and the button was left out of it.
    const column = src.slice(src.indexOf('columnStyles.column,'), src.indexOf('{riwayahSheet}'));
    expect(column).toContain('<RiwayahIcon color={columnInk}');
    expect(column).toContain('onPress={() => setRiwayahPickerVisible(true)}');
    expect(column.indexOf('<TabBackButton')).toBeLessThan(column.indexOf('<RiwayahIcon'));
    expect(column.indexOf('<RiwayahIcon')).toBeLessThan(column.indexOf('<TranslationIcon'));
    expect(column).not.toContain('<TilawahIcon');
  });
});
