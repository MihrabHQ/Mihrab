/**
 * Notification action / category identifiers for the adhan + prayer alerts.
 *
 * Kept in a tiny leaf module (no imports) so it can be shared by
 * `prayerNotifications.ts` (which attaches the actions), `adhanSafetyControls.ts`
 * (which registers the iOS category + handles the presses), and
 * `notificationActions.ts` (which reschedules a snooze) WITHOUT creating an
 * import cycle between them.
 */

/** iOS category id carrying the Stop + Snooze actions. */
export const ADHAN_CONTROLS_CATEGORY_ID = 'adhan_controls';
/**
 * The same controls without "Log prayer", for a prayer inside an excused
 * period (T16). iOS fixes a category's buttons once, for every alert that
 * names it, so leaving one out means a second category.
 */
export const ADHAN_CONTROLS_NOLOG_CATEGORY_ID = 'adhan_controls_nolog';
/** Stop the currently-playing adhan (clears the banner, stops in-app audio). */
export const ADHAN_ACTION_STOP = 'adhan_stop';
/** Legacy: disable the adhan sound preference (kept for back-compat). */
export const ADHAN_ACTION_DISABLE = 'adhan_disable';
/** Snooze: re-fire this prayer's alert after N minutes (presets + free-form). */
export const ADHAN_ACTION_SNOOZE = 'adhan_snooze';
/**
 * On the reminder before a prayer (issue #152): this one prayer comes as the
 * plain alert instead of the adhan. Someone in a meeting or on a call sees
 * the reminder and should not have to wait for the adhan to start in order
 * to stop it.
 */
export const ADHAN_ACTION_SKIP = 'adhan_skip';
/** iOS category of a reminder that carries the button above. */
export const PRE_REMINDER_SKIP_CATEGORY_ID = 'pre_reminder_skip';
