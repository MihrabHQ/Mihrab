/**
 * One counted lock over a native switch that only knows on and off.
 *
 * More than one screen can want the screen kept on, and they are mounted
 * together: Tilāwah stays under the reader it opens. The reader's unmount
 * once switched it off under a page whose toggle was still lit. So every
 * holder goes through here, and the switch follows the COUNT: on when the
 * first holder arrives, off when the last one leaves.
 *
 * The switch is `MihrabKeepAwake`, the app's own: the window's flag on
 * Android (KeepAwakeModule.kt), the idle timer on an iPhone, and on the Mac a
 * `ProcessInfo` activity as well, macOS taking no notice of the timer
 * (MihrabKeepAwake.swift). Windows and Linux: Electron's power save blocker
 * (desktop/web/native/basics.js); a browser has none.
 */
import { useEffect } from 'react';
import NativeMihrabKeepAwake from '../native/specs/NativeMihrabKeepAwake';
import { nativeModule } from '../native/nativeModule';

function setAwake(on: boolean): void {
  const native: { activate(): void; deactivate(): void } | undefined = nativeModule(NativeMihrabKeepAwake, 'MihrabKeepAwake');
  if (on) native?.activate();
  else native?.deactivate();
}

let holders = 0;

/** Take the lock. Returns the release; releasing twice is harmless. */
export function acquireKeepAwake(): () => void {
  if (holders === 0) setAwake(true);
  holders += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    holders -= 1;
    if (holders === 0) setAwake(false);
  };
}

/** Hold the lock while `wanted` is true and the caller is mounted. */
export function useKeepAwake(wanted: boolean): void {
  useEffect(() => {
    if (!wanted) return undefined;
    return acquireKeepAwake();
  }, [wanted]);
}

/** How many screens hold it right now — for the tests. */
export function _keepAwakeHolders(): number {
  return holders;
}
