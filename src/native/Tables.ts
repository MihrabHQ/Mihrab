/**
 * A large table read from a file in the app, in place of a module of the
 * app's code. The file is the one under src/: Android copies it into its
 * assets (android/app/build.gradle, `copyTables`), Xcode into the bundle's
 * resources. A new one is added in both.
 */
import NativeMihrabTables from './specs/NativeMihrabTables';
import { nativeModule } from './nativeModule';

type Tables = { read(name: string): string | null };

export function readTable(name: string): string | null {
  return (nativeModule(NativeMihrabTables, 'MihrabTables') as Tables | undefined)?.read(name) ?? null;
}
