/**
 * §5 applied to one drawn card: given where its text landed (`onBlocks`),
 * the tone to draw with, the inks, the shadow, and the box the scrim is
 * shaped around. One hook, used by the editor's preview and by every page
 * of an export, so the two can never choose differently.
 */
import { useState } from 'react';

import { CONTRAST, INK } from '../constants';
import type { GeneratedBackground } from '../generated';
import type { CardStyle } from '../types';
import type { CardBlocks } from './CardView';
import { paperGround } from './paper';
import { chooseTone, readableTones, textBlock, type Background, type Box, type Layer, type ToneChoice } from './readability';

export type CardTone = {
  onBlocks: (b: CardBlocks) => void;
  blocks: CardBlocks | null;
  block: Box | undefined;
  choice: ToneChoice | null;
  /** The readable tones, for the slider's shading. */
  readable: number[];
  inks: { arabic?: number; translation?: number; tafsir?: number };
};

export function useCardTone(opts: {
  bg: GeneratedBackground | Background;
  style: CardStyle;
  dim: number;
  tone: number | 'auto';
  card: { w: number; h: number };
}): CardTone {
  const [blocks, setBlocks] = useState<CardBlocks | null>(null);
  const layers: Layer[] = [];
  if (blocks?.arabic) layers.push({ box: blocks.arabic, ink: INK.arabic, min: CONTRAST.arabic });
  if (blocks?.translation) layers.push({ box: blocks.translation, ink: INK.translation, min: CONTRAST.body });
  if (blocks?.tafsir) layers.push({ box: blocks.tafsir, ink: INK.tafsir, min: CONTRAST.body });
  if (blocks) layers.push({ box: blocks.credits, ink: INK.credits, min: CONTRAST.body });
  const block = blocks ? textBlock(layers.map(l => l.box)) : undefined;
  // Paper has no picture: §5 measures its flat ground, picked by the side of the tone (§4.6).
  const paper = opts.style === 'paper';
  const scene = block
    ? {
        bg: paper ? paperGround(opts.tone === 'auto' ? 0 : opts.tone) : opts.bg,
        dim: paper ? 0 : opts.dim,
        block,
        blurPx: 0,
        card: opts.card,
      }
    : null;
  const choice = scene ? chooseTone(opts.tone, scene, layers) : null;
  const readable = scene ? readableTones(scene, layers) : [];
  const inkOf = (box: Box | null | undefined) => (box && choice ? choice.inks[layers.findIndex(l => l.box === box)] : undefined);
  return {
    onBlocks: b =>
      setBlocks(prev =>
        prev && JSON.stringify(prev) === JSON.stringify(b) ? prev : b,
      ),
    blocks,
    block,
    choice,
    readable,
    inks: { arabic: inkOf(blocks?.arabic), translation: inkOf(blocks?.translation), tafsir: inkOf(blocks?.tafsir) },
  };
}
