import { desktopLayout } from '../responsive/breakpoints';

/**
 * Where Minimal is offered: the phone and the iPad, and Mihrab Web opened
 * on a phone — not a desktop's page: the Mac, the Windows and Linux app,
 * or Mihrab Web in a computer's browser or on a tablet, which is laid out
 * as the desktop's (`desktopLayout`). A desktop window has a pointer and a
 * keyboard and is any size the reader drags it to — the dots, the swipe
 * between pages and the sheet pulled up from the foot are a phone's hand.
 * Where it is not offered the switch is not shown, and a `minimalUi`
 * carried over (a backup, sync, an old build) is read as off — by the app
 * and by the colour rules below alike.
 */
export const MINIMAL_OFFERED = !desktopLayout;

/**
 * Whether Minimal is on here: asked for, offered on this device, and under
 * the Sky theme. Minimal is a page of sky; the other themes have none
 * (screens/home/plainHero.ts), so there a `minimalUi` kept from before, or
 * carried over, is read as off and Today is the full page.
 */
export function minimalOn(settings: { minimalUi: boolean; appearance: string }): boolean {
  return MINIMAL_OFFERED && settings.minimalUi && settings.appearance === 'sky';
}

/**
 * Minimal wears the Sky theme's colours, and nothing over them.
 *
 * Minimal is drawn for the Sky theme's hour (`minimalOn`): a colour theme (`tintedSurfaces`) or the system's colours
 * (`useSystemDynamicTheme`, Material You / Liquid Glass) repaints the
 * surfaces it stands on, and neither is offered while it is on. Turning
 * Minimal on sets both back to Classic, and any settings that hold both at
 * once — read from disk, or patched together — come out Classic: the
 * widget, the notifications and the reader read the same answer as the
 * app, with nothing to reconcile at each.
 *
 * Turning Minimal off leaves Classic; a theme is one tap away again.
 */
export function minimalLook<T extends { minimalUi: boolean; appearance: string; tintedSurfaces: boolean; useSystemDynamicTheme: boolean }>(
  settings: T,
): T {
  if (!minimalOn(settings) || (!settings.tintedSurfaces && !settings.useSystemDynamicTheme)) return settings;
  return { ...settings, tintedSurfaces: false, useSystemDynamicTheme: false };
}

/**
 * Turning Minimal on puts the app in the Sky theme's Realistic colours —
 * the sky as it looks, over a calm page, the Sky theme's own default. It
 * was Vibrant, the palette Minimal's pages were first drawn in. And in the
 * Track (settings `heroLook`): Minimal's page is drawn for the chart — the
 * horizon at the middle, the night under it, the interval's two prayers
 * marked — where the painted sky needs the rail to say how far along the
 * day is. Only the turn: Vibrant and Painted stay choices under
 * Minimal (Settings → Appearance), and a reader who picks one afterwards
 * keeps it until Minimal is next turned on.
 *
 * Turning it off goes back to Painted, the full page's own band — the
 * painted sky over the rail, which the full page has. Only the band, and
 * only the turn: the colours stay as they are, and the Track stays a
 * choice on the full page too.
 *
 * A change of theme takes Minimal off: out of Sky it has no sky to be, and
 * back into Sky the full page is what the reader has been on.
 */
export function enteringMinimal<
  T extends { minimalUi: boolean; appearance: string; skyVariant: string; heroLook: string },
>(prev: { minimalUi: boolean; appearance: string }, next: T): T {
  if (!MINIMAL_OFFERED) return next;
  if (prev.minimalUi && next.minimalUi && prev.appearance !== next.appearance) return { ...next, minimalUi: false, heroLook: 'sky' };
  if (prev.minimalUi === next.minimalUi) return next;
  if (!next.minimalUi) return next.heroLook === 'sky' ? next : { ...next, heroLook: 'sky' };
  return { ...next, appearance: 'sky', skyVariant: 'realistic', heroLook: 'track' };
}
