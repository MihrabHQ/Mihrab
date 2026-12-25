/**
 * `MihrabRecite` as JavaScript sees it — the microphone and the recitation
 * model (docs/quran-recite-build.md §3.5). Android: MihrabReciteModule.kt;
 * iPhone, iPad and Mac: MihrabRecite.swift.
 *
 * Only src/quran/recite/nativeEngine.ts imports it. Nothing of the audio
 * leaves the module: it sends the model's log-probabilities and the
 * window's loudness, never samples, and writes no file.
 *
 * Events (the module's own emitter):
 *   reciteWindow       { logp: base64 float32 T×31, T, speech: number[],
 *                        matched?: { words, startMax, present, last, elsewhere, letters } }
 *   reciteLevel        { level: 0..1 }, ten a second
 *   reciteInterrupted  { reason: 'call' | 'focus-lost' | 'route' | 'other-app' | 'system' }
 *   reciteSilentInput  {} — ten seconds of exact digital silence
 */
import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export interface Spec extends TurboModule {
  /** 'granted' | 'denied' | 'blocked' | 'undetermined'. */
  permission(): Promise<string>;
  /** iOS asks the system here; Android asks through PermissionsAndroid. */
  requestPermission?: () => Promise<string>;
  /** Loads model.int8.onnx from `dir`; resolves with the vocabulary size. */
  load(dir: string): Promise<number>;
  unload(): void;
  /** Seconds one 2-second window takes, median of three. Needs `load`. */
  benchmark(): Promise<number>;
  /** Opens the microphone. Rejects 'busy' | 'no-permission' | 'no-input' | 'not-loaded'. */
  start(hopMs: number, perPause: boolean): Promise<void>;
  /** The words the next windows are scored against (space between), and how far in a path may start free (follow.ts, `lookOf`). */
  lookFor(words: string, startMax: number): void;
  stop(): void;
  addListener(eventName: string): void;
  removeListeners(count: number): void;
}

export default TurboModuleRegistry.get<Spec>('MihrabRecite');
