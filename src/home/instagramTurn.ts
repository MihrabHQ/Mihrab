/**
 * Who is told that Mihrab is on Instagram, when, and in which words.
 *
 * It is told once per device, and it takes its turn behind the home
 * screen's other one-time sheets (HomeFeaturesOffer, then SkyThemeOffer):
 * one sheet a launch and three days between any two (offerGap), and this
 * one last, because the other two are about
 * the app and this is about somewhere else.
 *
 * Three people open the home screen:
 *
 * - **Somebody who has already answered the alerts offer and the Sky
 *   offer.** They were asked, they answered, and nothing here asks them
 *   again. They get a short sheet of its own: the news, a way to open
 *   Instagram, and "Not now".
 * - **Somebody who was here before but has not been shown the alerts
 *   offer yet.** They are about to get that sheet anyway. The news rides
 *   at the foot of it as one line, and that counts as telling them: no
 *   second sheet on a later launch for the same person.
 * - **Somebody new.** The walkthrough writes `INSTAGRAM_NEW_SINCE_KEY`
 *   when it finishes. "Mihrab is now on Instagram" is news only to a
 *   person who knew Mihrab before; to a new one it is an invitation, and
 *   an invitation in the first days reads as an app that wants something.
 *   They are asked after a week of use, in different words, and never as
 *   a line in the alerts offer.
 *
 * "Not now" is an answer, not a snooze. The account stays one tap away
 * in Settings → About → Help Mihrab, and at the foot of About.
 */

/** Told once per device, by the sheet or by the line in the alerts offer. */
export const INSTAGRAM_TOLD_KEY = 'mihrab.instagramOffer.v1';
/** When the walkthrough finished (ms), on an install new enough to have this. */
export const INSTAGRAM_NEW_SINCE_KEY = 'mihrab.instagramOffer.newSince.v1';
/** How long a new install is left alone before the invitation. */
export const NEW_USER_WAIT_MS = 7 * 24 * 60 * 60 * 1000;
/** How long the page gets to itself before the sheet, ms. */
export const OFFER_DELAY_MS = 2500;

export type InstagramAudience = 'new' | 'returning';

/** New: this install went through a walkthrough that left the marker. Pure. */
export function instagramAudience(newSince: string | null): InstagramAudience {
  return newSince != null && Number.isFinite(Number(newSince)) ? 'new' : 'returning';
}

/** Whether the sheet of its own is shown this launch. Pure, for the tests. */
export function instagramOfferDue(input: {
  /** `INSTAGRAM_TOLD_KEY`. */
  told: boolean;
  /** `INSTAGRAM_NEW_SINCE_KEY`, as stored. */
  newSince: string | null;
  /** The alerts offer has had its answer (or had nothing to ask). */
  featuresOfferAnswered: boolean;
  /** The Sky offer has had its answer, or will never be asked. */
  skyOfferSettled: boolean;
  /** The day's hold after the walkthrough (HomeFeaturesOffer). */
  heldBack: boolean;
  now: number;
}): 'ask' | 'never' | 'later' {
  if (input.told) return 'never';
  if (!input.featuresOfferAnswered || !input.skyOfferSettled || input.heldBack) return 'later';
  if (instagramAudience(input.newSince) === 'new' && input.now < Number(input.newSince) + NEW_USER_WAIT_MS) {
    return 'later';
  }
  return 'ask';
}

/**
 * Whether the news goes at the foot of the alerts offer instead: for
 * somebody from before, not yet told, who is being shown that sheet. Pure.
 */
export function instagramRidesWithAlertsOffer(told: boolean, newSince: string | null): boolean {
  return !told && instagramAudience(newSince) === 'returning';
}
