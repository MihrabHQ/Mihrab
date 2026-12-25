import com.prayer_times.recite.ReciteForced
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.util.Base64
import java.util.zip.GZIPInputStream

/**
 * A window scored on the phone is scored as forced.ts does it: every hop of
 * the recorded recitations, to the last number (__tests__/reciteForced.test.ts
 * writes the answers).
 */
class ReciteForcedTest {
  private val dir = File(System.getProperty("recite.dir"))
  private fun json(f: File) = GZIPInputStream(f.inputStream()).bufferedReader().readText()
  private fun ints(a: JSONArray) = IntArray(a.length()) { a.getInt(it) }.toList()

  @Test
  fun everyHopIsScoredAsInTypeScript() {
    val hops = HashMap<String, JSONArray>()
    val cases = JSONArray(json(File(dir, "forced.json.gz")))
    assertTrue(cases.length() > 500)
    for (i in 0 until cases.length()) {
      val c = cases.getJSONObject(i)
      val file = c.getString("file")
      val h = hops.getOrPut(file) { JSONObject(json(File(dir, "hops/$file"))).getJSONArray("hops") }.getJSONObject(c.getInt("hop"))
      val bytes = Base64.getDecoder().decode(h.getString("lp"))
      val logp = FloatArray(bytes.size) { -(bytes[it].toInt() and 0xff) / 16f }
      val t = h.getInt("T")
      val got = ReciteForced.force(logp, t, c.getString("words").split(' '), c.getInt("startMax"))
      val at = "$file hop ${c.getInt("hop")}"
      assertEquals(at, ints(c.getJSONArray("present")), got.present.toList())
      assertEquals(at, ints(c.getJSONArray("last")), got.last.toList())
      assertEquals(at, c.getDouble("elsewhere"), got.elsewhere, 0.0)
      assertEquals(at, c.getString("letters"), ReciteForced.greedy(logp, t))
    }
  }
}
