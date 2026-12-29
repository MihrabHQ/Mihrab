/**
 * What a key asks of the page on show: Ctrl+F or ⌘F its search, the space
 * bar or Enter a count. The keys are the platform's half (`KeyCommands.swift`;
 * the desktop's `web/native/keys.js`) and come as Settings' and the reader's
 * do, each with an action of its own.
 */
import { useContext, useEffect } from 'react';
import { NativeEventEmitter } from 'react-native';
import { NavigationContext } from '@react-navigation/native';
import { nativeModule } from '../native/nativeModule';
import NativeMihrabKeyCommands from '../native/specs/NativeMihrabKeyCommands';
import { isDesktop } from '../responsive/breakpoints';

export function useKeyAction(action: 'find' | 'count', run: () => void, enabled: boolean = true): void {
  const navigation = useContext(NavigationContext);
  const on = isDesktop && enabled;
  useEffect(() => {
    if (!on) return undefined;
    const Native = nativeModule(NativeMihrabKeyCommands, 'MihrabKeyCommands');
    if (!Native) return undefined;
    const emitter = new NativeEventEmitter(Native as unknown as ConstructorParameters<typeof NativeEventEmitter>[0]);
    const sub = emitter.addListener('MihrabKeyCommand', (event: { action?: string }) => {
      // A tab stays mounted under the others: only the page on show answers.
      if (event?.action === action && (navigation?.isFocused() ?? true)) run();
    });
    return () => sub.remove();
  }, [on, action, run, navigation]);
}
