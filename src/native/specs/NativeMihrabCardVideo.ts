/**
 * `MihrabCardVideo` as JavaScript sees it — the contract the native module is
 * generated against (README.md in this folder). Android (Media3 Transformer)
 * now; iPhone, iPad and Mac (AVFoundation) in docs/daily-cards-plan.md
 * §12.10 step 1a.
 *
 * It makes a card video from pictures the app has already drawn and from
 * recordings already on the device: the background under a slow drift, the
 * text layers over it at their times, and the ayah recordings one after
 * another. Nothing is fetched, and nothing leaves the device.
 *
 * The method is `make`, not `export`: `export` is a C++ keyword, and the
 * iOS side is Objective-C++.
 *
 * The job is JSON so the native side and the timeline (`src/daily/video/`)
 * share one description; `src/daily/video/job.ts` types it.
 */
import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export interface Spec extends TurboModule {
  /**
   * Make the video described by `job` (a `CardVideoJob` as JSON) into the
   * cache. Resolves `{ path, durationMs, elapsedMs, bytes }`, or rejects.
   * One at a time: a second call while one is running rejects.
   */
  make(job: string): Promise<Object>;
  /** How far the running export is, 0–100, or -1 when none is running. */
  progress(): Promise<number>;
  /** Stop the running export; its promise rejects with "cancelled". */
  cancel(): void;
  /**
   * Each file's length in ms, in order, or -1 for one that cannot be read
   * (JavaScript cannot read an MP3's length; the timeline needs them).
   * `paths` is a JSON array of paths, like the job.
   */
  durations(paths: string): Promise<Object>;
}

export default TurboModuleRegistry.get<Spec>('MihrabCardVideo');
