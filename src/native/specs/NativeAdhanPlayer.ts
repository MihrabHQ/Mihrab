/**
 * `AdhanPlayer` as JavaScript sees it — the contract the native module is
 * generated against (README.md in this folder). iPhone, iPad and Mac; on Android the sound
 * picker's preview alone (`AdhanPlayerModule.kt`).
 * A method marked `?` exists on one platform only.
 */
import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export interface Spec extends TurboModule {
  play(name: string): Promise<boolean>;
  playPath(path: string): Promise<boolean>;
  stop(): Promise<void>;
  isPlaying(): Promise<boolean>;
}

export default TurboModuleRegistry.get<Spec>('AdhanPlayer');
