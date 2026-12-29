package com.prayer_times

/**
 * How long the full-screen prayer alert stays, and how long of that it keeps
 * the screen lit (#180). The words are `notifications/alertStay.ts`'s, in the
 * alert's data as `fsStay`; the moment is worked out here, when it is shown.
 */
internal object AlarmStay {
  private const val MINUTE = 60_000L
  /** Lit no longer than this, whatever is chosen: after it the phone goes dark by itself. */
  const val LIT_MS = 10 * MINUTE
  /** What is left of the prayer when the page goes, under "end". */
  private const val BEFORE_END_MS = 30 * MINUTE
  /** "end", where the alert was not told when its prayer ends. */
  private const val END_UNKNOWN_MS = 60 * MINUTE

  /**
   * When the page goes. [deadline] is the end of the prayer's time, and no
   * choice goes past it; [adhanMs] how long the adhan is, null where none is
   * played.
   */
  fun until(stay: String?, shownAt: Long, deadline: Long?, adhanMs: Long?): Long {
    val at = when (stay) {
      "adhan" -> shownAt + (adhanMs ?: MINUTE).coerceIn(MINUTE, LIT_MS)
      // A short prayer still has the ten minutes the page always had.
      "end" -> if (deadline == null) shownAt + END_UNKNOWN_MS else maxOf(deadline - BEFORE_END_MS, shownAt + LIT_MS)
      // An alert written by a version from before the choice: ten minutes, as it was.
      else -> shownAt + (stay?.toLongOrNull()?.times(MINUTE) ?: LIT_MS)
    }
    return if (deadline != null && deadline > shownAt) minOf(at, deadline) else at
  }

  fun litUntil(shownAt: Long, until: Long): Long = minOf(until, shownAt + LIT_MS)
}
