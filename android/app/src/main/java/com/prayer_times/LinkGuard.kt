package com.prayer_times

import android.content.Context
import android.content.Intent
import java.security.MessageDigest
import java.security.SecureRandom

/**
 * Which mihrab:// links are the app's own (security review, Dec 2026).
 *
 * The scheme is BROWSABLE: any web page and any app can open a link. Most
 * links only choose a page, and a stranger's link may do that. A few ask
 * for something to HAPPEN on arrival — the recitation to start, the page
 * opened as the khatmah's session, the share sheet — and those are the
 * widgets' to ask for, not a web page's: a page somebody merely visited
 * could otherwise start the phone reciting.
 *
 * So the app's own links carry a key nobody else has: a random value made
 * once, kept in the app's private preferences, and put on the intent as an
 * extra by [sign] (never in the address, which other apps can see in
 * recents and logs). [vet] runs before React Native reads the intent: with
 * the key the link is left as it is; without it the acting parameters are
 * taken off and the link opens its page like any other. The extra is
 * removed either way, so the key goes no further.
 */
object LinkGuard {
  private const val PREFS = "mihrab_link_guard"
  private const val EXTRA = "com.prayer_times.link.key"

  /** The parameters that act on arrival. `__tests__/linkParamsAreListed.test.ts` marks the same three. */
  val ACTING = setOf("playFromAyah", "sessionKhatmah", "share")

  private fun key(context: Context): String {
    val prefs = context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    prefs.getString("key", null)?.let { if (it.length == 64) return it }
    val made = ByteArray(32).also { SecureRandom().nextBytes(it) }.joinToString("") { "%02x".format(it) }
    prefs.edit().putString("key", made).commit()
    return made
  }

  /** Mark an intent as the app's own. */
  fun sign(context: Context, intent: Intent): Intent = intent.putExtra(EXTRA, key(context))

  /** Before the link is read: a link that is not the app's own loses what acts. */
  fun vet(context: Context, intent: Intent?) {
    if (intent == null) return
    val given = try { intent.getStringExtra(EXTRA) } catch (t: Throwable) { null }
    try { intent.removeExtra(EXTRA) } catch (t: Throwable) { /* an extras bundle that cannot be read: nothing of ours in it */ }
    val uri = intent.data ?: return
    if (uri.scheme != "mihrab" || !uri.isHierarchical) return
    val own = given != null &&
      MessageDigest.isEqual(given.toByteArray(Charsets.UTF_8), key(context).toByteArray(Charsets.UTF_8))
    if (own) return
    val names = try { uri.queryParameterNames } catch (t: Throwable) { emptySet<String>() }
    if (names.none { it in ACTING }) return
    val kept = uri.buildUpon().clearQuery()
    for (name in names) {
      if (name in ACTING) continue
      for (value in uri.getQueryParameters(name)) kept.appendQueryParameter(name, value)
    }
    intent.data = kept.build()
  }
}
