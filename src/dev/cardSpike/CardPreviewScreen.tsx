/**
 * Dev builds only (`mihrab://dev/card-preview`): CardView laid out at export
 * size over the generated backgrounds, in Ḥafṣ, IndoPak and Warsh, portrait
 * and landscape, with the tone chosen by §5 from where the text landed;
 * each captured to <Documents>/card-preview/ for looking at on the Mac.
 * A check that the card draws as designed, not a test: jest holds the
 * structure, this shows the pixels.
 */
import React, { useEffect, useRef, useState } from 'react';
import { PixelRatio, Platform, ScrollView, Text, View } from 'react-native';
import ReactNativeBlobUtil from 'react-native-blob-util';
import { captureRef } from 'react-native-view-shot';

import { CARD_FORMATS, CONTRAST, INK } from '../../daily/constants';
import { CardView, type CardBlocks, type CardContent } from '../../daily/card/CardView';
import { cardArabic } from '../../daily/card/cardText';
import { chooseTone, textBlock, type Layer, type ToneChoice } from '../../daily/card/readability';
import { GENERATED_BACKGROUNDS } from '../../daily/generated';
import { loadSurah } from '../../quran/quran';
import { downloadRiwayah } from '../../quran/riwayahDownload';
import { hydrateRiwayahData, riwayahAyahText } from '../../quran/riwayahData';
import { RIWAYAT, riwayahById, riwayahTextFontFamily, type RiwayahId } from '../../quran/riwayat';

const OUT = `${ReactNativeBlobUtil.fs.dirs.DocumentDir}/card-preview`;
const RATIO = PixelRatio.get();

type ViewEl = React.ComponentRef<typeof View>;

type Case = { name: string; format: keyof typeof CARD_FORMATS; bg: number; riwayah: RiwayahId; surah: number; from: number; to: number; dim: number };

const CASES: Case[] = [
  { name: 'hafs-916-night', format: '9:16', bg: 0, riwayah: 'hafs', surah: 103, from: 1, to: 3, dim: 0.35 },
  { name: 'hafs-169-sand', format: '16:9', bg: 9, riwayah: 'hafs', surah: 94, from: 5, to: 6, dim: 0 },
  { name: 'warsh-45-sea', format: '4:5', bg: 7, riwayah: 'warsh', surah: 103, from: 1, to: 3, dim: 0.35 },
  { name: 'indopak-11-paper', format: '1:1', bg: 11, riwayah: 'indopak', surah: 112, from: 1, to: 4, dim: 0 },
  { name: 'hafs-916-dawn', format: '9:16', bg: 1, riwayah: 'hafs', surah: 39, from: 53, to: 53, dim: 0.35 },
];

const TRANSLATION: Record<string, string> = {
  '103': 'By time, indeed, mankind is in loss, except for those who have believed and done righteous deeds and advised each other to truth and advised each other to patience.',
  '94': 'For indeed, with hardship will be ease. Indeed, with hardship will be ease.',
  '112': 'Say, "He is Allah, [who is] One, Allah, the Eternal Refuge. He neither begets nor is born, nor is there to Him any equivalent."',
  '39': 'Say, "O My servants who have transgressed against themselves, do not despair of the mercy of Allah. Indeed, Allah forgives all sins. Indeed, it is He who is the Forgiving, the Merciful."',
};

function OneCard({ c, onReady }: { c: Case; onReady: (name: string, view: ViewEl) => void }) {
  const [content, setContent] = useState<CardContent | null>(null);
  const [choice, setChoice] = useState<ToneChoice | null>(null);
  const [blocks, setBlocks] = useState<CardBlocks | null>(null);
  const ref = useRef<ViewEl>(null);
  const fmt = CARD_FORMATS[c.format];
  const bg = GENERATED_BACKGROUNDS[c.bg];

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
        translation: { text: TRANSLATION[String(c.surah)], rtl: false },
        tafsir: null,
        credits: [`${c.surah}:${c.from}–${c.to} · ${c.riwayah}`, 'Sahih International · Tanzil Project'],
      });
    })();
  }, [c]);

  useEffect(() => {
    if (!blocks) return;
    const layers: Layer[] = [
      { box: blocks.arabic, ink: INK.arabic, min: CONTRAST.arabic },
      ...(blocks.translation ? [{ box: blocks.translation, ink: INK.translation, min: CONTRAST.body }] : []),
      { box: blocks.credits, ink: INK.credits, min: CONTRAST.body },
    ];
    const block = textBlock(layers.map(l => l.box));
    setChoice(chooseTone('auto', { bg, dim: c.dim, block, blurPx: 0, card: fmt }, layers));
  }, [blocks, bg, c.dim, fmt]);

  useEffect(() => {
    if (choice && ref.current) setTimeout(() => ref.current && onReady(c.name, ref.current), 1500);
  }, [choice, c.name, onReady]);

  if (!content) return null;
  const inks = choice ? { arabic: choice.inks[0], translation: blocks?.translation ? choice.inks[1] : undefined } : undefined;
  return (
    <View ref={ref} collapsable={false} style={{ width: fmt.w / RATIO, height: fmt.h / RATIO }}>
      <CardView
        width={fmt.w / RATIO}
        height={fmt.h / RATIO}
        exportWidth={fmt.w}
        background={{ kind: 'generated', bg }}
        dim={c.dim}
        blur={0}
        tone={choice?.tone ?? 1}
        inks={inks as never}
        shadow={choice?.shadow}
        content={content}
        block={blocks ? textBlock([blocks.arabic, blocks.credits, ...(blocks.translation ? [blocks.translation] : [])]) : undefined}
        onBlocks={b => setBlocks(prev => prev ?? b)}
      />
    </View>
  );
}

export function CardPreviewScreen() {
  const [status, setStatus] = useState('laying out');
  const done = useRef(new Map<string, unknown>());
  const onReady = useRef(async (name: string, view: ViewEl) => {
    if (done.current.has(name)) return;
    done.current.set(name, 'capturing');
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
    if (done.current.size === CASES.length) {
      const result = { platform: Platform.OS, version: Platform.Version, shots: Object.fromEntries(done.current) };
      await ReactNativeBlobUtil.fs.writeFile(`${OUT}/result.json`, JSON.stringify(result, null, 1), 'utf8');
      console.log('CARDPREVIEW', 'done', JSON.stringify(result));
      setStatus('done');
    }
  }).current;

  return (
    <ScrollView>
      <Text style={{ padding: 12 }}>CARDPREVIEW {status}</Text>
      <ScrollView horizontal>
        <View>
          {CASES.map(c => (
            <OneCard key={c.name} c={c} onReady={onReady} />
          ))}
        </View>
      </ScrollView>
    </ScrollView>
  );
}
