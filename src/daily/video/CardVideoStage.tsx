/**
 * Making a card video (docs/daily-cards-plan.md §8, §12.10 steps 4–6).
 *
 * The card renderer draws every picture; the encoder only moves, layers
 * and times them (D36). This stage, laid out behind the editor like the
 * still export, draws and captures in turn:
 *   1. the background alone (picture, scrim, panel or frame, grain);
 *   2. each screen's text on a transparent ground — its ayat, their
 *      translation, the header and the credits — noting where each Arabic
 *      word landed;
 *   3. each recited word lit, clipped to its own rectangle, so the picture
 *      is word-sized and sits exactly over the text layer's word;
 * then hands them to `MihrabCardVideo.make` and shares or saves the MP4.
 *
 * EVERY CAPTURED VIEW HAS AN EXPLICIT SIZE. In a right-to-left app a
 * wrapper without one stretched to the stage's width and put a word at
 * its far end, off the frame (the encoder spike's first iOS run).
 */
import React, { useEffect, useRef, useState } from 'react';
import { PixelRatio, Platform, View } from 'react-native';
import ReactNativeBlobUtil from 'react-native-blob-util';
import Share from 'react-native-share';
import { captureRef } from 'react-native-view-shot';

import NativeMihrabCardVideo from '../../native/specs/NativeMihrabCardVideo';
import { countedWordIndices } from '../../quran/audio/countedWords';
import { CARD_FORMATS, type CardFormat } from '../constants';
import type { GeneratedBackground } from '../generated';
import type { CardStyle } from '../types';
import { exportLayout } from '../card/CardExport';
import { CardView, type CardContent, type CardType, type CardWord } from '../card/CardView';
import type { Box } from '../card/readability';
import { jobFromTimeline } from './jobFromTimeline';
import type { CardVideoResult } from './job';
import type { PreparedVideo } from './prepareVideo';

export type VideoJob = {
  prepared: PreparedVideo;
  /** One per timeline screen, in order. */
  screens: CardContent[];
  format: CardFormat;
  style: CardStyle;
  bg: GeneratedBackground;
  dim: number;
  blur: number;
  tone: number;
  inks: Partial<{ arabic: number; translation: number; tafsir: number; credits: number }>;
  shadow?: boolean;
  block?: Box;
  type?: CardType;
  accent?: boolean;
  /** The lit word's ink. */
  highlight: string;
  sharedText: string;
  stem: string;
  action: 'share' | 'save';
};

export type VideoStep = { kind: 'drawing'; done: number; of: number } | { kind: 'encoding'; percent: number };
export type VideoDone = { kind: 'shared' | 'saved' | 'cancelled' } | { kind: 'failed'; error: unknown };

/** Saving a video to the gallery without a permission: MediaStore, Android 10 and later. */
export const canSaveVideoToGallery = Platform.OS === 'android' && typeof Platform.Version === 'number' && Platform.Version >= 29;

type ViewEl = React.ComponentRef<typeof View>;
type Shot = { kind: 'background' } | { kind: 'screen'; i: number } | { kind: 'word'; i: number };

const tokens = (text: string) => text.trim().split(/\s+/).filter(Boolean);

/** The card word a timeline word lights: its ayah's tokens, counted the way quran-align counts them. */
export function cardWordFor(content: CardContent, words: CardWord[], surah: number, hafsAyah: number, word: number): CardWord | null {
  const ayah = content.arabic.find(a => a.ayah === hafsAyah);
  if (!ayah) return null;
  const token = countedWordIndices(surah, hafsAyah, tokens(ayah.text))[word];
  return token == null ? null : words.find(w => w.ayah === hafsAyah && w.token === token) ?? null;
}

export function CardVideoStage({ job, onStep, onDone }: { job: VideoJob; onStep: (s: VideoStep) => void; onDone: (r: VideoDone) => void }) {
  const fmt = CARD_FORMATS[job.format];
  const { w, h } = exportLayout(fmt);
  const ratio = PixelRatio.get();
  const tl = job.prepared.timeline;
  const shots: Shot[] = [{ kind: 'background' }, ...tl.screens.map((_, i) => ({ kind: 'screen' as const, i })), ...tl.words.map((_, i) => ({ kind: 'word' as const, i }))];
  const [n, setN] = useState(0);
  const ref = useRef<ViewEl>(null);
  const out = useRef<{ background?: string; screens: string[]; words: ({ path: string; x: number; y: number } | null)[]; rects: CardWord[][] }>({
    screens: [],
    words: [],
    rects: [],
  });
  const finished = useRef(false);
  const [ready, setReady] = useState(false);

  const fail = (error: unknown) => {
    if (finished.current) return;
    finished.current = true;
    onDone({ kind: 'failed', error });
  };

  const shot = shots[n];
  // A word with no rectangle on its screen (or a screen that reported none) is skipped, not guessed.
  const wordRect = shot?.kind === 'word' ? (() => {
    const tw = tl.words[shot.i];
    return cardWordFor(job.screens[tw.screen], out.current.rects[tw.screen] ?? [], tl.surah, tw.hafsAyah, tw.word);
  })() : null;

  useEffect(() => {
    if (finished.current) return;
    if (n >= shots.length) {
      void encode();
      return;
    }
    onStep({ kind: 'drawing', done: n, of: shots.length });
    if (shot.kind === 'word' && !wordRect) {
      out.current.words[shot.i] = null;
      setN(x => x + 1);
      return;
    }
    // A screen waits for its words' rectangles; the others for a frame to draw.
    if (shot.kind === 'screen' && !ready) return;
    const timer = setTimeout(async () => {
      try {
        const tmp = await captureRef(ref.current!, { format: 'png', quality: 1, result: 'tmpfile' });
        const path = tmp.replace(/^file:\/\//, '');
        if (shot.kind === 'background') out.current.background = path;
        else if (shot.kind === 'screen') out.current.screens[shot.i] = path;
        else out.current.words[shot.i] = { path, x: Math.round(wordRect!.x * ratio), y: Math.round(wordRect!.y * ratio) };
        setReady(false);
        setN(x => x + 1);
      } catch (e) {
        fail(e);
      }
    }, 120);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one shot per index, and a screen's words once laid out
  }, [n, ready]);

  const encode = async () => {
    const video = NativeMihrabCardVideo;
    try {
      if (!video) throw new Error('no MihrabCardVideo module');
      const o = out.current;
      const made = jobFromTimeline(
        tl,
        { background: o.background!, screens: o.screens, words: tl.words.map((_, i) => o.words[i] ?? null) },
        { width: fmt.w, height: fmt.h, audio: job.prepared.audio, name: `${job.stem}.mp4` },
      );
      const poll = setInterval(() => {
        void video.progress().then(p => {
          if (p >= 0) onStep({ kind: 'encoding', percent: p });
        });
      }, 500);
      let r: CardVideoResult;
      try {
        r = (await video.make(JSON.stringify(made))) as CardVideoResult;
      } finally {
        clearInterval(poll);
      }
      if (finished.current) return;
      if (job.action === 'save' && canSaveVideoToGallery) {
        await ReactNativeBlobUtil.MediaCollection.copyToMediaStore(
          { name: `${job.stem}.mp4`, parentFolder: 'Mihrab', mimeType: 'video/mp4' },
          'Video',
          r.path,
        );
        finished.current = true;
        onDone({ kind: 'saved' });
        return;
      }
      const s = await Share.open({ urls: [`file://${r.path}`], type: 'video/mp4', message: job.sharedText, failOnCancel: false });
      finished.current = true;
      onDone({ kind: s && (s as { dismissedAction?: boolean }).dismissedAction ? 'cancelled' : 'shared' });
    } catch (e) {
      fail(e);
    }
  };

  if (!shot) return null;
  const common = {
    width: w,
    height: h,
    exportWidth: fmt.w,
    background: { kind: 'generated' as const, bg: job.bg },
    dim: job.dim,
    blur: job.blur,
    tone: job.tone,
    inks: job.inks,
    shadow: job.shadow,
    style: job.style,
    accent: job.accent,
    block: job.block,
    type: job.type,
  };
  let body: React.ReactElement;
  if (shot.kind === 'background') {
    body = (
      <View ref={ref} collapsable={false} style={{ width: w, height: h }}>
        <CardView {...common} layer="background" content={job.screens[0]} />
      </View>
    );
  } else if (shot.kind === 'screen') {
    body = (
      <View ref={ref} collapsable={false} style={{ width: w, height: h }}>
        <CardView
          key={`s${shot.i}`}
          {...common}
          layer="text"
          content={job.screens[shot.i]}
          onWords={ws => {
            out.current.rects[shot.i] = ws;
            setReady(true);
          }}
        />
      </View>
    );
  } else {
    const r = wordRect!;
    const tw = tl.words[shot.i];
    const content = job.screens[tw.screen];
    const index = (out.current.rects[tw.screen] ?? []).indexOf(r);
    body = (
      <View ref={ref} collapsable={false} style={{ width: r.w, height: r.h, overflow: 'hidden' }}>
        <View style={{ position: 'absolute', left: -r.x, top: -r.y, width: w, height: h }}>
          <CardView key={`w${shot.i}`} {...common} layer={{ word: index }} highlight={job.highlight} content={content} />
        </View>
      </View>
    );
  }
  return (
    <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ position: 'absolute', left: 0, top: 0 }}>
      {body}
    </View>
  );
}
