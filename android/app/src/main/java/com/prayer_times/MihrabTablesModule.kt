package com.prayer_times

import com.facebook.react.bridge.ReactApplicationContext
import com.prayer_times.specs.NativeMihrabTablesSpec
import java.io.FileNotFoundException

/** A table's file from the app's assets (`copyTables` in build.gradle), as text; src/native/Tables.ts. */
class MihrabTablesModule(private val reactContext: ReactApplicationContext) : NativeMihrabTablesSpec(reactContext) {
  override fun getName(): String = NAME

  override fun read(name: String): String? = try {
    reactContext.assets.open("tables/$name.json").use { String(it.readBytes(), Charsets.UTF_8) }
  } catch (_: FileNotFoundException) {
    null
  }

  companion object {
    const val NAME = "MihrabTables"
  }
}
