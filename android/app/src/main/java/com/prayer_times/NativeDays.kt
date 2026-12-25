package com.prayer_times

import android.os.Build
import mihrab.methods.REVISIONS

/**
 * Whether the native side may work out an authority's days itself, with the
 * copy of its method in `mihrab.methods` (scripts/sync-methods.js) — for the
 * day the days left by the app have run out. The iPhone's half: NativeDays.swift.
 *
 * NONE MAY YET. An authority goes on the list when every listed place and
 * every certified day has been compared and none differs
 * (contract-tests/native-methods/compared.json), one authority to a release.
 * The published tables and the general conventions never do, and neither does
 * one whose method is in use from a pack: a pack is JavaScript. For all of
 * those the days the app left stand, and the app is started for more.
 */
object NativeDays {
  val MAY_ANSWER: Set<String> = emptySet()

  /** A debug build answers for every one of them, to be tried (`mayAnswer` in src/providers/nativeDays.ts). */
  val allowed: Set<String> get() = if (BuildConfig.DEBUG) REVISIONS.keys else MAY_ANSWER

  /** `revision`: the method's, as the days on this phone were made with it. */
  fun mayAnswer(authority: String, revision: Int, allowed: Set<String> = NativeDays.allowed): Boolean =
    // java.time, which the methods read their clocks by, came with Android 8.
    Build.VERSION.SDK_INT >= 26 && authority in allowed && REVISIONS[authority] == revision
}
