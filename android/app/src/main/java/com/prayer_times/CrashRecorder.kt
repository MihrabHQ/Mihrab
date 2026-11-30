package com.prayer_times

import android.app.ActivityManager
import android.app.Application
import android.app.ApplicationExitInfo
import android.content.Context
import android.os.Build
import android.util.Log
import java.io.File
import java.io.PrintWriter
import java.io.StringWriter
import org.json.JSONArray
import org.json.JSONObject

/**
 * WHAT WENT WRONG, KEPT ON THE PHONE — the native half.
 *
 * The app sends nothing anywhere by itself, so a crash is only known in
 * the shape a store chooses to show it, and Play shows a JavaScript crash
 * with its message removed. src/crash/crashRecorder.ts keeps the app's own
 * note of a fatal JavaScript error; this keeps the two things JavaScript
 * cannot see:
 *
 *  - AN UNCAUGHT EXCEPTION ON ANY THREAD — a library's (the playback
 *    service refused the foreground, a notification that could not be
 *    built), ours, or React Native's own `JavascriptException`, whose
 *    message is the JavaScript error and its stack. Written to
 *    `files/crash/last.json` from the default uncaught-exception handler,
 *    which then hands on to whichever handler was there before: the crash
 *    happens exactly as it would have, and Play still hears of it.
 *
 *  - WHAT THE SYSTEM SAYS KILLED THE LAST PROCESSES (Android 11 and up):
 *    a crash in native code, which no Java handler sees, and an "isn't
 *    responding", with the main thread's stack at the time. Read from
 *    `ActivityManager.getHistoricalProcessExitReasons` at the next start
 *    and appended to `files/crash/exits.json`.
 *
 * Nothing leaves the phone. The next launch offers to put what is here in
 * an email to the project, which the person reads before sending
 * (src/crash/crashReport.ts reads these two files, and deletes them).
 *
 * Plain files and not a native module: JavaScript reads them with the file
 * access it already has, so there is no contract to keep in step and
 * nothing to call into from a process that is on its way out.
 */
object CrashRecorder {
  private const val TAG = "MihrabCrash"
  private const val DIR = "crash"
  private const val LAST = "last.json"
  private const val EXITS = "exits.json"
  private const val PREFS = "mihrab_crash"
  private const val SEEN = "exitSeen"
  private const val MAX_TRACE = 24_000
  private const val MAX_ANR_TRACE = 12_000
  private const val MAX_EXITS = 5

  /** Early in `Application.onCreate` (after the kept screen starts decoding), so nothing after it goes unrecorded. */
  fun install(app: Application) {
    val dir = File(app.filesDir, DIR)
    val previous = Thread.getDefaultUncaughtExceptionHandler()
    Thread.setDefaultUncaughtExceptionHandler { thread, error ->
      try {
        write(dir, thread, error)
      } catch (_: Throwable) {
        // Silence: the crash being recorded still happens.
      }
      if (previous != null) {
        previous.uncaughtException(thread, error)
      } else {
        android.os.Process.killProcess(android.os.Process.myPid())
        kotlin.system.exitProcess(10)
      }
    }
    // Off the main thread: it reads a preference and asks the system a question.
    Thread(
      {
        try {
          noteExits(app, dir)
        } catch (t: Throwable) {
          Log.w(TAG, "could not read the exit reasons", t)
        }
      },
      "mihrab-crash-exits",
    ).apply { priority = Thread.MIN_PRIORITY + 1 }.start()
  }

  private fun processName(): String =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) Application.getProcessName() else ""

  private fun write(dir: File, thread: Thread, error: Throwable) {
    val trace = StringWriter().also { error.printStackTrace(PrintWriter(it)) }.toString()
    val json =
      JSONObject()
        .put("v", 1)
        .put("at", System.currentTimeMillis())
        .put("thread", thread.name)
        .put("process", processName())
        .put("version", "${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE})")
        .put("type", error.javaClass.name)
        .put("trace", if (trace.length > MAX_TRACE) trace.substring(0, MAX_TRACE) + "\n… (cut)" else trace)
    replace(dir, LAST, json.toString())
  }

  /** Whole or not at all: written beside, then moved over. */
  private fun replace(dir: File, name: String, text: String) {
    dir.mkdirs()
    val tmp = File(dir, "$name.tmp")
    tmp.writeText(text)
    val to = File(dir, name)
    if (!tmp.renameTo(to)) {
      to.writeText(text)
      tmp.delete()
    }
  }

  private fun reasonName(reason: Int): String? =
    when (reason) {
      ApplicationExitInfo.REASON_CRASH -> "crash"
      ApplicationExitInfo.REASON_CRASH_NATIVE -> "native crash"
      ApplicationExitInfo.REASON_ANR -> "not responding"
      ApplicationExitInfo.REASON_INITIALIZATION_FAILURE -> "failed to start"
      else -> null
    }

  private fun noteExits(app: Application, dir: File) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return
    val manager = app.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager ?: return
    val prefs = app.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val seen = prefs.getLong(SEEN, -1L)
    val exits = manager.getHistoricalProcessExitReasons(app.packageName, 0, 16)
    val newest = exits.maxOfOrNull { it.timestamp } ?: 0L
    if (seen < 0L) {
      // The first run of a build that keeps these: what is there is from
      // builds that did not, with nothing beside it to say what it was.
      prefs.edit().putLong(SEEN, maxOf(newest, System.currentTimeMillis())).apply()
      return
    }
    val fresh = exits.filter { it.timestamp > seen && reasonName(it.reason) != null }
    if (newest > seen) prefs.edit().putLong(SEEN, newest).apply()
    if (fresh.isEmpty()) return
    val file = File(dir, EXITS)
    val kept =
      try {
        if (file.exists()) JSONArray(file.readText()) else JSONArray()
      } catch (_: Throwable) {
        JSONArray()
      }
    for (exit in fresh.sortedBy { it.timestamp }) {
      val entry =
        JSONObject()
          .put("at", exit.timestamp)
          .put("reason", reasonName(exit.reason))
          .put("description", exit.description ?: "")
          .put("process", exit.processName ?: "")
          .put("importance", exit.importance)
          .put("status", exit.status)
          .put("pssKb", exit.pss)
          .put("rssKb", exit.rss)
      if (exit.reason == ApplicationExitInfo.REASON_ANR) {
        // The main thread comes first in the system's dump, which is what
        // says where it was stuck; the rest is every other thread.
        try {
          exit.traceInputStream?.use { stream ->
            val head = ByteArray(MAX_ANR_TRACE)
            var filled = 0
            while (filled < head.size) {
              val n = stream.read(head, filled, head.size - filled)
              if (n <= 0) break
              filled += n
            }
            entry.put("trace", String(head, 0, filled, Charsets.UTF_8))
          }
        } catch (_: Throwable) {
          // The reason alone is still worth having.
        }
      }
      kept.put(entry)
    }
    val from = maxOf(0, kept.length() - MAX_EXITS)
    val last = JSONArray()
    for (i in from until kept.length()) last.put(kept.get(i))
    replace(dir, EXITS, last.toString())
  }
}
