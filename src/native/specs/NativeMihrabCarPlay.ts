/**
 * `MihrabCarPlay` as JavaScript sees it — the contract the native module is
 * generated against (README.md in this folder). iPhone, iPad and Mac only.
 * CarPlay: what the car's lists are drawn from, and what it asks for
 * (docs/carplay-plan.md).
 * A method marked `?` exists on one platform only.
 */
import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export interface Spec extends TurboModule {
  setCatalogue(json: string | null): Promise<void>;
  setError(message: string | null): Promise<void>;
  setShuffle(on: boolean): Promise<void>;
  takePending(): Promise<Array<Object>>;
  finished(id: string): Promise<void>;
  addListener(eventName: string): void;
  removeListeners(count: number): void;
}

export default TurboModuleRegistry.get<Spec>('MihrabCarPlay');
