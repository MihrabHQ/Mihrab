/**
 * Features that are built and tested but not yet shown in release builds
 * (docs/daily-cards-plan.md D26). A flag hides only the way in; nothing
 * behind it is left unbuilt or untested, so a release can be cut at any time.
 */
import { IS_WEB_APP } from './webApp';

/**
 * The card editor (Phase C on): "Make a card" on the ayah and hadith of the
 * day, and "Share as image" in the ayah menu and the hadith reader opening
 * the editor instead of the old picture modals. On everywhere since
 * 17 December 2026 (it was on in development builds only until §12.6
 * step 12's device checks).
 */
export const DAILY_CARDS: boolean = true;

/**
 * Sharing something as a PICTURE: a card of an ayah or a hadith, the month's
 * sheet. Not in Mihrab Web: a page cannot take a picture of itself, so every
 * such button there ended in "Couldn't make the image", or in nothing. The
 * words can still be shared from it. The Windows and Linux app can do both.
 */
export const PICTURE_SHARING: boolean = !IS_WEB_APP;
