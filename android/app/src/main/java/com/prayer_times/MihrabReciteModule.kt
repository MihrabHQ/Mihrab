package com.prayer_times

import ai.onnxruntime.OnnxTensor
import ai.onnxruntime.OrtEnvironment
import ai.onnxruntime.OrtSession
import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.MediaRecorder
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.SystemClock
import android.util.Base64
import android.util.Log
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.prayer_times.recite.ReciteFbank
import com.prayer_times.recite.ReciteForced
import com.prayer_times.specs.NativeMihrabReciteSpec
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer
import java.nio.LongBuffer
import java.io.DataInputStream
import java.io.File
import java.util.Random

/**
 * The microphone and the recitation model (docs/quran-recite-build.md §3.5).
 *
 * A thread reads the microphone (VOICE_RECOGNITION: the platform's own
 * processing for speech, 16 kHz mono float) into a five-second ring. Every
 * hop another thread takes the ring's last WINDOW, computes the features
 * (ReciteFbank), runs the model and emits the log-probabilities with the
 * window's loudness per 100 ms. In per-pause mode it runs only after half a
 * second quieter than a tenth of the loud reference, so a slow phone scores
 * each phrase once instead of falling behind.
 *
 * Nothing of the audio leaves the ring: no file, no log. Losing the audio
 * focus (a call, another app recording) stops it and says why.
 */
class MihrabReciteModule(private val reactContext: ReactApplicationContext) :
  NativeMihrabReciteSpec(reactContext) {

  override fun getName(): String = NAME

  /**
   * ONNX Runtime carries Microsoft's 1DS telemetry on Android. It cannot send
   * from here (its HTTP client is never set up), and it is switched off
   * anyway, before the first session: no telemetry, ever (AGENTS.md).
   */
  private val env: OrtEnvironment by lazy {
    OrtEnvironment.getEnvironment().also { it.setTelemetry(false) }
  }
  @Volatile private var session: OrtSession? = null

  private val ring = FloatArray(SR * RING_S)
  @Volatile private var written = 0L // samples ever written
  private val lock = Any()

  /** What JavaScript is looking for (`lookFor`), as one value: read by the hop's thread. */
  private class Look(val words: String, val startMax: Int)
  @Volatile private var look: Look? = null

  @Volatile private var running = false
  private var record: AudioRecord? = null
  private var reader: Thread? = null
  private var hopThread: HandlerThread? = null
  private var hopHandler: Handler? = null
  private var focus: AudioFocusRequest? = null
  private var lastScored = 0L
  private var zeroSince = -1L
  private var reference = 0.02

  private fun emit(event: String, body: com.facebook.react.bridge.WritableMap) {
    reactContext.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java).emit(event, body)
  }

  override fun permission(promise: Promise) {
    val ok = ContextCompat.checkSelfPermission(reactContext, Manifest.permission.RECORD_AUDIO) ==
      PackageManager.PERMISSION_GRANTED
    promise.resolve(if (ok) "granted" else "denied")
  }

  override fun load(dir: String, promise: Promise) {
    Thread {
      try {
        if (session == null) {
          val opts = OrtSession.SessionOptions().apply {
            setIntraOpNumThreads(2)
            addConfigEntry("session.intra_op.allow_spinning", "0")
          }
          session = env.createSession("$dir/model.int8.onnx", opts)
        }
        promise.resolve(VOCAB.toDouble())
      } catch (e: Throwable) {
        promise.reject("load-failed", "load-failed:${e.javaClass.simpleName}")
      }
    }.start()
  }

  override fun unload() {
    stopNow()
    synchronized(lock) {
      session?.close()
      session = null
    }
  }

  /** Log-probabilities of `wave[0 until n]`: T × VOCAB, and T. */
  private fun score(wave: FloatArray, n: Int): Pair<FloatArray, Int>? {
    val s = session ?: return null
    val feats = ReciteFbank.compute(wave, n)
    val frames = feats.size / ReciteFbank.BINS
    if (frames == 0) return null
    OnnxTensor.createTensor(env, FloatBuffer.wrap(feats), longArrayOf(1, frames.toLong(), ReciteFbank.BINS.toLong())).use { x ->
      OnnxTensor.createTensor(env, LongBuffer.wrap(longArrayOf(frames.toLong())), longArrayOf(1)).use { lens ->
        s.run(mapOf("x" to x, "x_lens" to lens)).use { out ->
          val lp = out[0] as OnnxTensor
          val ln = (out[1] as OnnxTensor).longBuffer.get(0).toInt()
          val buf = lp.floatBuffer
          val t = minOf(ln, buf.remaining() / VOCAB)
          val arr = FloatArray(t * VOCAB)
          buf.get(arr, 0, arr.size)
          return arr to t
        }
      }
    }
  }

  override fun benchmark(promise: Promise) {
    Thread {
      try {
        val wave = FloatArray(SR * 2).also { a -> val r = Random(1); for (i in a.indices) a[i] = (r.nextGaussian() * 0.05).toFloat() }
        val times = DoubleArray(3) {
          val t0 = SystemClock.elapsedRealtimeNanos()
          score(wave, wave.size) ?: throw IllegalStateException("not-loaded")
          (SystemClock.elapsedRealtimeNanos() - t0) / 1e9
        }
        times.sort()
        promise.resolve(times[1])
      } catch (e: Throwable) {
        promise.reject("benchmark-failed", e.message ?: "benchmark-failed")
      }
    }.start()
  }

  override fun start(hopMs: Double, perPause: Boolean, promise: Promise) {
    if (running) return promise.reject("busy", "busy")
    if (session == null) return promise.reject("not-loaded", "not-loaded")
    if (ContextCompat.checkSelfPermission(reactContext, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
      return promise.reject("no-permission", "no-permission")
    }
    val am = reactContext.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    val req = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
      .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANT).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
      .setOnAudioFocusChangeListener { change ->
        if (change == AudioManager.AUDIOFOCUS_LOSS || change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) {
          interrupted(if (am.mode == AudioManager.MODE_IN_CALL || am.mode == AudioManager.MODE_IN_COMMUNICATION) "call" else "focus-lost")
        }
      }
      .build()
    if (am.requestAudioFocus(req) != AudioManager.AUDIOFOCUS_REQUEST_GRANTED) return promise.reject("busy", "busy")
    focus = req
    val rec = microphone() ?: run {
      am.abandonAudioFocusRequest(req)
      return promise.reject("no-input", "no-input")
    }
    try {
      rec.startRecording()
    } catch (e: Throwable) {
      rec.release()
      am.abandonAudioFocusRequest(req)
      return promise.reject("busy", "busy")
    }
    if (rec.recordingState != AudioRecord.RECORDSTATE_RECORDING) {
      rec.release()
      am.abandonAudioFocusRequest(req)
      return promise.reject("busy", "busy")
    }
    // How often this phone scores the window (a number, nothing of the audio).
    Log.i(NAME, "listening: a window every ${hopMs.toLong()} ms" + if (perPause) ", per pause" else "")
    record = rec
    written = 0
    lastScored = 0
    zeroSince = -1
    running = true
    reader = Thread({ readLoop(rec) }, "MihrabReciteMic").also { it.start() }
    hopThread = HandlerThread("MihrabReciteHop").also { it.start() }
    hopHandler = Handler(hopThread!!.looper).also { h -> h.postDelayed({ hop(h, hopMs.toLong(), perPause) }, hopMs.toLong()) }
    promise.resolve(null)
  }

  /**
   * The microphone, in floats where the phone gives them and in 16-bit
   * samples where it does not: a Pixel 2 refuses to open one in floats
   * ("unsupported AUDIO FORMAT"), and nothing was heard there. 16-bit is the
   * one format every phone must have.
   */
  private fun microphone(): AudioRecord? {
    for (format in intArrayOf(AudioFormat.ENCODING_PCM_FLOAT, AudioFormat.ENCODING_PCM_16BIT)) {
      val sample = if (format == AudioFormat.ENCODING_PCM_FLOAT) 4 else 2
      val rec = try {
        val minBuf = AudioRecord.getMinBufferSize(SR, AudioFormat.CHANNEL_IN_MONO, format)
        AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, SR, AudioFormat.CHANNEL_IN_MONO, format, maxOf(minBuf, SR / 5 * sample))
      } catch (e: Throwable) {
        continue
      }
      if (rec.state == AudioRecord.STATE_INITIALIZED) return rec
      rec.release()
    }
    return null
  }

  private fun readLoop(rec: AudioRecord) {
    val chunk = FloatArray(SR / 50) // 20 ms
    val shorts = if (rec.audioFormat == AudioFormat.ENCODING_PCM_16BIT) ShortArray(chunk.size) else null
    var sinceLevel = 0
    var levelSum = 0.0
    val feed = debugFeed()
    val hiss = Random(7)
    while (running) {
      val n = if (shorts == null) rec.read(chunk, 0, chunk.size, AudioRecord.READ_BLOCKING)
      else rec.read(shorts, 0, shorts.size, AudioRecord.READ_BLOCKING).also { got ->
        for (i in 0 until got) chunk[i] = shorts[i] / 32768f
      }
      if (n <= 0) {
        if (n == AudioRecord.ERROR_DEAD_OBJECT) interrupted("system")
        continue
      }
      // Debug builds only: the microphone's samples replaced by a file's,
      // at the microphone's own pace (see debugFeed).
      if (feed != null) {
        // After the file, a room's faint hiss rather than digital zero: a
        // real microphone never gives exact zeros, and they read as "no
        // sound is coming from the microphone".
        for (i in 0 until n) chunk[i] = try { java.lang.Float.intBitsToFloat(Integer.reverseBytes(feed.readInt())) } catch (_: Throwable) { (hiss.nextFloat() - 0.5f) * 4e-4f }
      }
      var allZero = true
      synchronized(lock) {
        for (i in 0 until n) {
          ring[((written + i) % ring.size).toInt()] = chunk[i]
          levelSum += chunk[i].toDouble() * chunk[i]
          if (chunk[i] != 0f) allZero = false
        }
        written += n
      }
      sinceLevel += n
      if (sinceLevel >= SR / 10) {
        val rms = Math.sqrt(levelSum / sinceLevel)
        emit("reciteLevel", Arguments.createMap().apply { putDouble("level", minOf(1.0, rms / maxOf(reference, 1e-4))) })
        sinceLevel = 0
        levelSum = 0.0
      }
      val now = SystemClock.elapsedRealtime()
      if (allZero) {
        if (zeroSince < 0) zeroSince = now
        else if (now - zeroSince > 10_000) {
          emit("reciteSilentInput", Arguments.createMap())
          zeroSince = now
        }
      } else zeroSince = -1
    }
  }

  /**
   * DEBUG BUILDS ONLY: a recitation to listen to in place of the microphone.
   *
   * An emulator has no voice in front of it, so nothing past "Finding your
   * place" could be tried on one — following, the page from memory, a
   * Hifz review. A file of raw 16 kHz mono float32 samples (little-endian)
   * at `<external files>/recite-feed.f32` is read instead of what the
   * microphone hears, 20 ms at a time as the microphone delivers them, then
   * silence once it runs out. Each session starts it from the beginning.
   * `adb push feed.f32 /sdcard/Android/data/com.prayer_times.debug/files/`.
   * A release build never looks for the file.
   */
  private fun debugFeed(): DataInputStream? {
    if (!BuildConfig.DEBUG) return null
    val f = File(reactContext.getExternalFilesDir(null), "recite-feed.f32")
    if (!f.isFile) return null
    Log.d(NAME, "debug feed: ${f.length() / 4 / SR} s")
    return DataInputStream(f.inputStream().buffered())
  }

  private fun hop(h: Handler, hopMs: Long, perPause: Boolean) {
    if (!running) return
    val t0 = SystemClock.elapsedRealtime()
    try {
      val total = written
      val n = minOf(total, (SR * WINDOW_S).toLong()).toInt()
      if (n >= SR / 2 && total > lastScored) {
        val wave = FloatArray(n)
        synchronized(lock) {
          for (i in 0 until n) wave[i] = ring[((total - n + i) % ring.size).toInt()]
        }
        val loud = ReciteFbank.loudness(wave, n % (SR / 10), n)
        val top = loud.sortedArray().let { if (it.isEmpty()) 0.0 else it[(0.95 * (it.size - 1)).toInt()] }
        reference = maxOf(reference * 0.98, top, 0.02)
        val quietTail = loud.size >= 5 && loud.takeLast(5).all { it < 0.1 * reference }
        if (!perPause || quietTail) {
          score(wave, n)?.let { (lp, t) ->
            val bytes = ByteBuffer.allocate(lp.size * 4).order(ByteOrder.LITTLE_ENDIAN)
            bytes.asFloatBuffer().put(lp)
            val speech = Arguments.createArray().apply { loud.forEach { pushDouble(it) } }
            emit("reciteWindow", Arguments.createMap().apply {
              putString("logp", Base64.encodeToString(bytes.array(), Base64.NO_WRAP))
              putInt("T", t)
              putArray("speech", speech)
              look?.let { l -> putMap("matched", match(lp, t, l)) }
            })
            lastScored = total
          }
        }
      }
    } catch (e: Throwable) {
      Log.w(NAME, "hop failed: ${e.javaClass.simpleName}")
    }
    val spent = SystemClock.elapsedRealtime() - t0
    if (BuildConfig.DEBUG) Log.d(NAME, "hop: samples=$written scored=$lastScored ms=$spent")
    if (running) h.postDelayed({ hop(h, hopMs, perPause) }, maxOf(10L, hopMs - spent))
  }

  /** The window against the words looked for: what forced.ts would answer, worked out here. */
  private fun match(lp: FloatArray, t: Int, l: Look) = Arguments.createMap().apply {
    val r = ReciteForced.force(lp, t, l.words.split(' '), l.startMax)
    putString("words", l.words)
    putInt("startMax", l.startMax)
    putArray("present", Arguments.createArray().apply { r.present.forEach { pushInt(it) } })
    putArray("last", Arguments.createArray().apply { r.last.forEach { pushInt(it) } })
    putDouble("elsewhere", r.elsewhere)
    putString("letters", ReciteForced.greedy(lp, t))
  }

  override fun lookFor(words: String, startMax: Double) {
    look = if (words.isEmpty()) null else Look(words, startMax.toInt())
  }

  private fun interrupted(reason: String) {
    if (!running) return
    stopNow()
    emit("reciteInterrupted", Arguments.createMap().apply { putString("reason", reason) })
  }

  private fun stopNow() {
    running = false
    look = null
    hopHandler?.removeCallbacksAndMessages(null)
    hopThread?.quitSafely()
    hopThread = null
    hopHandler = null
    try { record?.stop() } catch (_: Throwable) {}
    record?.release()
    record = null
    reader = null
    focus?.let { (reactContext.getSystemService(Context.AUDIO_SERVICE) as AudioManager).abandonAudioFocusRequest(it) }
    focus = null
    synchronized(lock) { ring.fill(0f) }
  }

  override fun stop() = stopNow()

  override fun addListener(eventName: String) = Unit

  override fun removeListeners(count: Double) = Unit

  override fun invalidate() {
    unload()
    super.invalidate()
  }

  companion object {
    const val NAME = "MihrabRecite"
    const val SR = ReciteFbank.SAMPLE_RATE
    const val RING_S = 6
    const val WINDOW_S = 5.0
    const val VOCAB = 31
  }
}
