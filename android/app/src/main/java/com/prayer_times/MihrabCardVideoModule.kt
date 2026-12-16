package com.prayer_times

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.graphics.ColorSpace
import androidx.media3.common.util.Clock
import androidx.media3.common.util.GlUtil
import androidx.media3.datasource.DataSourceBitmapLoader
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.extractor.DefaultExtractorsFactory
import androidx.media3.extractor.amr.AmrExtractor
import androidx.media3.extractor.mp3.Mp3Extractor
import androidx.media3.extractor.ts.AdtsExtractor
import androidx.media3.transformer.DefaultAssetLoaderFactory
import androidx.media3.transformer.DefaultDecoderFactory
import com.google.common.util.concurrent.MoreExecutors
import java.util.concurrent.Executors
import android.os.SystemClock
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.OverlaySettings
import androidx.media3.common.audio.SonicAudioProcessor
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.BitmapOverlay
import androidx.media3.effect.MatrixTransformation
import androidx.media3.effect.OverlayEffect
import androidx.media3.effect.Presentation
import androidx.media3.effect.StaticOverlaySettings
import androidx.media3.effect.TextureOverlay
import androidx.media3.transformer.Composition
import androidx.media3.transformer.DefaultEncoderFactory
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import androidx.media3.transformer.Effects
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.ProgressHolder
import androidx.media3.transformer.Transformer
import androidx.media3.transformer.VideoEncoderSettings
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.google.common.collect.ImmutableList
import com.google.common.collect.ImmutableSet
import com.prayer_times.specs.NativeMihrabCardVideoSpec
import java.io.File
import org.json.JSONObject

/**
 * A card video, made on this device (docs/daily-cards-plan.md §8).
 *
 * WHAT IT IS GIVEN. Pictures the app has already drawn, at the output's
 * size, and recordings already on the device: the background (its blur
 * and scrim baked in, D36), text layers that change at set times, and the
 * ayah MP3s in order. It moves, layers and times them; it draws nothing.
 * The job is `src/daily/video/job.ts`'s `CardVideoJob`, as JSON.
 *
 * WHY MEDIA3 TRANSFORMER. It is the same Media3 release as the reader's
 * player (1.11.1, Apache-2.0, no Google Play Services, so the F-Droid
 * flavour is unchanged), and it encodes with the platform's own MediaCodec
 * on the GPU path: a still image becomes the video sequence, a
 * `MatrixTransformation` gives it the slow drift, an `OverlayEffect` draws
 * the layers, and the recordings are a second, audio-only sequence.
 *
 * ONE AT A TIME, ON THE MAIN LOOPER. Transformer must be used from one
 * thread with a Looper; the main one is what its own samples use, and
 * the encoding itself runs on Transformer's internal threads.
 */
@OptIn(UnstableApi::class)
class MihrabCardVideoModule(reactContext: ReactApplicationContext) :
  NativeMihrabCardVideoSpec(reactContext) {

  override fun getName(): String = NAME

  private val main = Handler(Looper.getMainLooper())
  private var running: Transformer? = null
  private var pending: Promise? = null

  override fun make(job: String, promise: Promise) {
    main.post {
      if (running != null) {
        promise.reject("E_BUSY", "a card video is already being made")
        return@post
      }
      try {
        start(JSONObject(job), promise, safe = false)
      } catch (e: Exception) {
        running = null
        pending = null
        promise.reject("E_JOB", e.message ?: e.toString(), e)
      }
    }
  }

  override fun progress(promise: Promise) {
    main.post {
      val t = running
      if (t == null) {
        promise.resolve(-1.0)
        return@post
      }
      val holder = ProgressHolder()
      val state = t.getProgress(holder)
      promise.resolve(if (state == Transformer.PROGRESS_STATE_AVAILABLE) holder.progress.toDouble() else 0.0)
    }
  }

  override fun cancel() {
    main.post {
      running?.cancel()
      running = null
      pending?.reject("E_CANCELLED", "cancelled")
      pending = null
    }
  }

  /** Each file's length in ms, or -1: JavaScript cannot read an MP3's length (the timeline needs it). */
  override fun durations(paths: String, promise: Promise) {
    Thread {
      val list = org.json.JSONArray(paths)
      val out = Arguments.createArray()
      for (i in 0 until list.length()) {
        val r = MediaMetadataRetriever()
        try {
          r.setDataSource(list.getString(i).removePrefix("file://"))
          out.pushDouble(r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toDoubleOrNull() ?: -1.0)
        } catch (e: Exception) {
          out.pushDouble(-1.0)
        } finally {
          r.release()
        }
      }
      promise.resolve(out)
    }.start()
  }

  /**
   * `safe`: the second attempt, after the first failed to encode. A Pixel 10
   * Pro (Tensor G5, Android 16) failed every card video within 120 ms of
   * starting, as its codecs were configured (2026-12-16), where the
   * emulator encoded the same job. The second attempt asks for nothing the
   * device's encoder might refuse: no portrait encoding (Media3 stores a
   * tall frame as wide with a rotation flag, as phone cameras do) and the
   * encoder's own bitrate.
   */
  private fun start(job: JSONObject, promise: Promise, safe: Boolean) {
    val width = job.getInt("width")
    val height = job.getInt("height")
    val fps = job.optDouble("fps", 30.0).toFloat()
    val durationMs = job.getLong("durationMs")
    val bg = job.getJSONObject("background")
    val from = drift(bg.getJSONObject("from"))
    val to = drift(bg.getJSONObject("to"))
    val durationUs = durationMs * 1000

    // The drift, eased: a scale about the centre and a move, in the
    // normalised device coordinates the effect works in (−1…1 across).
    val move = MatrixTransformation { t ->
      val p = (t.toDouble() / durationUs).coerceIn(0.0, 1.0)
      val e = (0.5 - 0.5 * Math.cos(Math.PI * p)).toFloat()
      val s = from[0] + (to[0] - from[0]) * e
      val x = from[1] + (to[1] - from[1]) * e
      val y = from[2] + (to[2] - from[2]) * e
      Matrix().apply {
        postScale(s, s)
        postTranslate(x * 2f, -y * 2f)
      }
    }

    val overlays = ArrayList<TextureOverlay>()
    val layers = job.optJSONArray("layers")
    if (layers != null) {
      for (i in 0 until layers.length()) {
        overlays.add(Layer(layers.getJSONArray(i), width, height))
      }
    }

    val videoEffects = ArrayList<androidx.media3.common.Effect>()
    // The background fills the frame (cropped to it), then drifts; the
    // text is drawn after, so it stays still.
    videoEffects.add(Presentation.createForWidthAndHeight(width, height, Presentation.LAYOUT_SCALE_TO_FIT_WITH_CROP))
    videoEffects.add(move)
    if (overlays.isNotEmpty()) videoEffects.add(OverlayEffect(ImmutableList.copyOf(overlays)))

    val image = MediaItem.Builder()
      .setUri(Uri.fromFile(File(bg.getString("path").removePrefix("file://"))))
      .setImageDurationMs(durationMs)
      .build()
    val picture = EditedMediaItem.Builder(image)
      .setFrameRate(fps.toInt())
      .setEffects(Effects(ImmutableList.of(), videoEffects))
      .build()

    val sequences = ArrayList<EditedMediaItemSequence>()
    sequences.add(EditedMediaItemSequence.Builder(ImmutableList.of(picture)).build())

    val audio = job.optJSONArray("audio")
    if (audio != null && audio.length() > 0) {
      val clips = ArrayList<EditedMediaItem>()
      for (i in 0 until audio.length()) {
        val f = File(audio.getString(i).removePrefix("file://"))
        // The recordings are often 22.05 kHz; the shared file is 44.1 kHz,
        // which is what the apps it goes to expect.
        val resample = SonicAudioProcessor().apply { setOutputSampleRateHz(44100) }
        clips.add(
          EditedMediaItem.Builder(MediaItem.fromUri(Uri.fromFile(f)))
            .setRemoveVideo(true)
            .setEffects(Effects(ImmutableList.of<androidx.media3.common.audio.AudioProcessor>(resample), ImmutableList.of()))
            .build(),
        )
      }
      // The opening breath (§8.1): the recitation starts after a silence.
      val gapUs = job.optLong("audioStartMs", 0L) * 1000
      sequences.add(
        if (gapUs > 0) {
          EditedMediaItemSequence.Builder(ImmutableSet.of(C.TRACK_TYPE_AUDIO)).addGap(gapUs).addItems(clips).build()
        } else {
          EditedMediaItemSequence.Builder(clips).build()
        },
      )
    }

    val composition = Composition.Builder(sequences).build()
    val outDir = File(reactApplicationContext.cacheDir, "card-video").apply { mkdirs() }
    val name = job.optString("name", "card.mp4").replace(Regex("[^A-Za-z0-9._-]"), "")
    val out = File(outDir, if (name.endsWith(".mp4")) name else "$name.mp4")
    if (out.exists()) out.delete()

    val began = SystemClock.elapsedRealtime()
    val transformer = Transformer.Builder(reactApplicationContext)
      .setLooper(Looper.getMainLooper())
      .setVideoMimeType(MimeTypes.VIDEO_H264)
      .setAudioMimeType(MimeTypes.AUDIO_AAC)
      // A 9:16 card is stored as 1080×1920, not as 1920×1080 with a
      // rotation flag (Media3's default), which not every app it is shared
      // to reads.
      .setPortraitEncodingEnabled(!safe)
      // A card is mostly still pictures: 4 Mbps keeps the text sharp, and a
      // 30-second video about 15 MB rather than the default's 35 (seen on
      // the first run), which messaging apps refuse or recompress.
      .setAssetLoaderFactory(assetLoaders())
      .setEncoderFactory(
        if (safe) {
          DefaultEncoderFactory.Builder(reactApplicationContext).setEnableFallback(true).build()
        } else {
          DefaultEncoderFactory.Builder(reactApplicationContext)
            .setRequestedVideoEncoderSettings(VideoEncoderSettings.Builder().setBitrate(VIDEO_BITRATE).build())
            .setEnableFallback(true)
            .build()
        },
      )
      .addListener(object : Transformer.Listener {
        override fun onCompleted(composition: Composition, exportResult: ExportResult) {
          running = null
          pending = null
          promise.resolve(Arguments.createMap().apply {
            putString("path", out.absolutePath)
            putDouble("durationMs", exportResult.durationMs.toDouble())
            putDouble("elapsedMs", (SystemClock.elapsedRealtime() - began).toDouble())
            putDouble("bytes", out.length().toDouble())
          })
        }

        override fun onError(composition: Composition, exportResult: ExportResult, exportException: ExportException) {
          // Logged in full: the reason is otherwise only in a promise the
          // screen turns into "could not make the video".
          Log.e(TAG, "export failed (${exportException.errorCodeName}, safe=$safe): ${exportException.message}", exportException)
          running = null
          if (!safe && pending === promise) {
            // Once more, asking the encoder for less (see `start`).
            main.post {
              try {
                start(job, promise, safe = true)
              } catch (e: Exception) {
                pending = null
                promise.reject("E_JOB", e.message ?: e.toString(), e)
              }
            }
            return
          }
          pending = null
          promise.reject("E_EXPORT", "${exportException.errorCodeName}: ${exportException.message ?: ""}", exportException)
        }
      })
      .build()
    running = transformer
    pending = promise
    transformer.start(composition, out.absolutePath)
  }

  /**
   * Media3's own asset loading, but with MP3s read as seekable at a constant
   * bitrate. An MP3 with no Xing or VBRI header is otherwise unseekable, and
   * ExoPlayer corrects an unseekable file's duration once it has read to the
   * end, which Transformer refuses ("Unexpected duration change: old=10909333,
   * new=10866666", a Pixel 10 Pro's 17:35, 2026-12-16): the recitation files
   * already on a phone include such MP3s, freshly fetched ones did not.
   * Everything else is Media3's default (ExoPlayerAssetLoader's extractors,
   * DefaultAssetLoaderFactory's bitmap loader).
   */
  private fun assetLoaders(): DefaultAssetLoaderFactory {
    val context = reactApplicationContext
    val extractors = DefaultExtractorsFactory()
      .setAdtsExtractorFlags(AdtsExtractor.FLAG_ENABLE_CONSTANT_BITRATE_SEEKING)
      .setAmrExtractorFlags(AmrExtractor.FLAG_ENABLE_CONSTANT_BITRATE_SEEKING)
      .setMp3ExtractorFlags(Mp3Extractor.FLAG_ENABLE_CONSTANT_BITRATE_SEEKING)
    val sources = DefaultMediaSourceFactory(context, extractors).setEnableClippingInMediaPeriod(true)
    val options = BitmapFactory.Options().apply { inPreferredColorSpace = ColorSpace.get(ColorSpace.Named.SRGB) }
    val bitmaps = DataSourceBitmapLoader.Builder(context)
      .setExecutorService(MoreExecutors.listeningDecorator(Executors.newSingleThreadExecutor()))
      .setBitmapFactoryOptions(options)
      .setMaximumOutputDimension(GlUtil.MAX_BITMAP_DECODING_SIZE)
      .build()
    return DefaultAssetLoaderFactory(context, DefaultDecoderFactory.Builder(context).build(), Clock.DEFAULT, sources, bitmaps)
  }

  private fun drift(o: JSONObject): FloatArray =
    floatArrayOf(o.optDouble("scale", 1.0).toFloat(), o.optDouble("x", 0.0).toFloat(), o.optDouble("y", 0.0).toFloat())

  /**
   * One layer: at each frame, the picture whose time it is, at its place,
   * or nothing. A picture is decoded the first time it is needed and the
   * same Bitmap is returned while it shows, so the texture is uploaded
   * once per change, not once per frame.
   */
  @OptIn(UnstableApi::class)
  private class Layer(spec: org.json.JSONArray, private val width: Int, private val height: Int) : BitmapOverlay() {
    private class Item(val path: String, val startUs: Long, val endUs: Long, val x: Float, val y: Float, val fadeInUs: Long, val fadeOutUs: Long) {
      /** 1 while shown, ramping over the fades (the cross-fade between screens, §8.1). */
      fun alpha(t: Long): Float {
        var a = 1f
        if (fadeInUs > 0 && t < startUs + fadeInUs) a = minOf(a, (t - startUs).toFloat() / fadeInUs)
        if (fadeOutUs > 0 && t > endUs - fadeOutUs) a = minOf(a, (endUs - t).toFloat() / fadeOutUs)
        return a.coerceIn(0f, 1f)
      }
    }

    private val items = (0 until spec.length()).map {
      val p = spec.getJSONObject(it)
      Item(
        p.getString("path").removePrefix("file://"),
        p.getLong("startMs") * 1000,
        p.getLong("endMs") * 1000,
        p.optDouble("x", 0.0).toFloat(),
        p.optDouble("y", 0.0).toFloat(),
        p.optLong("fadeInMs", 0L) * 1000,
        p.optLong("fadeOutMs", 0L) * 1000,
      )
    }
    private val decoded = HashMap<Int, Bitmap>()
    private val empty: Bitmap = Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888)
    private var shown = -1

    private fun at(t: Long): Int = items.indexOfFirst { t >= it.startUs && t < it.endUs }

    override fun getBitmap(presentationTimeUs: Long): Bitmap {
      val i = at(presentationTimeUs)
      if (i != shown) {
        // Only the picture on show is kept: a long passage's screens are not all held at once.
        decoded.keys.filter { it != i }.forEach { decoded.remove(it)?.recycle() }
        shown = i
      }
      if (i < 0) return empty
      return decoded.getOrPut(i) { BitmapFactory.decodeFile(items[i].path) ?: empty }
    }

    override fun getOverlaySettings(presentationTimeUs: Long): OverlaySettings {
      val i = at(presentationTimeUs)
      if (i < 0) return StaticOverlaySettings.Builder().build()
      val it = items[i]
      // The picture's top-left corner on the frame's point (x, y), in pixels.
      return StaticOverlaySettings.Builder()
        .setOverlayFrameAnchor(-1f, 1f)
        .setBackgroundFrameAnchor(2f * it.x / width - 1f, 1f - 2f * it.y / height)
        .setAlphaScale(it.alpha(presentationTimeUs))
        .build()
    }
  }

  companion object {
    const val NAME = "MihrabCardVideo"
    private const val TAG = "MihrabCardVideo"
    /** Bits per second; the same as `MihrabCardVideo.mm`. */
    const val VIDEO_BITRATE = 4_000_000
  }
}
