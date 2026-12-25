import org.gradle.api.tasks.testing.logging.TestExceptionFormat

// Compiles the app's own contract sources — the same files the Android app
// builds — against Maven's org.json, and runs them over the golden fixtures.
// The contract code touches only org.json and java.util, which is what makes
// a plain JVM an honest stand-in for the device here.
plugins {
  kotlin("jvm") version "2.1.20"
}

repositories {
  mavenCentral()
}

dependencies {
  implementation("org.json:json:20180813")
  testImplementation("junit:junit:4.12")
}

sourceSets {
  main {
    kotlin.srcDir("../../android/app/src/main/java/com/prayer_times/contract")
    // The widget cards' height arithmetic. It is a package of its own for
    // exactly this reason: a Glance composable cannot be run off a device,
    // so the spending is kept Android-free and swept here instead.
    kotlin.srcDir("../../android/app/src/main/java/com/prayer_times/cardfit")
    // The recitation model's features (ReciteFbank): Android-free for the same
    // reason, checked against plain_ort.fbank's output for a fixed signal.
    kotlin.srcDir("../../android/app/src/main/java/com/prayer_times/recite")
    // What a restart does with an alert whose time passed while the phone was
    // off (issue #151): the alerts engine's rule, kept Android-free for this.
    // The calculation methods, as mihrab-methods has them in Kotlin.
    kotlin.srcDir("../../android/app/src/main/java/mihrab/methods")
    java.srcDir("../../android/alerts/src/main/java/app/notifee/core/boot")
  }
}

tasks.test {
  // Declared as an input, not only passed as a path: otherwise Gradle calls
  // the task up to date after the fixtures change and skips it — a stale
  // green that hid a deliberately broken fixture the first time round.
  inputs.file("../fixtures.json")
  systemProperty("contract.fixtures", file("../fixtures.json").absolutePath)
  inputs.file("../../__tests__/fixtures/recite/fbank.json")
  systemProperty("recite.fbank", file("../../__tests__/fixtures/recite/fbank.json").absolutePath)
  inputs.dir("../../__tests__/fixtures/recite")
  systemProperty("recite.dir", file("../../__tests__/fixtures/recite").absolutePath)
  inputs.file("../native-methods/vectors.json")
  inputs.dir("../../src/providers/data")
  systemProperty("app.root", file("../..").absolutePath)
  // contract-tests/native-methods/README.md: every place and day, by name.
  System.getenv("MIHRAB_NATIVE_DAYS")?.let { systemProperty("native.days", it); maxHeapSize = "6g" }
  testLogging {
    events("failed")
    exceptionFormat = TestExceptionFormat.FULL
    showStandardStreams = System.getenv("MIHRAB_NATIVE_DAYS") != null
  }
}
