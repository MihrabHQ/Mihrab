package com.prayer_times

/**
 * The activity the manifest declares. All of it is [MainActivity]; this
 * exists so the component name `.MainActivity` can belong to the default
 * launcher alias (AndroidManifest.xml), which keeps home-screen shortcuts
 * across the update that made the app's icon a choice.
 *
 * Open the app by THIS class — `Intent(ctx, AppActivity::class.java)` —
 * never by MainActivity: that name is an alias, and it is switched off
 * while another icon is chosen.
 */
class AppActivity : MainActivity()
