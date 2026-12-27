/**
 * `MihrabTables` as JavaScript sees it — a table kept as a file in the app
 * (src/native/Tables.ts says which). Android, iPhone, iPad and Mac.
 */
import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export interface Spec extends TurboModule {
  /** The file's text, at once; null where the app has no such file. */
  read(name: string): string | null;
}

export default TurboModuleRegistry.get<Spec>('MihrabTables');
