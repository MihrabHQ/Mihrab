/**
 * ⌘, opens Settings, from anywhere in the app: on the Mac (where it is also
 * Mihrab → Settings… in the menu bar) and on an iPad with a keyboard.
 * Ctrl+, does on Windows and Linux.
 *
 * The key is the platform's half (`KeyCommands.swift`; the desktop's
 * `web/native/keys.js`) and comes as the reader's page keys do, with an
 * action of its own.
 */
import { useEffect } from 'react';
import { NativeEventEmitter } from 'react-native';
import { nativeModule } from '../native/nativeModule';
import NativeMihrabKeyCommands from '../native/specs/NativeMihrabKeyCommands';

/** The parts of the navigation container this needs. */
export type SettingsShortcutTarget = {
  isReady: () => boolean;
  getCurrentRoute: () => { name: string } | undefined;
  getRootState: () => { routeNames?: readonly string[] } | undefined;
  navigate: (name: 'Settings') => void;
};

/** Opens Settings, unless it is open already or there is none yet (the first run's pages). */
export function openSettingsFromKey(nav: SettingsShortcutTarget): void {
  if (!nav.isReady()) return;
  if (nav.getCurrentRoute()?.name.startsWith('Settings')) return;
  if (nav.getRootState()?.routeNames?.includes('Settings')) nav.navigate('Settings');
}

export function useSettingsShortcut(nav: SettingsShortcutTarget): void {
  useEffect(() => {
    const Native = nativeModule(NativeMihrabKeyCommands, 'MihrabKeyCommands');
    if (!Native) return undefined;
    const emitter = new NativeEventEmitter(Native as unknown as ConstructorParameters<typeof NativeEventEmitter>[0]);
    const sub = emitter.addListener('MihrabKeyCommand', (event: { action?: string }) => {
      if (event?.action === 'settings') openSettingsFromKey(nav);
    });
    return () => sub.remove();
  }, [nav]);
}
