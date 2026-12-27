import mihrab.methods.Authority
import mihrab.methods.CorrectionList
import mihrab.methods.Place
import mihrab.methods.Prayer
import mihrab.methods.REVISIONS
import mihrab.methods.timesFor
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assume.assumeTrue
import org.junit.Test
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.time.LocalDate

/**
 * The methods' Kotlin copies (android/…/mihrab/methods) with the lists the app
 * bundles, against mihrab-methods' sample; and, asked for by name
 * (contract-tests/native-methods/README.md), against every listed place on
 * every certified day.
 */
class NativeMethodsTest {
  private val root = File(System.getProperty("app.root"))

  private fun list(a: String): CorrectionList {
    val o = JSONObject(File(root, "src/providers/data/${a}Corrections.json").readText())
    val points = o.getJSONObject("points")
    return CorrectionList(points.keySet().associateWith { k -> points.getJSONArray(k).map { it as String } }, o.getString("from"), o.getString("to"))
  }

  private fun JSONObject.num(k: String): Double? = if (isNull(k)) null else getDouble(k)
  private fun JSONArray.numbers() = map { (it as Number).toDouble() }
  private fun JSONArray.pair() = numbers().let { it[0] to it[1] }

  private fun place(p: JSONObject) = Place(
    authority = Authority.valueOf(p.getString("id").substringBefore(':')),
    lat = p.getDouble("lat"),
    lon = p.getDouble("lon"),
    tz = p.getString("tz"),
    ishaDeg = p.num("ishaDeg"),
    clock = p.optJSONArray("clock")?.map { (it as JSONArray).getString(0) to it.getInt(1) },
    prayerPoints = p.optJSONObject("prayerPoints")?.let { o -> o.keySet().associate { it.toInt() to o.getJSONArray(it).map { v -> (v as JSONArray).pair() } } },
    dipDeg = p.num("dipDeg"),
    dipMaghribDeg = p.num("dipMaghribDeg"),
    fajrMinutes = p.num("fajrMinutes"),
    prayerMinutes = p.optJSONArray("prayerMinutes")?.numbers()?.toDoubleArray(),
    highland = p.optBoolean("highland"),
    twilightDip = p.optBoolean("twilightDip"),
    afternoon = p.optJSONArray("afternoon")?.pair(),
    temkin = p.num("temkin"),
    dipDegEarlier = p.num("dipDegEarlier"),
    dipDegUntil = p.num("dipDegUntil")?.toInt(),
    dipDegFrom = p.num("dipDegFrom")?.toInt(),
  )

  @Test
  fun theSample() {
    val sample = JSONObject(File(root, "contract-tests/native-methods/vectors.json").readText())
    val revisions = sample.getJSONObject("revisions")
    assertEquals(REVISIONS, revisions.keySet().associateWith { revisions.getInt(it) })
    val held = REVISIONS.keys.filter { File(root, "src/providers/data/${it}Corrections.json").exists() }.associateWith(::list)
    val off = mutableListOf<String>()
    var checked = 0
    for (raw in sample.getJSONArray("cases")) {
      val c = raw as JSONObject
      val at = c.getJSONObject("place")
      val a = at.getString("id").substringBefore(':')
      val corrections = held[a] ?: continue // one the app does not compute
      val got = timesFor(place(at), c.getString("date"), corrections)
      val want = c.optJSONObject("printed")
      checked++
      for (k in Prayer.values()) {
        if (got?.printed(k) != want?.getString(k.name)) off += "${at.getString("id")} ${c.getString("date")} $k: ${got?.printed(k)}, not ${want?.getString(k.name)}"
      }
    }
    assertEquals(emptyList<String>(), off)
    assertEquals("a real sample", true, checked > 350)
  }

  @Test
  fun everyPlaceAndDay() {
    val dir = System.getProperty("native.days").orEmpty()
    assumeTrue("not asked for", dir.isNotEmpty())
    val off = mutableListOf<String>()
    for (f in File(dir).listFiles()!!.filter { it.name.endsWith(".json") }.sortedBy { it.length() }) {
      val a = f.nameWithoutExtension
      val meta = JSONObject(f.readText())
      val from = LocalDate.parse(meta.getString("from"))
      val days = meta.getInt("days")
      val places = meta.getJSONArray("places")
      val corrections = list(a)
      val bytes = File(dir, "$a.bin").readBytes()
      // One after the other: the methods keep the last years they worked out in plain maps.
      val differ = (0 until places.length()).sumOf { i ->
        val want = ByteBuffer.wrap(bytes, i * days * 14, days * 14).order(ByteOrder.LITTLE_ENDIAN)
        val at = place(places.getJSONObject(i))
        var n = 0
        for (d in 0 until days) {
          val got = timesFor(at, from.plusDays(d.toLong()).toString(), corrections)
          val ours = listOf(got?.clock) + Prayer.values().map { got?.minutes?.get(it) }
          val theirs = List(7) { want.short }
          val mine = ours.map { (it ?: Short.MIN_VALUE.toInt()).toShort() }
          if (mine != theirs && n++ < 3) println("  ${at.lat},${at.lon} ${at.tz} ${from.plusDays(d.toLong())}: $mine, not $theirs")
        }
        n
      }
      println("$a: ${places.length()} places, $days days, $differ differ")
      if (differ > 0) off += "$a: $differ"
    }
    assertEquals(emptyList<String>(), off)
  }
}
