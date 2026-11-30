/**
 * Side effect: start keeping the note of a fatal error (crashRecorder.ts).
 *
 * A module of its own so that index.js can import it EARLY, after the
 * launch clock and the UI font and before everything else: imports are evaluated in order,
 * and an error thrown while a later one is being evaluated — the app's own
 * modules setting themselves up — is as fatal as any other.
 */
import { installCrashRecorder } from './crashRecorder';

installCrashRecorder();
