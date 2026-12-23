/**
 * `MushafFont` as JavaScript sees it — the contract the native module is
 * generated against (README.md in this folder). Android, iPhone, iPad and Mac.
 * A method marked `?` exists on one platform only.
 */
import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export interface Spec extends TurboModule {
  registerFont(family: string, path: string): Promise<boolean>;
  isValidFont(path: string): Promise<boolean>;
  /** Android: the muṣḥaf's lines are painted by a worker — see `src/quran/native/pageInk.ts`. */
  whenPageInked?: () => Promise<boolean>;
}

export default TurboModuleRegistry.get<Spec>('MushafFont');
