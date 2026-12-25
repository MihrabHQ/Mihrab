import type { EdgeInsets } from 'react-native-safe-area-context';
import { PAGE_HEADER_CONTENT_H, PAGE_HEADER_PAD_TOP } from './PhonePageItem';
import { useRoundedCorners, useDisplayCutout, classifyTopCutout } from '../native/DisplayCutout';
import { useFootRoom } from './useFootRoom';
import { fullscreenFootRoom } from './phonePageGeometry';
import { useMemo } from 'react';
import { SPACING } from '../theme/tokens';

/** The room the phone leaves a page: under the camera, over the bar, beside a cutout. */
export function usePhoneRooms({
  isFullscreen,
  insets,
  landscape,
  chromePad,
  width,
}: {
  isFullscreen: boolean;
  insets: EdgeInsets;
  landscape: boolean;
  chromePad: number;
  width: number;
}) {
  // Left as written, as the screen it was part of is (babel.reactCompiler.js).
  'use no memo';
  /**
   * FULLSCREEN PUTS THE PAGE HEADER BESIDE THE CUTOUT, NOT BELOW IT.
   *
   * The reader used to pad the whole window down by the top inset in
   * fullscreen, which on a Dynamic Island phone spends about 59pt of a
   * 874pt window on a strip of page colour with a black pill floating in
   * it — and then spends another 34 on the header row underneath. But the
   * row is a surah name at one end and a tone pill at the other, and the
   * island is in the MIDDLE: the two things never wanted the same points.
   *
   * So the row is drawn ACROSS the inset band, centred on the island, and
   * the page begins where the row ends. The label is capped at the near
   * half of the window so a long surah name cannot run under the cutout
   * (`pageHeaderTextIsland`). Zero where there is no inset to share —
   * Android with the status bar hidden, and every phone without a cutout.
   */
  const islandPad = isFullscreen
    ? Math.max(
        0,
        insets.top / 2 - PAGE_HEADER_CONTENT_H / 2 - PAGE_HEADER_PAD_TOP,
      )
    : 0;
  const corners = useRoundedCorners();
  const footRoom = useFootRoom({
    isFullscreen,
    landscape,
    // On its side the page scrolls under the corners.
    bare: landscape ? 0 : fullscreenFootRoom(Math.max(corners.bottomLeft, corners.bottomRight)),
  });

  // What sits above the page inside each item — and therefore what the
  // geometry has to take off the viewport.
  const navPad = chromePad + islandPad;

  /**
   * WHICH SIDE OF THE CAMERA THE SURAH NAME GOES.
   *
   * The row above assumes the camera is in the middle of the band and
   * gives the label the near half — which put the name straight under the
   * lens on the phones that have it in a corner. The cutout's own
   * rectangles say where it is (`DisplayCutout`, Android; iOS's island is
   * always centred and the insets already describe it). A camera on the
   * left puts the name on the right, and the other way round; a centred
   * one keeps the name at the start, capped where the lens begins. The
   * reader's pager is pinned LTR, so these sides are physical.
   */
  const cutout = useDisplayCutout();
  const label = useMemo<{ side: 'start' | 'end'; maxWidth?: number }>(() => {
    if (!isFullscreen) return { side: 'start' };
    const { side, rect } = classifyTopCutout(cutout, width);
    if (!rect || side === 'none') return { side: 'start' };
    // The label's own horizontal padding, plus a finger's breadth of air
    // before the lens.
    const air = SPACING.lg + SPACING.md;
    if (side === 'left') {
      return { side: 'end', maxWidth: Math.max(0, width - (rect.x + rect.width) - air) };
    }
    return { side: 'start', maxWidth: Math.max(0, rect.x - air) };
  }, [isFullscreen, cutout, width]);
  /**
   * AND WHICH SIDE OF THE CAMERA THE EXIT BUTTON GOES.
   *
   * The button takes the end of the band the name left free, so on a
   * phone with the lens in a corner it is the button, not the name, that
   * would sit under the camera. It moves inward by the lens's own width
   * plus the same air the name keeps — onto the inner side of the camera,
   * where a thumb can reach it and a finger can see it. A centred camera
   * is between the two and needs nothing; so does a phone without one.
   * The header's own edge padding is already spent, so this is the rest.
   */
  const exitInset = useMemo(() => {
    if (!isFullscreen) return 0;
    const { side, rect } = classifyTopCutout(cutout, width);
    if (!rect || side === 'centre' || side === 'none') return 0;
    const air = SPACING.md;
    // The name is at the end when the camera is on the left, so the
    // button is on the left: clear the lens's right edge.
    if (side === 'left') return Math.max(0, rect.x + rect.width + air - SPACING.lg);
    // Camera on the right, button on the right: clear its left edge.
    return Math.max(0, width - rect.x + air - SPACING.lg);
  }, [isFullscreen, cutout, width]);
  return { footRoom, navPad, cutout, label, exitInset };
}
