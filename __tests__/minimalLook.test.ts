import { readFileSync } from 'fs';
import path from 'path';
import { enteringMinimal, minimalLook, minimalOn } from '../src/settings/minimalLook';
import { todayCardSource } from './fixtures/todayCardSource';
import { sourceOf } from '../jest/sourceOf';

const read = (p: string) => readFileSync(path.join(__dirname, '..', p), 'utf8');

describe('Minimal wears the Sky theme and nothing over it', () => {
  const base = { minimalUi: false, appearance: 'sky', tintedSurfaces: true, useSystemDynamicTheme: true, other: 1 };

  it('leaves the colours alone without Minimal', () => {
    expect(minimalLook(base)).toBe(base);
  });

  it('takes the colour theme and the system colours off under Minimal', () => {
    expect(minimalLook({ ...base, minimalUi: true })).toEqual({
      minimalUi: true,
      appearance: 'sky',
      tintedSurfaces: false,
      useSystemDynamicTheme: false,
      other: 1,
    });
    const classic = { ...base, minimalUi: true, tintedSurfaces: false, useSystemDynamicTheme: false };
    expect(minimalLook(classic)).toBe(classic);
    // Kept from before under another theme, it is off, and takes nothing from that theme.
    const light = { ...base, minimalUi: true, appearance: 'light' };
    expect(minimalLook(light)).toBe(light);
    expect(minimalOn(light)).toBe(false);
    expect(minimalOn({ ...light, appearance: 'sky' })).toBe(true);
  });

  it('holds on every write, on every read, and in the pickers', () => {
    expect(read('src/context/PrayerSettingsContext.tsx')).toContain(
      'const next = minimalLook(enteringMinimal(prev, applyLocationProviders(prev, patch)));',
    );
    // The write before a restart — Settings' and Today's layout shortcut's.
    expect(read('src/settings/applyAndRestart.ts')).toContain(
      'const next = minimalLook(enteringMinimal(full, { ...full, ...patch }));',
    );
    expect(read('src/settings/storage.ts')).toContain('return noteSecureRead(minimalLook(merged), secureFailed);');
    const card = read('src/screens/settings/AppearanceCard.tsx');
    expect(card).toContain('{!dynamicColorsActive && !skyActive && (');
    expect(card).toContain('disabled={verdantActive}');
    expect(card).toContain('const minimalActive = minimalOffered && minimalOn(settings);');
    expect(card).toContain('if (on && dynamicColorsActive) setPendingMinimal(true);');
    expect(read('src/onboarding/screens/PersonaliseScreen.tsx')).toContain(
      '{dynamicColours || skyActive ? null : (',
    );
  });

  it('comes on in the Realistic sky and the Track, and Vibrant and Painted stay choices after; another theme takes it off', () => {
    const off = { minimalUi: false, appearance: 'light', skyVariant: 'vibrant', heroLook: 'sky' };
    expect(enteringMinimal(off, { ...off, minimalUi: true })).toEqual({
      minimalUi: true,
      appearance: 'sky',
      skyVariant: 'realistic',
      heroLook: 'track',
    });
    // Already on: a later choice of Vibrant holds.
    const vivid = { minimalUi: true, appearance: 'sky', skyVariant: 'vibrant', heroLook: 'track' };
    expect(enteringMinimal(vivid, vivid)).toBe(vivid);
    // And of Painted.
    const painted = { minimalUi: true, appearance: 'sky', skyVariant: 'realistic', heroLook: 'sky' };
    expect(enteringMinimal(painted, painted)).toBe(painted);
    // Another theme takes it off, with its band; and so does the way back into Sky.
    const on = { minimalUi: true, appearance: 'sky', skyVariant: 'realistic', heroLook: 'track' };
    for (const appearance of ['light', 'dark', 'system']) {
      const gone = { ...on, appearance };
      expect(enteringMinimal(on, gone)).toEqual({ ...gone, minimalUi: false, heroLook: 'sky' });
      expect(enteringMinimal(gone, { ...gone, appearance: 'sky' }).minimalUi).toBe(false);
    }
    // Turning it off goes back to Painted, the full page's band, and
    // leaves the colours as they are.
    expect(enteringMinimal(on, { ...on, minimalUi: false })).toEqual({ ...on, minimalUi: false, heroLook: 'sky' });
    // Only the turn: the Track picked on the full page afterwards holds.
    const fullTrack = { minimalUi: false, appearance: 'dark', skyVariant: 'realistic', heroLook: 'track' };
    expect(enteringMinimal(fullTrack, fullTrack)).toBe(fullTrack);
  });
});

describe('Minimal is not offered on a desktop page', () => {
  it('follows the desktop layout: off on the Mac, Windows, Linux and a computer browser; on for a phone, also Mihrab Web on one', () => {
    // desktopLayout = (Mac Catalyst or web) and not Mihrab Web on a phone.
    const bp = read('src/responsive/breakpoints.ts');
    expect(bp).toMatch(/export const isDesktop: boolean = isMacCatalyst \|\| Platform\.OS === 'web';/);
    expect(bp).toMatch(/export const desktopLayout: boolean = isDesktop && !WEB_APP_PHONE;/);
    jest.resetModules();
    jest.doMock('../src/responsive/breakpoints', () => ({ desktopLayout: false }));
    expect(require('../src/settings/minimalLook').MINIMAL_OFFERED).toBe(true);
    jest.dontMock('../src/responsive/breakpoints');
  });

  it('reads as off there, for the app and the colour rules alike', () => {
    jest.resetModules();
    jest.doMock('../src/responsive/breakpoints', () => ({ desktopLayout: true }));
    const m = require('../src/settings/minimalLook');
    expect(m.MINIMAL_OFFERED).toBe(false);
    expect(m.minimalOn({ minimalUi: true, appearance: 'sky' })).toBe(false);
    const s = { minimalUi: true, tintedSurfaces: true, useSystemDynamicTheme: false, appearance: 'light', skyVariant: 'realistic', heroLook: 'sky' };
    // A colour theme stays a colour theme; turning it on changes no theme.
    expect(m.minimalLook(s)).toBe(s);
    expect(m.enteringMinimal({ minimalUi: false, appearance: 'light' }, s)).toBe(s);
    jest.dontMock('../src/responsive/breakpoints');
  });

  it('hides the switch and the walkthrough choice there, and every reader asks the one rule', () => {
    expect(read('src/navigation/tabBarInset.ts')).toMatch(/const offered = useMinimalOffered\(\);\s*const \{ slice \} = useAppearanceSettings\(\);\s*return offered && minimalOn\(slice\);/);
    // Settings offers the walkthrough's two pictures, not a switch.
    const card = read('src/screens/settings/AppearanceCard.tsx');
    expect(card).toMatch(/\{skyActive && minimalOffered \? \(\s*<SettingsBlock>[\s\S]{0,200}onboarding\.personalise\.layout[\s\S]{0,100}<LayoutPicker\s*testID="appearance-layout"/);
    expect(card).not.toMatch(/<SettingsToggleRow\s*title=\{t\('settings\.minimalUi'\)\}/);
    expect(read('src/onboarding/screens/PersonaliseScreen.tsx')).toMatch(/\{skyActive && minimalOffered && !settings\.useSystemDynamicTheme \? \(\s*<SettingsBlock>[\s\S]{0,200}onboarding\.personalise\.layout/);
    expect(todayCardSource()).toContain("{settings.showDataStats && minimalOffered && settings.appearance === 'sky' && !settings.useSystemDynamicTheme ? (");
    // The Sky band is the Sky theme's too, in both places.
    for (const f of ['src/screens/settings/AppearanceCard.tsx', 'src/onboarding/screens/PersonaliseScreen.tsx']) {
      expect(read(f)).toMatch(/\{skyActive \? \(\s*<SettingsBlock>[\s\S]{0,120}settings\.heroLook'/);
    }
    // Nor beside an iPhone's vertical bar, where Minimal stands down.
    expect(read('src/settings/useMinimalOffered.ts')).toContain('return MINIMAL_OFFERED && !vbar;');
    expect(sourceOf('src/screens/HomeScreen.tsx')).toContain('const minimal = minimalUi && !isDashboard && !isRoomy && !book;');
    // Never turned off for another device's sake: the setting travels.
    expect(card).not.toContain('updateSettings({ minimalUi: false })');
    expect(sourceOf('src/screens/QuranScreen.tsx')).toContain('const minimal = useMinimalUi();');
  });
});
