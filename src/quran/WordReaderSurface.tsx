/**
 * The word reader's gesture, over a Ḥafṣ page.
 *
 * A pan that only begins as a long press: the finger has to stay put for
 * `HOLD_MS` before anything happens, and a finger that moves first has
 * failed it — that movement is a page turn or a scroll, and the pager or
 * the list takes it as it always did. Once the hold has begun the pan
 * owns the touch: the word under the finger lights (`wordReader.hold`),
 * moving relights, lifting reads (`wordReader.release`), and anything
 * that takes the gesture away — the page unmounting under it, an
 * interruption — cancels (`wordReader.cancel`).
 *
 * The gesture sits over the page's lines and gets the touch in the lines'
 * own coordinates, so `wordAtPoint` can answer from the layout alone.
 * Nothing here knows about pages, spreads or scrolling — except that on a
 * Mac a held drag across the page asks the reader to turn it
 * (`isPageDrag`, through the same turn the paging keys use).
 */
import React, { useEffect, useRef } from 'react';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import type { MushafPageLayout } from './mushafLayout';
import { wordAtPoint, type PageGeometry } from './mushafHitTest';
import { cancel, hold, release } from './audio/wordReader';
import { hapticScrubStart, hapticScrubTick } from '../polish/haptics';
import { useKeepLatest } from '../hooks/useLatest';
import { useConst } from '../hooks/useConst';
import { isMacCatalyst } from '../responsive/breakpoints';
import { turnPageFromGesture } from './useKeyPaging';

/** How long the finger stays still before the hold begins. */
export const HOLD_MS = 280;
/** How far it may drift in that time before the touch is a scroll instead. */
export const HOLD_SLOP = 10;

/**
 * A Mac's pointer turns pages by dragging them, and a person about to drag
 * often rests on the page for a moment first — long enough to begin a
 * hold. Once begun the hold owns the drag, so the page did not turn: the
 * recitation paused, a word was read, and the page stayed where it was.
 * Reported from a Mac as a recitation that paused at a different ayah
 * every time the pages were turned back and forth.
 *
 * So on a Mac a hold that then travels this far across the page, and
 * mostly sideways, is a page turn: no word is read and the page turns the
 * way the drag went. The cost is a pointer sliding from word to word for
 * more than a quarter of a line: that turns the page too. Resting on a
 * word and lifting, or sliding to a word nearby, still reads it. A phone
 * keeps the hold as it always was — a finger that rests and slides is
 * reading.
 */
export function isPageDrag(dx: number, dy: number, pageWidth: number): boolean {
  const far = Math.max(60, pageWidth * 0.25);
  return Math.abs(dx) >= far && Math.abs(dx) > 2 * Math.abs(dy);
}

/**
 * Which way a page drag turns: the book's next page lies to the LEFT of
 * an Arabic page, so dragging the page right brings it in (as the pager
 * does for an unheld drag). `forward` is the next page, as for the keys.
 */
export function pageDragAction(dx: number): 'forward' | 'back' {
  return dx > 0 ? 'forward' : 'back';
}

const POINTER_DRAGS_PAGES = isMacCatalyst;

type Props = {
  layout: MushafPageLayout;
  geometry: PageGeometry;
  children: React.ReactNode;
};

export function WordReaderSurface({ layout, geometry, children }: Props) {
  // Read at touch time, never captured: the geometry changes with every
  // resize and the gesture object must not be rebuilt for it.
  const live = useRef({ layout, geometry });
  useKeepLatest(live, { layout, geometry });
  const lastKey = useRef<string>('');
  /** This surface's finger is down on a word — the hold is ours to cancel. */
  const holding = useRef(false);

  // Made once (hooks/useConst.ts): its handlers read refs, which inside a
  // `useMemo` is, to the React Compiler, refs read while rendering.
  const gesture = useConst(
    () =>
      Gesture.Pan()
        .activateAfterLongPress(HOLD_MS)
        .failOffsetX([-HOLD_SLOP, HOLD_SLOP])
        .failOffsetY([-HOLD_SLOP, HOLD_SLOP])
        .maxPointers(1)
        .shouldCancelWhenOutside(false)
        .onStart(e => {
          const { layout: l, geometry: g } = live.current;
          const word = wordAtPoint(l, e.x, e.y, g);
          lastKey.current = '';
          hapticScrubStart();
          if (word) {
            lastKey.current = `${word.surah}:${word.ayah}:${word.position}`;
            holding.current = true;
            hold(word, 'page', { pauseOnRead: POINTER_DRAGS_PAGES });
            hapticScrubTick(false);
          }
        })
        .onUpdate(e => {
          const { layout: l, geometry: g } = live.current;
          // Turning, not reading: the words it crosses are not lit.
          if (POINTER_DRAGS_PAGES && isPageDrag(e.translationX, e.translationY, g.width)) return;
          const word = wordAtPoint(l, e.x, e.y, g);
          if (!word) return;
          const key = `${word.surah}:${word.ayah}:${word.position}`;
          if (key === lastKey.current) return;
          lastKey.current = key;
          holding.current = true;
          hold(word, 'page', { pauseOnRead: POINTER_DRAGS_PAGES });
          hapticScrubTick(true);
        })
        .onEnd(e => {
          holding.current = false;
          const { geometry: g } = live.current;
          if (POINTER_DRAGS_PAGES && isPageDrag(e.translationX, e.translationY, g.width)) {
            cancel();
            turnPageFromGesture(pageDragAction(e.translationX));
            return;
          }
          void release();
        })
        .onFinalize((_e, success) => {
          if (!success) {
            holding.current = false;
            cancel();
          }
        }),
  );

  // A page that unmounts mid-hold — a jump, a turn from elsewhere — must
  // not leave a word lit and the recitation paused. Only OUR hold, though:
  // the pager mounts and drops the neighbouring pages on its own clock,
  // and their surfaces unmounting must not cut short a word this one is
  // reading.
  useEffect(
    () => () => {
      if (holding.current) cancel();
    },
    [],
  );

  return <GestureDetector gesture={gesture}>{children}</GestureDetector>;
}
