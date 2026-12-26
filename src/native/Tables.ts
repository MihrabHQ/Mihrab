/**
 * A large table read from a file in the app, in place of a module of the
 * app's code. Which ones: src/native/tables.txt, which puts the file in both
 * apps and, for a JSON file that is required as any other, Metro reads too
 * (metro.tables.js).
 */
import NativeMihrabTables from './specs/NativeMihrabTables';
import { nativeModule } from './nativeModule';

type Tables = { read(name: string): string | null };

export function readTable(name: string): string | null {
  return (nativeModule(NativeMihrabTables, 'MihrabTables') as Tables | undefined)?.read(name) ?? null;
}

/** What stands for a listed JSON file in the phones' bundle. */
export function tableModule(name: string): unknown {
  const text = readTable(name);
  if (text == null) throw new Error(`${name}: not in the app`);
  return JSON.parse(text);
}
