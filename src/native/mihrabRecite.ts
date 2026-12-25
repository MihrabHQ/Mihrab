/**
 * The microphone and the recitation model (`MihrabRecite`,
 * docs/quran-recite-build.md §3.5). Only src/quran/recite/nativeEngine.ts
 * uses this; no screen touches it.
 *
 * Android, iPhone and iPad. Not the Mac (the plan's §8: nothing there has
 * been measured or tried): there it is null, and nothing offers to listen.
 * In a browser — Mihrab Web, Windows and Linux — the desktop build swaps
 * this file for desktop/web/shims/recite.js: the same contract, on the
 * browser's microphone and ONNX Runtime's WebAssembly build.
 */
import { NativeEventEmitter, Platform } from 'react-native';
import NativeMihrabRecite from './specs/NativeMihrabRecite';
import { nativeModule } from './nativeModule';
import { isMacCatalyst } from '../responsive/breakpoints';

export type NativeRecite = {
  permission(): Promise<string>;
  /** iOS only: Android asks through PermissionsAndroid. */
  requestPermission?: () => Promise<string>;
  load(dir: string): Promise<number>;
  unload(): void;
  benchmark(): Promise<number>;
  /** Not in the browser: there the page scores the window. */
  lookFor?: (words: string, startMax: number) => void;
  start(hopMs: number, perPause: boolean): Promise<void>;
  stop(): void;
  addListener(eventName: string): void;
  removeListeners(count: number): void;
};

export const MihrabRecite: NativeRecite | null =
  Platform.OS === 'android' || (Platform.OS === 'ios' && !isMacCatalyst)
    ? ((nativeModule(NativeMihrabRecite, 'MihrabRecite') as NativeRecite | undefined) ?? null)
    : null;

let emitter: NativeEventEmitter | null = null;

/** The module's own events; a no-op where there is no module. */
export function onReciteEvent<T>(event: string, cb: (body: T) => void): () => void {
  if (!MihrabRecite) return () => {};
  emitter ??= new NativeEventEmitter(MihrabRecite as never);
  const sub = emitter.addListener(event, cb as (b: unknown) => void);
  return () => sub.remove();
}
