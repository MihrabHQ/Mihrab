/**
 * `FullScreenAlarm` as JavaScript sees it — the contract the native module is
 * generated against (README.md in this folder). Android only.
 * A method marked `?` exists on one platform only.
 */
import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export interface Spec extends TurboModule {
  canUse(): Promise<boolean>;
  openSettings(): Promise<boolean>;
  /** The prayer alerts made ahead, as JSON (`AlertPlan.kt`); '' forgets them. */
  saveAlertPlan(json: string): Promise<void>;
}

export default TurboModuleRegistry.get<Spec>('FullScreenAlarm');
