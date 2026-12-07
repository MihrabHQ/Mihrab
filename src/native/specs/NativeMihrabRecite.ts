/**
 * `MihrabRecite` as JavaScript sees it — the microphone and the recitation
 * model (docs/quran-recite-build.md §3.5). Android only. (iOS follows in T3;
 * until then the session is not installed there.)
 *
 * Only src/quran/recite/nativeEngine.ts imports it. Nothing of the audio
 * leaves the module: it sends the model's log-probabilities and the
 * window's loudness, never samples, and writes no file.
 *
 * Events (the module's own emitter):
 *   reciteWindow       { logp: base64 float32 T×31, T, speech: number[] }
 *   reciteLevel        { level: 0..1 }, ten a second
 *   reciteInterrupted  { reason: 'call' | 'focus-lost' | 'route' | 'other-app' | 'system' }
 *   reciteSilentInput  {} — ten seconds of exact digital silence
 */
import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export interface Spec extends TurboModule {
  /** 'granted' | 'denied' — Android asks through PermissionsAndroid. */
  permission(): Promise<string>;
  /** Loads model.int8.onnx from `dir`; resolves with the vocabulary size. */
  load(dir: string): Promise<number>;
  unload(): void;
  /** Seconds one 2-second window takes, median of three. Needs `load`. */
  benchmark(): Promise<number>;
  /** Opens the microphone. Rejects 'busy' | 'no-permission' | 'no-input' | 'not-loaded'. */
  start(hopMs: number, perPause: boolean): Promise<void>;
  stop(): void;
  addListener(eventName: string): void;
  removeListeners(count: number): void;
}

export default TurboModuleRegistry.get<Spec>('MihrabRecite');
