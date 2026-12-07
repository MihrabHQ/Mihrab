package com.prayer_times.recite

import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.ln
import kotlin.math.max
import kotlin.math.pow
import kotlin.math.sin

/**
 * The recitation model's features: 80 Kaldi-style log mel filter banks every
 * 10 ms (docs/quran-recite-build.md §3.5). A port of `fbank` in
 * tools/recite-t0/plain_ort.py, the model card's recipe: 25 ms frames with
 * reflected edges, the DC removed per frame, pre-emphasis 0.97, a Povey
 * window, a 512-point FFT, mel banks from 20 Hz to 7.6 kHz, the log floored
 * at float32's epsilon.
 *
 * Android-free on purpose: contract-tests/kotlin runs it on the JVM against
 * __tests__/fixtures/recite/fbank.json, made by export_fbank.py.
 */
object ReciteFbank {
  const val SAMPLE_RATE = 16000
  const val SHIFT = 160
  const val LENGTH = 400
  const val FFT = 512
  const val BINS = 80
  private const val PREEMPH = 0.97f
  private val EPS = Math.ulp(1.0f) // numpy's float32 eps

  private fun mel(f: Double) = 1127.0 * ln(1.0 + f / 700.0)

  /** BINS × FFT/2, row-major. */
  val banks: FloatArray by lazy {
    val bins = FFT / 2
    val width = SAMPLE_RATE.toDouble() / FFT
    val lo = mel(20.0)
    val hi = mel(SAMPLE_RATE / 2.0 - 400.0)
    val delta = (hi - lo) / (BINS + 1)
    val out = FloatArray(BINS * bins)
    for (b in 0 until BINS) {
      val left = lo + b * delta
      val center = lo + (b + 1) * delta
      val right = lo + (b + 2) * delta
      for (i in 0 until bins) {
        val m = mel(width * i)
        if (m > left && m < right) {
          out[b * bins + i] = (if (m <= center) (m - left) / (center - left) else (right - m) / (right - center)).toFloat()
        }
      }
    }
    out
  }

  private val window: FloatArray by lazy {
    FloatArray(LENGTH) { i -> (0.5 - 0.5 * cos(2 * PI * i / (LENGTH - 1))).pow(0.85).toFloat() }
  }

  /** Twiddles and bit reversal for the 512-point FFT. */
  private val cosT = DoubleArray(FFT / 2) { cos(2 * PI * it / FFT) }
  private val sinT = DoubleArray(FFT / 2) { -sin(2 * PI * it / FFT) }
  private val rev = IntArray(FFT).also { r ->
    for (i in 0 until FFT) {
      var x = i
      var y = 0
      repeat(9) { y = (y shl 1) or (x and 1); x = x shr 1 }
      r[i] = y
    }
  }

  /** Frames of a wave of n samples. */
  fun frameCount(n: Int): Int = (n + SHIFT / 2) / SHIFT

  /** Features of `wave[0 until n]`: frameCount(n) × BINS, row-major. */
  fun compute(wave: FloatArray, n: Int = wave.size): FloatArray {
    val t = frameCount(n)
    val out = FloatArray(t * BINS)
    if (n == 0) return out
    val fr = FloatArray(LENGTH)
    val re = DoubleArray(FFT)
    val im = DoubleArray(FFT)
    val bins = FFT / 2
    val power = FloatArray(bins)
    val banks = banks
    val window = window
    for (f in 0 until t) {
      // The frame, reflected at both edges (numpy's index arithmetic, exactly).
      var sum = 0.0
      for (j in 0 until LENGTH) {
        var idx = f * SHIFT + SHIFT / 2 - LENGTH / 2 + j
        if (idx < 0) idx = -idx - 1
        if (idx >= n) idx = 2 * n - 1 - idx
        idx = idx.coerceIn(0, n - 1)
        fr[j] = wave[idx]
        sum += fr[j]
      }
      val mean = (sum / LENGTH).toFloat()
      for (j in 0 until LENGTH) fr[j] -= mean
      // Pre-emphasis, last to first so each sample still sees its original neighbour.
      for (j in LENGTH - 1 downTo 1) fr[j] = fr[j] - PREEMPH * fr[j - 1]
      fr[0] = fr[0] * (1 - PREEMPH)
      for (j in 0 until FFT) {
        re[rev[j]] = if (j < LENGTH) (fr[j] * window[j]).toDouble() else 0.0
        im[rev[j]] = 0.0
      }
      var size = 2
      while (size <= FFT) {
        val half = size / 2
        val step = FFT / size
        var start = 0
        while (start < FFT) {
          for (k in 0 until half) {
            val c = cosT[k * step]
            val s = sinT[k * step]
            val a = start + k
            val b = a + half
            val tr = re[b] * c - im[b] * s
            val ti = re[b] * s + im[b] * c
            re[b] = re[a] - tr
            im[b] = im[a] - ti
            re[a] += tr
            im[a] += ti
          }
          start += size
        }
        size *= 2
      }
      for (k in 0 until bins) power[k] = (re[k] * re[k] + im[k] * im[k]).toFloat()
      for (b in 0 until BINS) {
        var e = 0.0f
        val row = b * bins
        for (k in 0 until bins) e += power[k] * banks[row + k]
        out[f * BINS + b] = ln(max(e, EPS).toDouble()).toFloat()
      }
    }
    return out
  }

  /** Loudness (RMS) of each 100 ms of `wave[from until to]`, for the session's speech check. */
  fun loudness(wave: FloatArray, from: Int, to: Int): DoubleArray {
    val step = SAMPLE_RATE / 10
    val count = (to - from) / step
    return DoubleArray(count) { i ->
      var s = 0.0
      val a = from + i * step
      for (j in a until a + step) s += wave[j].toDouble() * wave[j]
      kotlin.math.sqrt(s / step)
    }
  }
}
