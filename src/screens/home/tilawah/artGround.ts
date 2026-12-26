import { useMemo } from 'react';
import { useAppPalette } from '../../../hooks/useAppPalette';
import { usePrayerSettings } from '../../../context/PrayerSettingsContext';
import type { AppPalette } from '../../../theme/appPalette';
import { hexToOklch, oklchToHex } from '../../../theme/oklch';
import { PALETTE_STEPS, skyMoodFor, type SkyMood } from '../../../theme/skyMoods';
import { useSkyTheme } from '../../../theme/skyTheme';
import { ON_ART, ON_LIGHT_ART } from '../../../theme/tokens';
import { plainHero } from '../plainHero';
import { luminance } from '../skyModel';

/**
 * WHAT THE PLAYER STANDS ON: the hero's own ground. Under the Sky theme the
 * hour's sky, from its top to the page; under every other theme the block's
 * colour (plainHero.ts), black on a black page. It was a colour of the
 * reciter's, the same in every theme: a navy or a wine over a page that had
 * nothing of either. The weave is still his (ReciterArt).
 */
export type ArtInk = { [K in keyof typeof ON_ART]: string };
export type ArtGround = {
  /** The ground's top, its middle, and its foot. */
  top: string;
  mid: string;
  foot: string;
  /** The weave's lines. */
  line: string;
  ink: ArtInk;
  /** The ink is light: the status bar's too. */
  dark: boolean;
};

/** What the small muted words need under them (AA). */
const FLOOR = 4.5;

function mutedReads(ground: string, light: boolean): boolean {
  const g = luminance(ground);
  const n = parseInt(ground.slice(1), 16);
  const [ink, alpha] = light ? [[255, 255, 255], 0.74] as const : [[11, 15, 20], 0.78] as const;
  const over = [16, 8, 0].map((s, i) => Math.round((ink[i] ?? 0) * alpha + ((n >> s) & 255) * (1 - alpha)));
  const t = luminance(`#${over.map(v => v.toString(16).padStart(2, '0')).join('')}`);
  return (Math.max(t, g) + 0.05) / (Math.min(t, g) + 0.05) >= FLOOR;
}

/**
 * A colour of the sky, taken as far from the ink as the words over it need
 * and no further. The hero inks each of its lines for the sky behind it; the
 * player is one panel of small controls, in one ink from top to foot.
 */
export function readable(ground: string, light: boolean): string {
  const { L, C, h } = hexToOklch(ground);
  for (let l = L; l >= 0 && l <= 1; l += light ? -0.02 : 0.02) {
    const hex = oklchToHex({ L: l, C, h });
    if (mutedReads(hex, light)) return hex;
  }
  return light ? '#000000' : '#FFFFFF';
}

export function artGround(palette: Pick<AppPalette, 'isDark' | 'bg' | 'accentSolid'>, mood: SkyMood | null): ArtGround {
  if (mood) {
    const dark = mood.isDark;
    return {
      top: readable(mood.heroTop, dark),
      mid: readable(mood.heroMid, dark),
      foot: readable(mood.heroFoot, dark),
      line: dark ? ON_ART.text : ON_LIGHT_ART.text,
      ink: dark ? ON_ART : ON_LIGHT_ART,
      dark,
    };
  }
  const { color, accent } = plainHero(palette);
  return { top: color, mid: color, foot: color, line: accent ?? ON_ART.text, ink: ON_ART, dark: true };
}

export function useArtGround(): ArtGround {
  const { palette } = useAppPalette();
  const { settings } = usePrayerSettings('appearance', 'skyVariant');
  const on = settings.appearance === 'sky';
  const sky = useSkyTheme(on);
  return useMemo(
    () => artGround(palette, on ? skyMoodFor(sky.passage, sky.t, PALETTE_STEPS, settings.skyVariant, sky.light) : null),
    [palette, on, sky, settings.skyVariant],
  );
}
