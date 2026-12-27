/**
 * Dev builds only (`mihrab://dev/card-preview`): cards fitted by
 * `useCardFit` and drawn by CardView over the generated backgrounds, in
 * Ḥafṣ, IndoPak and Warsh, every format, one with a tafsir long enough to
 * page; the tone chosen by §5 from where the text landed. Each page is
 * captured to <Documents>/card-preview/<case>-<page>.png, with the fit
 * written to result.json, for looking at on the Mac. Jest holds the
 * structure; this shows the pixels.
 */
import React, { useEffect, useRef, useState } from 'react';
import { PixelRatio, Platform, ScrollView, Text, View } from 'react-native';
import ReactNativeBlobUtil from 'react-native-blob-util';
import { captureRef } from 'react-native-view-shot';

import { CARD_FORMATS, CONTRAST, INK } from '../../daily/constants';
import { CardView, type CardBlocks, type CardContent } from '../../daily/card/CardView';
import { cardArabic } from '../../daily/card/cardText';
import type { FitResult } from '../../daily/card/fit';
import { chooseTone, textBlock, type Box, type Layer, type ToneChoice } from '../../daily/card/readability';
import { pagesOf, useCardFit } from '../../daily/card/useCardFit';
import { paperGround } from '../../daily/card/paper';
import { firstBackground, GENERATED_BACKGROUNDS } from '../../daily/generated';
import { loadSurah } from '../../quran/quran';
import { downloadRiwayah } from '../../quran/riwayahDownload';
import { hydrateRiwayahData, riwayahAyahText } from '../../quran/riwayahData';
import { RIWAYAT, riwayahById, riwayahTextFontFamily, type RiwayahId } from '../../quran/riwayat';

const OUT = `${ReactNativeBlobUtil.fs.dirs.DocumentDir}/card-preview`;
const RATIO = PixelRatio.get();

type ViewEl = React.ComponentRef<typeof View>;

type Case = {
  name: string;
  format: keyof typeof CARD_FORMATS;
  bg: number;
  riwayah: RiwayahId;
  surah: number;
  from: number;
  to: number;
  dim: number;
  tafsir?: string;
  style?: 'atmospheric' | 'paper' | 'glass';
  tone?: number;
};

// A tafsir long enough that it has to page (English Al-Mukhtasar's words on al-ʿAṣr, repeated for length).
const LONG_TAFSIR = Array.from(
  { length: 4 },
  () =>
    'Allah swears by time, in which people do their good and bad deeds. Every human being is in loss and ruin. Except those who believe and do good deeds, and encourage one another to hold fast to the truth and to be patient upon it. These are the ones who succeed.',
).join(' ');

const CASES: Case[] = [
  { name: 'hafs-916-night', format: '9:16', bg: 0, riwayah: 'hafs', surah: 103, from: 1, to: 3, dim: 0.35 },
  { name: 'hafs-169-sand', format: '16:9', bg: 9, riwayah: 'hafs', surah: 94, from: 5, to: 6, dim: 0 },
  { name: 'warsh-45-sea', format: '4:5', bg: 7, riwayah: 'warsh', surah: 103, from: 1, to: 3, dim: 0.35 },
  { name: 'indopak-11-paper', format: '1:1', bg: 11, riwayah: 'indopak', surah: 112, from: 1, to: 4, dim: 0 },
  { name: 'hafs-916-tafsir', format: '9:16', bg: 1, riwayah: 'hafs', surah: 103, from: 1, to: 3, dim: 0.35, tafsir: LONG_TAFSIR },
  { name: 'hafs-11-long', format: '1:1', bg: 6, riwayah: 'hafs', surah: 2, from: 255, to: 255, dim: 0.35 },
  { name: 'paper-916-light', format: '9:16', bg: 0, riwayah: 'hafs', surah: 39, from: 53, to: 53, dim: 0, style: 'paper' },
  { name: 'paper-45-dark', format: '4:5', bg: 0, riwayah: 'warsh', surah: 103, from: 1, to: 3, dim: 0, style: 'paper', tone: 1 },
  { name: 'glass-916-dawn', format: '9:16', bg: 1, riwayah: 'hafs', surah: 94, from: 5, to: 6, dim: 0.45, style: 'glass' },
  { name: 'glass-169-lattice', format: '16:9', bg: 10, riwayah: 'hafs', surah: 103, from: 1, to: 3, dim: 0.5, style: 'glass' },
  { name: 'hafs-916-pages', format: '9:16', bg: 3, riwayah: 'hafs', surah: 103, from: 1, to: 3, dim: 0.35, tafsir: `${LONG_TAFSIR} ${LONG_TAFSIR} ${LONG_TAFSIR}` },
];

const TRANSLATION: Record<string, string> = {
  '103': 'By time, indeed, mankind is in loss, except for those who have believed and done righteous deeds and advised each other to truth and advised each other to patience.',
  '94': 'For indeed, with hardship will be ease. Indeed, with hardship will be ease.',
  '112': 'Say, "He is Allah, [who is] One, Allah, the Eternal Refuge. He neither begets nor is born, nor is there to Him any equivalent."',
  '2': 'Allah - there is no deity except Him, the Ever-Living, the Sustainer of [all] existence. Neither drowsiness overtakes Him nor sleep. To Him belongs whatever is in the heavens and whatever is on the earth. Who is it that can intercede with Him except by His permission? He knows what is [presently] before them and what will be after them, and they encompass not a thing of His knowledge except for what He wills. His Kursi extends over the heavens and the earth, and their preservation tires Him not. And He is the Most High, the Most Great.',
};

function Page({ c, page, n, content, result, onReady }: { c: Case; page: number; n: number; content: CardContent; result: FitResult; onReady: (name: string, view: ViewEl, fit: unknown) => void }) {
  const [choice, setChoice] = useState<ToneChoice | null>(null);
  const [blocks, setBlocks] = useState<CardBlocks | null>(null);
  const ref = useRef<ViewEl>(null);
  const fmt = CARD_FORMATS[c.format];
  const bg = GENERATED_BACKGROUNDS[c.bg] ?? firstBackground();
  const type = result.kind === 'tooLong' ? undefined : result.type;

  const layers: Layer[] = [];
  if (blocks?.arabic) layers.push({ box: blocks.arabic, ink: INK.arabic, min: CONTRAST.arabic });
  if (blocks?.translation) layers.push({ box: blocks.translation, ink: INK.translation, min: CONTRAST.body });
  if (blocks?.tafsir) layers.push({ box: blocks.tafsir, ink: INK.tafsir, min: CONTRAST.body });
  if (blocks) layers.push({ box: blocks.credits, ink: INK.credits, min: CONTRAST.body });
  const block: Box | undefined = blocks ? textBlock(layers.map(l => l.box)) : undefined;

  useEffect(() => {
    if (!blocks || !block) return;
    const ground = c.style === 'paper' ? paperGround(c.tone ?? 0) : bg;
    setChoice(chooseTone(c.tone ?? 'auto', { bg: ground, dim: c.style === 'paper' ? 0 : c.dim, block, blurPx: 0, card: fmt }, layers));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocks]);

  useEffect(() => {
    if (choice && ref.current) setTimeout(() => ref.current && onReady(`${c.name}-${page + 1}of${n}`, ref.current, result), 1500);
  }, [choice, c.name, n, onReady, page, result]);

  const inkOf = (box: Box | null | undefined) => (box ? choice?.inks[layers.findIndex(l => l.box === box)] : undefined);
  return (
    <View ref={ref} collapsable={false} style={{ width: fmt.w / RATIO, height: fmt.h / RATIO, marginBottom: 8 }}>
      <CardView
        width={fmt.w / RATIO}
        height={fmt.h / RATIO}
        exportWidth={fmt.w}
        background={{ kind: 'generated', bg }}
        dim={c.dim}
        blur={0}
        tone={choice?.tone ?? 1}
        inks={{ arabic: inkOf(blocks?.arabic), translation: inkOf(blocks?.translation), tafsir: inkOf(blocks?.tafsir) }}
        shadow={choice?.shadow}
        style={c.style}
        content={content}
        type={type}
        block={block}
        onBlocks={b => setBlocks(prev => prev ?? b)}
      />
    </View>
  );
}

function OneCase({ c, onReady }: { c: Case; onReady: (name: string, view: ViewEl, fit: unknown) => void }) {
  const [content, setContent] = useState<CardContent | null>(null);
  const fmt = CARD_FORMATS[c.format];

  useEffect(() => {
    (async () => {
      await hydrateRiwayahData();
      if (c.riwayah !== 'hafs' && !(riwayahAyahText(c.riwayah, c.surah, c.from) && riwayahTextFontFamily(c.riwayah))) {
        await downloadRiwayah(c.riwayah, { direct: RIWAYAT.find(r => r.id === c.riwayah)?.source?.direct }).promise;
        await hydrateRiwayahData();
      }
      const hafs = c.riwayah === 'hafs' ? (await loadSurah(c.surah))?.arabic ?? [] : [];
      const arabic = [];
      for (let a = c.from; a <= c.to; a++) {
        arabic.push({ ayah: a, text: cardArabic(c.surah, a, riwayahAyahText(c.riwayah, c.surah, a) ?? hafs[a - 1] ?? '') });
      }
      setContent({
        surah: c.surah,
        arabic,
        arabicFont: c.riwayah === 'hafs' ? null : riwayahTextFontFamily(c.riwayah),
        faceMark: riwayahById(c.riwayah).render === 'unicode-lines',
        translation: { text: TRANSLATION[String(c.surah)] ?? '', rtl: false },
        tafsir: c.tafsir ? { text: c.tafsir, rtl: false } : null,
        credits: [`${c.surah}:${c.from}–${c.to} · ${c.riwayah}`, 'Sahih International · Tanzil Project'],
      });
    })();
  }, [c]);

  const fit = useCardFit({ width: fmt.w / RATIO, height: fmt.h / RATIO, exportWidth: fmt.w, content: content ?? { arabic: [], arabicFont: null, credits: [] } });
  if (!content) return null;
  const pages = fit.result ? pagesOf(content, fit.result) : [];
  return (
    <View>
      {fit.measurer}
      {fit.result
        ? pages.map((p, i) => <Page key={i} c={c} page={i} n={pages.length} content={p} result={fit.result!} onReady={onReady} />)
        : null}
    </View>
  );
}

export function CardPreviewScreen() {
  const [status, setStatus] = useState('fitting');
  const done = useRef(new Map<string, unknown>());
  const fits = useRef(new Map<string, unknown>());
  const expected = useRef(new Map<string, number>());
  const onReady = useRef(async (name: string, view: ViewEl, fit: unknown) => {
    if (done.current.has(name)) return;
    done.current.set(name, 'capturing');
    const caseName = name.replace(/-\d+of(\d+)$/, '');
    expected.current.set(caseName, Number(name.match(/of(\d+)$/)?.[1] ?? 1));
    fits.current.set(caseName, fit);
    try {
      await ReactNativeBlobUtil.fs.mkdir(OUT).catch(() => undefined);
      const tmp = await captureRef(view, { format: 'png', quality: 1, result: 'tmpfile' });
      const path = `${OUT}/${name}.png`;
      if (await ReactNativeBlobUtil.fs.exists(path)) await ReactNativeBlobUtil.fs.unlink(path);
      await ReactNativeBlobUtil.fs.cp(tmp.replace(/^file:\/\//, ''), path);
      done.current.set(name, path);
    } catch (e) {
      done.current.set(name, `failed: ${String(e)}`);
    }
    const total = [...expected.current.values()].reduce((a, b) => a + b, 0);
    const captured = [...done.current.values()].filter(v => v !== 'capturing').length;
    if (expected.current.size === CASES.length && captured === total) {
      const result = { platform: Platform.OS, version: Platform.Version, fits: Object.fromEntries(fits.current), shots: Object.fromEntries(done.current) };
      await ReactNativeBlobUtil.fs.writeFile(`${OUT}/result.json`, JSON.stringify(result, null, 1), 'utf8');
      console.log('CARDPREVIEW', 'done', JSON.stringify({ fits: result.fits, n: captured }));
      setStatus('done');
    }
  }).current;

  return (
    <ScrollView>
      <Text style={{ padding: 12 }}>CARDPREVIEW {status}</Text>
      <ScrollView horizontal>
        <View>
          {CASES.map(c => (
            <OneCase key={c.name} c={c} onReady={onReady} />
          ))}
        </View>
      </ScrollView>
    </ScrollView>
  );
}
