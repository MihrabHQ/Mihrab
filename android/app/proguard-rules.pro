# Add project specific ProGuard rules here.
# By default, the flags in this file are appended to flags specified
# in proguard-android.txt.  You can edit the include path and order by
# changing the proguardFiles directive in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# ── React Native ──────────────────────────────────────────────────────────────
# Keep all JS-accessible RN modules and the RN bridge infrastructure.
-keep class com.facebook.react.** { *; }
-keep class com.facebook.hermes.** { *; }
-keep class com.swmansion.reanimated.** { *; }
-dontwarn com.facebook.react.**
-dontwarn com.facebook.hermes.**

# ── App native modules ────────────────────────────────────────────────────────
-keep class com.prayer_times.** { *; }

# ── KotlinAudio, reached by name ──────────────────────────────────────────────
# The react-native-track-player patch (MusicService: `exo()`, `privateOf()`)
# reaches three members KotlinAudio keeps to itself, by reflection: its
# ExoPlayer, for the joins between ayahs cut from one surah file, and its media
# session and connector, which are what Android Auto is handed
# (docs/android-auto-plan.md). R8 renames them otherwise, the lookups find
# nothing, and both fall back in silence: a split second of the surah's opening
# before each ayah, and a car that does not list the app.
# __tests__/carSessionJoint.test.ts holds these names to the patch's.
-keepclassmembers class com.doublesymmetry.kotlinaudio.players.BaseAudioPlayer {
    *** mediaSession;
    *** mediaSessionConnector;
    *** getExoPlayer();
}

# ── notifee ───────────────────────────────────────────────────────────────────
-keep class io.invertase.notifee.** { *; }
-dontwarn io.invertase.notifee.**

# ── react-native-share ────────────────────────────────────────────────────────
-keep class cl.json.** { *; }
-dontwarn cl.json.**

# ── react-native-svg ─────────────────────────────────────────────────────────
-keep class com.horcrux.svg.** { *; }
-dontwarn com.horcrux.svg.**

# ── adhan (pure-JS, no native classes — kept for completeness) ────────────────
# Nothing to keep; adhan runs in the JS bundle via Hermes.

# ── Kotlin / coroutines ───────────────────────────────────────────────────────
-keep class kotlin.** { *; }
-dontwarn kotlin.**
-dontwarn kotlinx.**

# ── Gson / JSON (used by some RN bridges) ────────────────────────────────────
-keepattributes Signature
-keepattributes *Annotation*
-keep class com.google.gson.** { *; }
-dontwarn com.google.gson.**

# ── OkHttp / Okio (networking) ───────────────────────────────────────────────
-dontwarn okhttp3.**
-dontwarn okio.**

# ── General Android safety rules ─────────────────────────────────────────────
# Preserve line numbers in stack traces for crash reporting.
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile

# ── WorkManager / Room (pulled in by Glance widgets) ─────────────────────────
# Room instantiates its generated *_Impl class by reflection; without these
# the app dies at launch in InitializationProvider (WorkDatabase.canonicalName).
-keep class * extends androidx.room.RoomDatabase { <init>(...); }
-keep class androidx.work.impl.WorkDatabase_Impl { *; }
-keep class androidx.work.impl.** { *; }
-dontwarn androidx.work.**
# WorkManager builds these by reflection (Glance runs its sessions on it): an
# input merger, every worker (the constructor WorkManager looks up), and
# Glance's own. Without them a widget placed from a release build never draws:
# "WM-InputMerger: NoSuchMethodException: OverwritingInputMerger.<init>".
-keep class * extends androidx.work.InputMerger { <init>(...); }
-keep class * extends androidx.work.ListenableWorker { <init>(...); }
-keep class androidx.work.OverwritingInputMerger { *; }
-keep class androidx.work.ArrayCreatingInputMerger { *; }
-keep class androidx.glance.session.** { *; }
-keep class androidx.glance.appwidget.** extends androidx.work.ListenableWorker { *; }

# ONNX Runtime (recitation listening, MihrabReciteModule.kt). Its native
# library finds these classes, their fields and constructors by name over
# JNI (OrtException, OnnxTensor, TensorInfo, …), which R8 cannot see; the AAR
# ships no rules of its own.
-keep class ai.onnxruntime.** { *; }
