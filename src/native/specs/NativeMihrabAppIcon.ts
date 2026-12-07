/**
 * `MihrabAppIcon` as JavaScript sees it — the contract the native module is
 * generated against (README.md in this folder). Android only.
 * On iPhone, iPad and Mac there is no module yet and Settings offers no icons.
 */
import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export interface Spec extends TurboModule {
  /** The id of the icon in use, or 'default'. */
  current(): Promise<string>;
  /** The ids this build carries (without 'default'). */
  available(): Promise<string[]>;
  /** Rejects 'unknown' for an id this build does not carry. */
  set(id: string): Promise<void>;
}

export default TurboModuleRegistry.get<Spec>('MihrabAppIcon');
