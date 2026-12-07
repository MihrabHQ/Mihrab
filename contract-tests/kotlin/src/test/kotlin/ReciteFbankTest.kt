import com.prayer_times.recite.ReciteFbank
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.Base64

/**
 * The recitation model's features on the phone must be the features it was
 * trained and measured on: tools/recite-t0/plain_ort.py's `fbank`. The
 * fixture is that function's output for a made-up 1.3 s signal
 * (export_fbank.py); every value must agree to a thousandth of a log unit.
 */
class ReciteFbankTest {
  private fun floats(b64: String): FloatArray {
    val buf = ByteBuffer.wrap(Base64.getDecoder().decode(b64)).order(ByteOrder.LITTLE_ENDIAN)
    return FloatArray(buf.remaining() / 4) { buf.float }
  }

  @Test
  fun matchesThePython() {
    val fx = JSONObject(File(System.getProperty("recite.fbank")).readText())
    val wave = floats(fx.getString("wave"))
    val want = floats(fx.getString("feats"))
    assertEquals(fx.getInt("samples"), wave.size)
    assertEquals(fx.getInt("frames"), ReciteFbank.frameCount(wave.size))
    val got = ReciteFbank.compute(wave)
    assertEquals(want.size, got.size)
    var worst = 0.0
    for (i in want.indices) worst = maxOf(worst, Math.abs((want[i] - got[i]).toDouble()))
    assertTrue("largest difference $worst", worst < 1e-3)
  }

  @Test
  fun loudnessIsPerTenthOfASecond() {
    val wave = FloatArray(16000) { if (it < 8000) 0.5f else 0f }
    val l = ReciteFbank.loudness(wave, 0, 16000)
    assertEquals(10, l.size)
    assertEquals(0.5, l[0], 1e-9)
    assertEquals(0.0, l[9], 1e-9)
  }
}
