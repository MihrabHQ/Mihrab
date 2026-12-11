/**
 * `MihrabPlayer` as JavaScript sees it — the contract the native module is
 * generated against (README.md in this folder). Android only.
 * The recitation's player on Media3 (docs/media3-player-plan.md).
 * A method marked `?` exists on one platform only.
 */
import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export interface Spec extends TurboModule {
  enabled(): boolean;
  setup(options: Object): Promise<void>;
  add(tracks: Array<Object>, insertBeforeIndex: number): Promise<void>;
  /** The indexes are numbers; a list of them has no plainer type here. */
  remove(indexes: Array<Object>): Promise<void>;
  reset(): Promise<void>;
  play(): Promise<void>;
  pause(): Promise<void>;
  stop(): Promise<void>;
  seekTo(seconds: number): Promise<void>;
  skip(index: number, initialPosition: number): Promise<void>;
  skipToNext(): Promise<void>;
  setRate(rate: number): Promise<void>;
  getRate(): Promise<number>;
  setRepeatMode(mode: number): Promise<void>;
  getRepeatMode(): Promise<number>;
  getQueue(): Promise<Array<Object>>;
  getTrack(index: number): Promise<Object | null>;
  getActiveTrack(): Promise<Object | null>;
  getActiveTrackIndex(): Promise<number>;
  getProgress(): Promise<Object>;
  getPlaybackState(): Promise<Object>;
  addListener(eventName: string): void;
  removeListeners(count: number): void;
}

export default TurboModuleRegistry.get<Spec>('MihrabPlayer');
