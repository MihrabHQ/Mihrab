/**
 * When the page on the screen has its ink.
 *
 * On Android a muṣḥaf line is painted by a worker and shown a few frames
 * after the page is laid out (`MushafLineView.kt`). A cover over the page,
 * the fullscreen veil or a turn's, has to wait for that and not only for the
 * layout: it came off an empty page, and the lines arrived mid-fade.
 *
 * Everywhere else a page is drawn in the frame it is laid out in, and `then`
 * is called at once. Returns the way to call it off.
 */
import NativeMushafFont from '../../native/specs/NativeMushafFont';
import { nativeModule } from '../../native/nativeModule';

type Inked = { whenPageInked?: () => Promise<unknown> } | undefined;

export function whenPageInked(then: () => void): () => void {
  let live = true;
  const go = () => {
    if (live) then();
  };
  const asked = (nativeModule(NativeMushafFont, 'MushafFont') as Inked)?.whenPageInked?.();
  if (asked) asked.then(go, go);
  else go();
  return () => {
    live = false;
  };
}
