package com.prayer_times.recite

import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min

/**
 * The expected words scored against the model's letter probabilities: the
 * same pass as src/quran/recite/forced.ts, here so that it does not run on
 * the JavaScript thread. That file (a port of tools/recite-t0/forced.py) is
 * the reference and says what each step is for; every hop of the recorded
 * recitations gives the same answer in both, to the last number
 * (contract-tests, `scripts/contract-test-native.sh`). A change there is made
 * here and in ReciteForced.swift too.
 *
 * Android-free, like ReciteFbank, so that it can be run off a phone.
 */
object ReciteForced {
  const val VOCAB = 31
  private const val BLANK = 0
  private const val BREAK = 30
  private const val LETTERS = "ءابتثجحخدذرزسشصضطظعغفقكلمنهوي"
  private const val NEG = -1e9
  private const val DELTA = 0.5
  private const val SKIP = -4.0
  private const val TAU = 0.1
  private const val SHORT_TAU = 0.5
  private const val RECENT_FRAMES = 60
  private const val F = 0
  private const val B = 1
  private const val L = 2
  private const val R = 3

  /** `present`: word, letters present, word, letters…; `last`: word, frame of its last letter, … */
  class Result(val present: IntArray, val last: IntArray, val elsewhere: Double)

  fun force(logp: FloatArray, t: Int, words: List<String>, startMax: Int): Result {
    if (t == 0 || words.isEmpty()) return Result(IntArray(0), IntArray(0), 0.0)
    // The graph: a filler, then blank-letter pairs, a last blank and a break, for each word.
    val n = words.sumOf { 2 * it.length + 3 }
    val kind = IntArray(n)
    val tok = IntArray(n)
    val word = IntArray(n)
    val letter = IntArray(n)
    val fill = IntArray(words.size)
    val first = IntArray(words.size)
    var at = 0
    fun push(k: Int, token: Int, w: Int, j: Int) {
      kind[at] = k; tok[at] = token; word[at] = w; letter[at] = j; at++
    }
    words.forEachIndexed { k, w ->
      fill[k] = at
      push(F, -1, k, -1)
      first[k] = at
      for (j in w.indices) {
        push(B, BLANK, k, j)
        push(L, LETTERS.indexOf(w[j]).let { if (it < 0) -1 else it + 1 }, k, j)
      }
      push(B, BLANK, k, w.length)
      push(R, BREAK, k, -1)
    }
    val preds = Array(n) { ArrayList<Int>(6) }
    val pens = Array(n) { ArrayList<Double>(6) }
    fun add(to: Int, from: Int, p: Double = 0.0) {
      preds[to].add(from); pens[to].add(p)
    }
    words.forEachIndexed { k, w ->
      val f = fill[k]
      val s = first[k]
      val m = w.length
      val lastL = s + 2 * m - 1
      val lastB = s + 2 * m
      val brk = s + 2 * m + 1
      add(f, f)
      if (k > 0) {
        val ps = first[k - 1]
        val pm = words[k - 1].length
        for (e in intArrayOf(ps + 2 * pm - 1, ps + 2 * pm, ps + 2 * pm + 1)) {
          add(f, e); add(s, e); add(s + 1, e)
        }
        add(f, fill[k - 1], SKIP)
      }
      add(s, f); add(s + 1, f)
      for (j in 0 until m) {
        val b = s + 2 * j
        val l = s + 2 * j + 1
        add(b, b); add(l, l); add(l, b)
        if (j > 0) {
          add(b, l - 2)
          if (w[j] != w[j - 1]) add(l, l - 2)
        }
      }
      add(lastB, lastB); add(lastB, lastL)
      add(brk, brk); add(brk, lastL); add(brk, lastB)
    }
    val width = preds.maxOf { it.size }
    val from = IntArray(n * width)
    val pen = DoubleArray(n * width) { NEG }
    for (i in 0 until n) for (j in preds[i].indices) {
      from[i * width + j] = preds[i][j]
      pen[i * width + j] = pens[i][j]
    }

    val best = FloatArray(t)
    val spoken = BooleanArray(t)
    for (x in 0 until t) {
      var m = Float.NEGATIVE_INFINITY
      var a = 0
      for (v in 0 until VOCAB) if (logp[x * VOCAB + v] > m) { m = logp[x * VOCAB + v]; a = v }
      best[x] = (m.toDouble() - DELTA).toFloat()
      spoken[x] = a != BLANK
    }
    fun em(x: Int, i: Int): Double = (if (kind[i] == F) best[x] else logp[x * VOCAB + max(0, tok[i])]).toDouble()

    var d = DoubleArray(n) { NEG }
    for (k in 0 until min(words.size, startMax + 1)) {
      d[fill[k]] = 0.0; d[first[k]] = 0.0; d[first[k] + 1] = 0.0
    }
    for (i in 0 until n) d[i] += em(0, i)
    val back = IntArray(t * n)
    var next = DoubleArray(n)
    for (x in 1 until t) {
      for (i in 0 until n) {
        var bestC = Double.NEGATIVE_INFINITY
        var bestP = 0
        for (j in i * width until (i + 1) * width) {
          val c = d[from[j]] + pen[j]
          if (c > bestC) { bestC = c; bestP = from[j] }
        }
        back[x * n + i] = bestP
        next[i] = bestC + em(x, i)
      }
      val swap = d; d = next; next = swap
    }
    var s = 0
    for (i in 1 until n) if (d[i] > d[s]) s = i

    // In the order the path meets them, as the Map in forced.ts keeps them.
    val seen = LinkedHashMap<Int, Float>()
    val last = LinkedHashMap<Int, Int>()
    var said = 0
    var other = 0
    for (x in t - 1 downTo 0) {
      val k = word[s]
      if (spoken[x] && x >= t - RECENT_FRAMES) {
        said++
        if (kind[s] == F) other++
      }
      if (kind[s] == L) {
        val p = exp(logp[x * VOCAB + max(0, tok[s])].toDouble()).toFloat()
        val key = k * 1024 + letter[s]
        seen[key] = max(seen[key] ?: 0f, p)
        if (!last.containsKey(k)) last[k] = x
      }
      if (x > 0) s = back[x * n + s]
    }
    val present = LinkedHashMap<Int, Int>()
    for ((key, p) in seen) {
      val k = key / 1024
      if (p.toDouble() >= (if (words[k].length >= 3) TAU else SHORT_TAU)) present[k] = (present[k] ?: 0) + 1
    }
    return Result(flat(present), flat(last), if (said >= 8) other.toDouble() / said else 0.0)
  }

  /** The letters the model writes on its own in a window: argmax, repeats collapsed, blanks and breaks dropped. */
  fun greedy(logp: FloatArray, t: Int): String {
    val out = StringBuilder()
    var prev = -1
    for (x in 0 until t) {
      var m = Float.NEGATIVE_INFINITY
      var a = 0
      for (v in 0 until VOCAB) if (logp[x * VOCAB + v] > m) { m = logp[x * VOCAB + v]; a = v }
      if (a != prev && a != BLANK && a != BREAK) out.append(LETTERS[a - 1])
      prev = a
    }
    return out.toString()
  }

  private fun flat(m: Map<Int, Int>): IntArray {
    val out = IntArray(m.size * 2)
    var i = 0
    for ((k, v) in m) { out[i++] = k; out[i++] = v }
    return out
  }
}
