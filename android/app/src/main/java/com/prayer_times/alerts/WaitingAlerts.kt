package com.prayer_times.alerts

import android.os.Bundle
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.io.IOException

/**
 * The alerts that are waiting, in one small file.
 *
 * A line is written for each one set and each one taken away, and the file is
 * read from its start when the process begins. A line cut short by a phone
 * that went off is the last one and is passed over: what came before it holds.
 * The file is written whole, under another name first, when most of its lines
 * no longer say anything.
 */
class WaitingAlerts(private val file: File) {
  class Alert(val notification: Bundle, val trigger: Bundle) {
    val at: Long get() = (trigger.get("timestamp") as? Number)?.toLong() ?: 0
  }

  private var held: LinkedHashMap<String, Alert>? = null
  private var lines = 0

  @Synchronized fun all(): Map<String, Alert> = LinkedHashMap(read())

  @Synchronized operator fun get(id: String): Alert? = read()[id]

  @Synchronized fun put(id: String, alert: Alert) {
    val was = read().put(id, alert)
    try {
      append(line(id, alert))
    } catch (e: IOException) {
      // Not written, so not promised: whoever asked hears of it, and what is held is what the file says.
      if (was == null) read().remove(id) else read()[id] = was
      throw e
    }
  }

  @Synchronized fun remove(ids: Collection<String>) {
    val gone = ids.filter { read().remove(it) != null }
    if (gone.isNotEmpty()) append(gone.joinToString("\n") { JSONObject().put("gone", it).toString() }, gone.size)
  }

  /** There is a file, empty or not: these are the alerts, and not the library's. */
  @Synchronized fun begun(): Boolean = file.exists()

  @Synchronized fun begin(alerts: Map<String, Alert>) {
    held = LinkedHashMap(alerts)
    whole()
  }

  @Synchronized fun end() {
    held = null
    file.delete()
  }

  private fun read(): LinkedHashMap<String, Alert> {
    held?.let { return it }
    val out = LinkedHashMap<String, Alert>()
    lines = 0
    if (file.exists()) {
      file.forEachLine { text ->
        lines++
        val o = runCatching { JSONObject(text) }.getOrNull() ?: return@forEachLine
        if (o.has("gone")) out.remove(o.getString("gone"))
        else out[o.getString("id")] = Alert(Bundles.of(o.getJSONObject("notification")), Bundles.of(o.getJSONObject("trigger")))
      }
      // A torn last line has no end: the next one must not be written on to it.
      if (file.length() > 0 && file.reader().use { r -> r.readText() }.last() != '\n') whole(out)
    }
    held = out
    return out
  }

  private fun line(id: String, a: Alert) =
    JSONObject().put("id", id).put("notification", Bundles.json(a.notification)).put("trigger", Bundles.json(a.trigger)).toString()

  private fun append(text: String, count: Int = 1) {
    FileOutputStream(file, true).use {
      it.write((text + "\n").toByteArray())
      it.fd.sync()
    }
    lines += count
    if (lines > 200 && lines > 3 * read().size) whole()
  }

  private fun whole(alerts: Map<String, Alert> = read()) {
    val fresh = File(file.path + ".new")
    FileOutputStream(fresh).use { out ->
      out.write(alerts.entries.joinToString("") { line(it.key, it.value) + "\n" }.toByteArray())
      out.fd.sync()
    }
    check(fresh.renameTo(file)) { "the waiting alerts were not written" }
    lines = alerts.size
  }
}

/** A Bundle as JSON and back: what React Native hands over, and what the library kept of it. */
object Bundles {
  fun json(b: Bundle): JSONObject = JSONObject().apply {
    @Suppress("DEPRECATION") for (k in b.keySet()) put(k, value(b.get(k)))
  }

  private fun value(v: Any?): Any = when (v) {
    null -> JSONObject.NULL
    is Bundle -> json(v)
    is Iterable<*> -> JSONArray().apply { v.forEach { put(value(it)) } }
    is IntArray -> JSONArray().apply { v.forEach { put(it) } }
    is CharSequence -> v.toString()
    else -> v
  }

  /** Every number a Double, as React Native has it. */
  fun of(o: JSONObject): Bundle = com.prayer_times.AlertPlan.bundleOf(o)
}
