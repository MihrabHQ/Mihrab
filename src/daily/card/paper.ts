/**
 * The Paper style's two grounds (docs/daily-cards-plan.md §4.6), and what
 * §5 measures them as: flat, with no picture, so readability is the
 * contrast between the tone and the ground alone.
 */
import type { Background } from './readability';
import { luminanceOf } from './readability';

export const PAPER = {
  parchment: '#f3ecdd',
  obsidian: '#16181d',
} as const;

const flat = (hex: string): Background => ({
  lum: Array.from({ length: 8 }, () => Array(8).fill(luminanceOf(hex))),
  busy: Array.from({ length: 8 }, () => Array(8).fill(0)),
  scrim: '#000000',
});

/** The ground under this tone: obsidian for light text, parchment for dark. */
export function paperGround(tone: number): Background {
  return flat(tone >= 0.5 ? PAPER.obsidian : PAPER.parchment);
}
