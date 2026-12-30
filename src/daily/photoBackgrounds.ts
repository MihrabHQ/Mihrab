/**
 * The photo backgrounds (docs/daily-cards-plan.md §2), as the editor, the
 * export and the video see them: one type for every background a card can
 * have, generated or photo, and the CardView background each becomes.
 *
 * A photo has two crops, portrait (1080×1920) and landscape (1920×1080),
 * each measured by the build (`lum`, `busy`), so §5 judges the crop the card
 * actually uses. Standard's crops are in the app; Extended's and Full's are
 * read from disk once downloaded (backgroundStore), and a photo that is not
 * there is offered for download, never drawn blank.
 *
 * No credit line: every photo is CC0, public domain or NASA (§2.2, §3).
 */
import type { ImageSourcePropType } from 'react-native';
import type { ManifestItem } from './backgroundStore';
import type { Background, Grid } from './card/readability';
import type { CardBackground } from './card/CardView';
import type { GeneratedBackground } from './generated';
import type { BackgroundCategory } from './pairing';
import { STANDARD, THUMBS } from './backgroundAssets.generated';
import manifest from '../../assets/backgrounds/manifest.json';

export type PhotoItem = ManifestItem & {
  category: BackgroundCategory;
  lum: { portrait: Grid; landscape: Grid };
  busy: { portrait: Grid; landscape: Grid };
  scrim: string;
};

export const PHOTOS: readonly PhotoItem[] = (manifest as unknown as { items: PhotoItem[] }).items;

export type PhotoBackground = Background & {
  kind: 'photo';
  id: string;
  category: BackgroundCategory;
  source: ImageSourcePropType;
};

/** Every background a card can be drawn over. */
export type AnyBackground = GeneratedBackground | PhotoBackground;

export const photosIn = (category: BackgroundCategory): PhotoItem[] => PHOTOS.filter(p => p.category === category);

export const photoThumb = (id: string): ImageSourcePropType | undefined => THUMBS[id];

export const findPhoto = (id: string): PhotoItem | undefined => PHOTOS.find(p => p.id === id);

/** In the app, without a download. */
export const isBundled = (p: PhotoItem): boolean => p.tier === 'standard' && STANDARD[p.id] != null;

/**
 * The pictures a first card may open on: those of Mihrab's own that a long
 * text reads on in both shapes at the dim the editor starts with, each
 * looked at with a long ayah and its translation over it. The others are as
 * good behind a short text and are a tap away, but a lit window behind the
 * words, a lattice whose lines cross them, or a sunrise on which neither
 * black nor white stands clear, is not what to be handed. An average of the
 * middle of the picture chose here before, and let one bright patch by.
 */
export const OPENING_PICTURES: readonly string[] = [
  'm-dunes-starlight',
  'm-crescent-dusk',
  'm-niche',
  'm-nebula',
  'm-alpenglow',
  'm-blue-hour-ridges',
  'm-rain-hills',
];

/** The picture with an arch of its own, which the words stand inside (`cardMargins`). */
export const isFramed = (bg: AnyBackground): boolean => bg.kind === 'photo' && bg.id === 'm-niche';

/** Wider than tall takes the landscape crop; square and taller, the portrait one. */
export const orientationFor = (card: { w: number; h: number }): 'portrait' | 'landscape' =>
  card.w > card.h ? 'landscape' : 'portrait';

/**
 * The background for a card of this shape, or null when the crop is not on
 * the phone. `local` is the downloaded crop's path, for Extended and Full.
 */
export function photoBackground(
  p: PhotoItem,
  card: { w: number; h: number },
  local: { portrait: string | null; landscape: string | null } | null,
): PhotoBackground | null {
  const o = orientationFor(card);
  const bundled = STANDARD[p.id]?.[o];
  const path = local?.[o] ?? null;
  const source: ImageSourcePropType | null = bundled ?? (path ? { uri: path.startsWith('/') ? `file://${path}` : path } : null);
  if (!source) return null;
  return { kind: 'photo', id: p.id, category: p.category, source, lum: p.lum[o], busy: p.busy[o], scrim: p.scrim };
}

export function toCardBackground(bg: AnyBackground): CardBackground {
  return bg.kind === 'photo' ? { kind: 'image', source: bg.source, scrim: bg.scrim, framed: isFramed(bg) } : { kind: 'generated', bg };
}
