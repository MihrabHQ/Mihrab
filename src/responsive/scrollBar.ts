/**
 * How much of a page its scroll bar takes, in Electron and a browser.
 *
 * On Windows a scroll bar has a place of its own at the side, and what
 * scrolls is that much narrower than what stands still above it: the month's
 * times left the names of their columns. On a Mac, and on many Linux desktops,
 * it lies over the page and covered the last column instead (in Arabic, on the
 * left, Isha). Both are answered by keeping the times clear of it, so the
 * width is never given as less than a thin bar's.
 *
 * On a phone, a tablet and in the Mac app it is nought: the bar there is a
 * thread that comes and goes.
 */
import { Platform } from 'react-native';

/** A thin bar lying over the page. */
const OVERLAID = 8;

let measured: number | undefined;

type Box = { style: { cssText: string }; offsetWidth: number; clientWidth: number; remove(): void };
/** The page's own, which this project is typed without. */
const page = (globalThis as { document?: { body?: { appendChild(e: Box): void }; createElement(tag: string): Box } }).document;

export function scrollBarRoom(): number {
  if (Platform.OS !== 'web' || !page?.body) return 0;
  if (measured === undefined) {
    const probe = page.createElement('div');
    probe.style.cssText = 'position:absolute;visibility:hidden;width:60px;height:60px;overflow-y:scroll;scrollbar-width:thin';
    page.body.appendChild(probe);
    measured = Math.max(OVERLAID, probe.offsetWidth - probe.clientWidth);
    probe.remove();
  }
  return measured;
}
