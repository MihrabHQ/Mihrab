/**
 * The addresses the app points people at, in one place.
 *
 * They were literals scattered across screens, and they drifted: the shared
 * month image was still printing the GitHub repo — with a QR code carrying
 * the app's old mosque icon — months after there was a website to send
 * people to, and Settings sent everyone to the source tree rather than to
 * the page written for them.
 *
 * The website is the front door. GitHub is for people who want the source,
 * which is a different audience and a different link.
 */

/** The project's own site. What a stranger should be handed. */
export const MIHRAB_WEBSITE = 'https://mihrab.elghamri.se';

/** Shown rather than linked — a bare host reads better than a URL. */
export const MIHRAB_WEBSITE_LABEL = 'mihrab.elghamri.se';

/** Where people write to the project: the address the privacy policy gives. */
export const MIHRAB_CONTACT = 'mihrab@elghamri.se';

/**
 * The project's Instagram account. A link the phone opens; the app fetches
 * nothing from it and sends nothing to it.
 */
export const MIHRAB_INSTAGRAM = 'https://www.instagram.com/mihrabhq';

/** The same account, as the Instagram app itself is addressed (polish/openInstagram.ts). */
export const MIHRAB_INSTAGRAM_APP = 'instagram://user?username=mihrabhq';

/** Android: the Instagram app's package, to hand it the page's own address by name. */
export const INSTAGRAM_ANDROID_PACKAGE = 'com.instagram.android';

/**
 * Android: the page as the Instagram app takes it. `/_u/<name>/` is the
 * form the app opens on the profile; in a browser it lands on the same page.
 */
export const MIHRAB_INSTAGRAM_ANDROID = 'https://www.instagram.com/_u/mihrabhq/';

/** The handle, as people know it. */
export const MIHRAB_INSTAGRAM_HANDLE = '@mihrabhq';

/** The service's own name, the same in every language. */
export const MIHRAB_INSTAGRAM_NAME = 'Instagram';

/** The source. Still linked from the attributions, where it belongs. */
export const MIHRAB_REPO = 'https://github.com/MihrabHQ/Mihrab';
