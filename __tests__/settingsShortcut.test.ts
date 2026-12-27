/** ⌘, opens Settings on the Mac and the iPad, Ctrl+, on Windows and Linux (navigation/useSettingsShortcut.ts). */
import fs from 'fs';
import path from 'path';
import { openSettingsFromKey, type SettingsShortcutTarget } from '../src/navigation/useSettingsShortcut';

const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

const nav = (route: string, over: Partial<SettingsShortcutTarget> = {}) => {
  const navigate = jest.fn();
  const target: SettingsShortcutTarget = {
    isReady: () => true,
    getCurrentRoute: () => ({ name: route }),
    getRootState: () => ({ routeNames: ['Main', 'Settings'] }),
    navigate,
    ...over,
  };
  return { target, navigate };
};

describe('the key', () => {
  it('opens Settings from any page', () => {
    const { target, navigate } = nav('QuranSurah');
    openSettingsFromKey(target);
    expect(navigate).toHaveBeenCalledWith('Settings');
  });

  it('does nothing where Settings is open already, or not there yet', () => {
    for (const { target, navigate } of [
      nav('SettingsLocation'),
      nav('Welcome', { getRootState: () => ({ routeNames: ['Welcome'] }) }),
      nav('HomeTab', { isReady: () => false }),
    ]) {
      openSettingsFromKey(target);
      expect(navigate).not.toHaveBeenCalled();
    }
  });
});

describe('each platform sends it', () => {
  const swift = read('ios/PrayerApp/KeyCommands.swift');

  it('the Mac and the iPad from the menu, in the app’s own word for Settings', () => {
    expect(swift).toMatch(/input: ",",\s*modifierFlags: \.command/);
    expect(swift).toContain('"action": "settings"');
    const dir = path.join(__dirname, '../src/i18n/locales');
    for (const f of fs.readdirSync(dir).filter(n => n.endsWith('.json'))) {
      const word = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).nav.settings;
      expect(swift).toContain(`"${f.slice(0, -5)}": "${word}"`);
    }
  });

  it('the desktop app and the browser from the keyboard', () => {
    expect(read('desktop/web/native/keys.js')).toContain("{ action: 'settings' }");
  });
});
