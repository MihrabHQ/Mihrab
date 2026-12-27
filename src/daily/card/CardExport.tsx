/**
 * Export (docs/daily-cards-plan.md §7, §12.6 step 9).
 *
 * Each page is drawn by the same CardView as the preview, laid out at
 * **export pixels ÷ the device's pixel ratio**, so the capture comes out at
 * exactly 1080×1920 (and 1080×1350, 1080×1080, 1920×1080) on every phone:
 * by layout, not by scaling, as ShareMonthScreen does. `captureRef` is
 * never given a width or height: that path hangs on the New Architecture
 * (ShareMonthScreen has the story). Every size inside the card is a
 * fraction of its width, so preview and export are one layout at two
 * sizes; the fit decided on the preview is reused, and the tone is chosen
 * again for each page by `useCardTone`, as the preview chooses it.
 *
 * The stage is drawn behind the editor, under an opaque layer, one page at
 * a time (a five-page tafsir does not hold five full-size cards at once).
 * Then: share (every page, with the shared text: the words and the
 * credits, no link), or on Android 10 and later save to `Pictures/Mihrab`
 * through MediaStore, which needs no permission. On iOS the share sheet's
 * "Save Image" is the save (add-only Photos access, §7).
 */
import { toCardBackground, type AnyBackground } from '../photoBackgrounds';
import React, { useEffect, useRef, useState } from 'react';
import { PixelRatio, Platform, View } from 'react-native';
import ReactNativeBlobUtil from 'react-native-blob-util';
import Share from 'react-native-share';
import { captureRef } from 'react-native-view-shot';

import { CARD_FORMATS, type CardFormat } from '../constants';
import type { CardStyle } from '../types';
import { CardView, type CardContent, type CardType } from './CardView';
import { useCardTone } from './useCardTone';
import { withAltText } from './pngAltText';
import { sure } from '../../utils/sure';

export type ExportJob = {
  pages: CardContent[];
  format: CardFormat;
  style: CardStyle;
  bg: AnyBackground;
  dim: number;
  blur: number;
  tone: number | 'auto';
  type?: CardType;
  accent?: boolean;
  /** The words and the credits, shared beside the images (§3). */
  sharedText: string;
  /** File names: `<stem>-<page>.png`. Letters, digits and dashes only. */
  stem: string;
  action: 'share' | 'save';
};

/** Saving to the gallery without a permission needs MediaStore: Android 10 and later. */
export const canSaveToGallery = Platform.OS === 'android' && typeof Platform.Version === 'number' && Platform.Version >= 29;

type ViewEl = React.ComponentRef<typeof View>;

/** The card's layout size in points: export pixels ÷ the device's pixel ratio. */
export function exportLayout(fmt: { w: number; h: number }): { w: number; h: number } {
  const ratio = PixelRatio.get();
  return { w: fmt.w / ratio, h: fmt.h / ratio };
}

/**
 * Shows a card laid out at `layout` (the export's size) in a `width` ×
 * `height` box, scaled down. The preview is then the export, line for line.
 */
export function ScaledCard({ width, height, layout, children }: { width: number; height: number; layout: { w: number; h: number }; children: React.ReactNode }) {
  const scale = Math.min(width / layout.w, height / layout.h);
  return (
    <View style={{ width, height, overflow: 'hidden' }}>
      <View
        style={{
          position: 'absolute',
          width: layout.w,
          height: layout.h,
          left: (width - layout.w) / 2,
          top: (height - layout.h) / 2,
          transform: [{ scale }],
        }}
      >
        {children}
      </View>
    </View>
  );
}

/** How long a page is given, once laid out and toned, for its images and fonts to draw. */
const SETTLE_MS = 600;

function ExportPage({ job, index, onCaptured, onFailed }: { job: ExportJob; index: number; onCaptured: (path: string) => void; onFailed: (e: unknown) => void }) {
  const fmt = CARD_FORMATS[job.format];
  const { w, h } = exportLayout(fmt);
  const tone = useCardTone({ bg: job.bg, style: job.style, dim: job.dim, tone: job.tone, card: fmt });
  const ref = useRef<ViewEl>(null);
  const done = useRef(false);

  useEffect(() => {
    if (!tone.choice || done.current) return;
    const timer = setTimeout(async () => {
      if (done.current || !ref.current) return;
      done.current = true;
      try {
        const tmp = await captureRef(ref.current, { format: 'png', quality: 1, result: 'tmpfile' });
        const path = `${ReactNativeBlobUtil.fs.dirs.CacheDir}/${job.stem}-${index + 1}.png`;
        if (await ReactNativeBlobUtil.fs.exists(path)) await ReactNativeBlobUtil.fs.unlink(path);
        await ReactNativeBlobUtil.fs.mv(tmp.replace(/^file:\/\//, ''), path);
        onCaptured(path);
      } catch (e) {
        onFailed(e);
      }
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [tone.choice, index, job.stem, onCaptured, onFailed]);

  return (
    <View ref={ref} collapsable={false} style={{ width: w, height: h }}>
      <CardView
        width={w}
        height={h}
        exportWidth={fmt.w}
        background={toCardBackground(job.bg)}
        dim={job.dim}
        blur={job.blur}
        tone={tone.choice?.tone ?? 1}
        inks={tone.inks}
        shadow={tone.choice?.shadow}
        style={job.style}
        accent={job.accent}
        content={sure(job.pages[index], 'the page being drawn')}
        type={job.type}
        block={tone.block}
        onBlocks={tone.onBlocks}
      />
    </View>
  );
}

/**
 * Draws the job's pages one at a time, captures each, then shares or saves
 * them. `onDone` gets what happened: 'shared', 'saved', 'cancelled' or an
 * error. Render it behind an opaque layer; it is laid out, not shown.
 */
export function CardExportStage({ job, onDone }: { job: ExportJob; onDone: (r: { kind: 'shared' | 'saved' | 'cancelled' } | { kind: 'failed'; error: unknown }) => void }) {
  const [index, setIndex] = useState(0);
  const paths = useRef<string[]>([]);
  const finished = useRef(false);

  const finish = async () => {
    if (finished.current) return;
    finished.current = true;
    try {
      if (job.action === 'save' && canSaveToGallery) {
        for (const p of paths.current) {
          await ReactNativeBlobUtil.MediaCollection.copyToMediaStore(
            { name: p.slice(p.lastIndexOf('/') + 1), parentFolder: 'Mihrab', mimeType: 'image/png' },
            'Image',
            p,
          );
        }
        onDone({ kind: 'saved' });
        return;
      }
      const urls = paths.current.map(p => `file://${p}`);
      const r = await Share.open({ urls, type: 'image/png', message: job.sharedText, failOnCancel: false });
      onDone({ kind: r && (r as { dismissedAction?: boolean }).dismissedAction ? 'cancelled' : 'shared' });
    } catch (error) {
      onDone({ kind: 'failed', error });
    }
  };

  const onCaptured = async (path: string) => {
    // The card's words go into the picture itself, for whoever cannot see it
    // (`pngAltText.ts`). A picture that could not be written to is shared as it is.
    try {
      const described = withAltText(String(await ReactNativeBlobUtil.fs.readFile(path, 'base64')), job.sharedText);
      if (described) await ReactNativeBlobUtil.fs.writeFile(path, described, 'base64');
    } catch {
      // As captured.
    }
    paths.current[index] = path;
    if (index + 1 < job.pages.length) setIndex(index + 1);
    else void finish();
  };
  const onFailed = (error: unknown) => {
    if (finished.current) return;
    finished.current = true;
    onDone({ kind: 'failed', error });
  };

  return (
    <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ position: 'absolute', left: 0, top: 0 }}>
      <ExportPage key={index} job={job} index={index} onCaptured={onCaptured} onFailed={onFailed} />
    </View>
  );
}
