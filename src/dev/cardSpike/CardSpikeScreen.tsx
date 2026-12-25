/**
 * The daily cards' foundation spike (docs/daily-cards-plan.md §12.6 step 0).
 *
 * Dev builds only (`mihrab://dev/card-spike`). It answers three questions
 * the editor is built on, and writes everything it made to
 * <Documents>/card-spike/ for the Mac to compare (scripts/daily/spike-compare.ts):
 *
 *  1. A bundled WebP loads through `require`, and the same file from a
 *     `file://` path.
 *  2. `captureRef` of a card laid out at export pixels ÷ the pixel ratio
 *     comes out at exactly 1080×1920, and holds the blur, the SVG radial
 *     gradient and the grain tile. Five captures (plain, each effect alone,
 *     all three) so the Mac can tell each effect from the others.
 *  3. Arabic drawn as one run and word by word, on one line so the line
 *     breaks cannot differ, in Ḥafṣ (the bundled face), IndoPak and Warsh,
 *     captured for a pixel comparison. Word by word twice: words carrying
 *     their own trailing space, and words spaced by the face's measured space.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Image, PixelRatio, Platform, ScrollView, Text, View, type TextLayoutEvent } from 'react-native';
import ReactNativeBlobUtil from 'react-native-blob-util';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { captureRef } from 'react-native-view-shot';

import { loadSurah } from '../../quran/quran';
import { downloadRiwayah } from '../../quran/riwayahDownload';
import { hydrateRiwayahData, riwayahAyahText } from '../../quran/riwayahData';
import { RIWAYAT, riwayahTextFontFamily, type RiwayahId } from '../../quran/riwayat';
import { ayahMark, printedMarkText } from '../../quran/MushafUnicodePage';
import { easternNumerals } from '../../quran/pages';
import { FONTS } from '../../theme/typography';

const BACKGROUND = require('./background.webp');
const GRAIN = require('./grain.png');

const RATIO = PixelRatio.get();
const px = (n: number) => n / RATIO;
const CARD_W = px(1080);
const CARD_H = px(1920);
const LINE_W = px(3200);
const FONT = px(64);
/** Room either side, so a glyph that overhangs its advance is never clipped. */
const PAD = px(120);

const OUT = `${ReactNativeBlobUtil.fs.dirs.DocumentDir}/card-spike`;
const SURAH = 103;
const AYAT = [2, 3];

type Effect = 'plain' | 'file' | 'blur' | 'gradient' | 'grain' | 'all';
const EFFECTS: Effect[] = ['plain', 'file', 'blur', 'gradient', 'grain', 'all'];

type Script = { id: RiwayahId; family: string | null; ayat: { n: number; text: string }[]; space?: number; ownMark?: boolean };

/**
 * The ayah-end mark. The app's own (`ayahMark`: AmiriQuran, or on Android
 * the MihrabMedallion face), or — `ownMark` — U+06DD and the number in the
 * line's own face, which shapes them into its medallion (`printedMarkText`).
 */
function mark(s: Script, n: number): { text: string; fontFamily?: string } {
  if (s.ownMark) return { text: `\u00A0${printedMarkText(`\u06DD${easternNumerals(n)}`)}` };
  return ayahMark(n);
}

const log = (...a: unknown[]) => console.log('CARDSPIKE', ...a);

function Card({ effect, fileUri }: { effect: Effect; fileUri: string | null }) {
  const blur = effect === 'blur' || effect === 'all';
  const gradient = effect === 'gradient' || effect === 'all';
  const grain = effect === 'grain' || effect === 'all';
  const source = effect === 'file' ? (fileUri ? { uri: fileUri } : null) : BACKGROUND;
  return (
    <View style={{ width: CARD_W, height: CARD_H, overflow: 'hidden', backgroundColor: '#000' }}>
      {source ? (
        <Image source={source} style={{ position: 'absolute', width: CARD_W, height: CARD_H }} blurRadius={blur ? 24 : 0} />
      ) : null}
      {gradient ? (
        <Svg width={CARD_W} height={CARD_H} style={{ position: 'absolute' }}>
          <Defs>
            <RadialGradient id="v" cx="50%" cy="50%" rx="70%" ry="70%">
              <Stop offset="0" stopColor="#000" stopOpacity="0" />
              <Stop offset="1" stopColor="#000" stopOpacity="0.85" />
            </RadialGradient>
          </Defs>
          <Rect x="0" y="0" width={CARD_W} height={CARD_H} fill="url(#v)" />
        </Svg>
      ) : null}
      {grain ? (
        <Image source={GRAIN} resizeMode="repeat" style={{ position: 'absolute', width: CARD_W, height: CARD_H }} />
      ) : null}
    </View>
  );
}

function words(text: string): string[] {
  return text.trim().split(/\s+/);
}

const lineStyle = (family: string | null) => ({
  fontFamily: family ?? FONTS.arabicQuran,
  fontSize: FONT,
  lineHeight: FONT * 2.1,
  color: '#000',
});

/** One run: every ayah's words, each ayah followed by its mark, in a single Text. */
function RunLine({ s }: { s: Script }) {
  return (
    <View style={{ width: LINE_W, paddingHorizontal: PAD, direction: 'rtl', backgroundColor: '#fff' }}>
      <Text numberOfLines={1} style={[lineStyle(s.family), { writingDirection: 'rtl', textAlign: 'left' }]}>
        {s.ayat.map((a, i) => {
          const m = mark(s, a.n);
          return (
            <Text key={a.n}>
              {i > 0 ? ' ' : ''}
              {a.text}
              <Text style={m.fontFamily ? { fontFamily: m.fontFamily } : null}>{m.text}</Text>
            </Text>
          );
        })}
      </Text>
    </View>
  );
}

/**
 * Word by word in a right-to-left row. `trailing`: each word carries the
 * space after it; otherwise the gap is the face's own space, measured.
 */
function WordLine({ s, trailing, baseline }: { s: Script; trailing: boolean; baseline?: boolean }) {
  const all = s.ayat.flatMap(a => words(a.text).map((w, i, list) => ({ w, mark: i === list.length - 1 ? a.n : 0 })));
  return (
    <View style={{ width: LINE_W, paddingHorizontal: PAD, direction: 'rtl', flexDirection: 'row', flexWrap: 'wrap', alignItems: baseline ? 'baseline' : 'flex-start', backgroundColor: '#fff' }}>
      {all.map((x, i) => {
        const last = i === all.length - 1;
        const m = x.mark ? mark(s, x.mark) : null;
        return (
          <View key={i} style={{ flexDirection: 'row', marginEnd: trailing || last ? 0 : s.space ?? 0 }}>
            <Text style={[lineStyle(s.family), { writingDirection: 'rtl' }]}>
              {x.w}
              {m ? <Text style={m.fontFamily ? { fontFamily: m.fontFamily } : null}>{m.text}</Text> : null}
              {trailing && !last ? ' ' : ''}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

/** The face's space, measured: "ا ا" less "اا" (alef does not join, so the two alefs are drawn alike). */
function SpaceProbe({ family, onSpace }: { family: string | null; onSpace: (w: number) => void }) {
  const widths = useRef<{ a?: number; b?: number }>({});
  const done = () => {
    const { a, b } = widths.current;
    if (a != null && b != null) onSpace(a - b);
  };
  const on = (k: 'a' | 'b') => (e: TextLayoutEvent) => {
    widths.current[k] = e.nativeEvent.lines.reduce((s, l) => s + l.width, 0);
    done();
  };
  return (
    <View style={{ position: 'absolute', opacity: 0, width: LINE_W }}>
      <Text style={lineStyle(family)} onTextLayout={on('a')}>{'ا ا'}</Text>
      <Text style={lineStyle(family)} onTextLayout={on('b')}>{'اا'}</Text>
    </View>
  );
}

async function ensureRiwayah(id: RiwayahId): Promise<string | null> {
  await hydrateRiwayahData();
  if (riwayahAyahText(id, SURAH, AYAT[0] ?? 1) && riwayahTextFontFamily(id)) return null;
  const def = RIWAYAT.find(r => r.id === id);
  const outcome = await downloadRiwayah(id, { direct: def?.source?.direct }).promise;
  await hydrateRiwayahData();
  return outcome.complete ? null : `download ${id}: ${JSON.stringify(outcome)}`;
}

export function CardSpikeScreen() {
  const [status, setStatus] = useState('starting');
  const [fileUri, setFileUri] = useState<string | null>(null);
  const [scripts, setScripts] = useState<Script[]>([]);
  const [spaces, setSpaces] = useState<Record<string, number>>({});
  const refs = useRef(new Map<string, React.ComponentRef<typeof View> | null>());
  const result = useRef<Record<string, unknown>>({ platform: Platform.OS, version: Platform.Version, ratio: RATIO });
  const ran = useRef(false);

  // Step 1: the file:// copy of the bundled WebP, and the three scripts' text.
  useEffect(() => {
    (async () => {
      const notes: string[] = [];
      await ReactNativeBlobUtil.fs.mkdir(OUT).catch(() => undefined);
      try {
        const uri = Image.resolveAssetSource(BACKGROUND)?.uri ?? '';
        const path = `${OUT}/background.webp`;
        // Through RN's fetch: the emulator's NAT cuts RNBlobUtil's streamed
        // downloads ("Download interrupted."), CLAUDE.md §7.
        const blob = await (await fetch(uri)).blob();
        const b64 = await new Promise<string>((res, rej) => {
          const reader = new FileReader();
          reader.onload = () => res(String(reader.result).replace(/^data:[^,]*,/, ''));
          reader.onerror = () => rej(reader.error);
          reader.readAsDataURL(blob);
        });
        if (await ReactNativeBlobUtil.fs.exists(path)) await ReactNativeBlobUtil.fs.unlink(path);
        await ReactNativeBlobUtil.fs.writeFile(path, b64, 'base64');
        const stat = await ReactNativeBlobUtil.fs.stat(path);
        result.current.fileCopyBytes = Number(stat.size);
        setFileUri(`file://${path}`);
      } catch (e) {
        notes.push(`file copy: ${String(e)}`);
        setFileUri(null);
      }
      for (const id of ['indopak', 'warsh'] as RiwayahId[]) {
        setStatus(`fetching ${id}`);
        const err = await ensureRiwayah(id).catch(e => String(e));
        if (err) notes.push(err);
      }
      const hafs = await loadSurah(SURAH);
      const list: Script[] = [
        { id: 'hafs', family: null, ayat: AYAT.map(n => ({ n, text: hafs?.arabic[n - 1] ?? '' })) },
        ...(['indopak', 'warsh'] as RiwayahId[]).map(id => ({
          id,
          family: riwayahTextFontFamily(id),
          ayat: AYAT.map(n => ({ n, text: riwayahAyahText(id, SURAH, n) ?? '' })),
        })),
      ];
      result.current.scripts = list.map(s => ({ id: s.id, family: s.family, words: s.ayat.map(a => words(a.text).length) }));
      result.current.notes = notes;
      setScripts(list);
      setStatus('laying out');
    })().catch(e => {
      log('failed', String(e));
      setStatus(`failed: ${String(e)}`);
    });
  }, []);

  const ready = scripts.length === 3 && scripts.every(s => spaces[s.id] != null);

  // Step 2: capture everything, once laid out and drawn.
  useEffect(() => {
    if (!ready || ran.current) return;
    ran.current = true;
    (async () => {
      await new Promise<void>(r => setTimeout(() => r(), 2500)); // images decoded, fonts in
      const shots: Record<string, { w: number; h: number; path: string } | string> = {};
      for (const [name, view] of refs.current) {
        if (!view) continue;
        setStatus(`capturing ${name}`);
        try {
          const tmp = await captureRef(view, { format: 'png', quality: 1, result: 'tmpfile' });
          const path = `${OUT}/${name}.png`;
          if (await ReactNativeBlobUtil.fs.exists(path)) await ReactNativeBlobUtil.fs.unlink(path);
          await ReactNativeBlobUtil.fs.cp(tmp.replace(/^file:\/\//, ''), path);
          const size = await new Promise<{ w: number; h: number }>((res, rej) =>
            Image.getSize(`file://${path}`, (w, h) => res({ w, h }), rej),
          );
          shots[name] = { ...size, path };
        } catch (e) {
          shots[name] = `failed: ${String(e)}`;
        }
      }
      result.current.shots = shots;
      result.current.spaces = spaces;
      await ReactNativeBlobUtil.fs.writeFile(`${OUT}/result.json`, JSON.stringify(result.current, null, 1), 'utf8');
      log('done', JSON.stringify(result.current));
      setStatus('done');
    })().catch(e => {
      log('failed', String(e));
      setStatus(`failed: ${String(e)}`);
    });
  }, [ready, spaces]);

  const keep = (name: string) => (v: React.ComponentRef<typeof View> | null) => {
    refs.current.set(name, v);
  };
  const onLoad = (name: string) => () => {
    (result.current.loaded ??= {} as Record<string, boolean>);
    (result.current.loaded as Record<string, boolean>)[name] = true;
  };

  return (
    <ScrollView testID="card-spike">
      <Text testID="card-spike-status" style={{ padding: 12, fontSize: 16 }}>CARDSPIKE {status}</Text>
      {/* Load checks: the two sources, small, with onLoad recorded. */}
      <View style={{ flexDirection: 'row', gap: 8, padding: 8 }}>
        <Image source={BACKGROUND} style={{ width: 54, height: 96 }} onLoad={onLoad('require')} onError={e => (result.current.requireError = e.nativeEvent.error)} />
        {fileUri ? (
          <Image source={{ uri: fileUri }} style={{ width: 54, height: 96 }} onLoad={onLoad('file')} onError={e => (result.current.fileError = e.nativeEvent.error)} />
        ) : null}
      </View>
      <ScrollView horizontal>
        <View>
          {EFFECTS.map(e => (
            <View key={e} ref={keep(`card-${e}`)} collapsable={false} style={{ width: CARD_W, height: CARD_H }}>
              <Card effect={e} fileUri={fileUri} />
            </View>
          ))}
          {scripts.map(s => (
            <View key={s.id}>
              <SpaceProbe family={s.family} onSpace={w => setSpaces(p => (p[s.id] != null ? p : { ...p, [s.id]: w }))} />
              {spaces[s.id] != null ? (
                <>
                  <View ref={keep(`text-${s.id}-run`)} collapsable={false} style={{ width: LINE_W }}>
                    <RunLine s={s} />
                  </View>
                  <View ref={keep(`text-${s.id}-words-trailing`)} collapsable={false} style={{ width: LINE_W }}>
                    <WordLine s={s} trailing />
                  </View>
                  <View ref={keep(`text-${s.id}-words-spaced`)} collapsable={false} style={{ width: LINE_W }}>
                    <WordLine s={{ ...s, space: spaces[s.id] }} trailing={false} />
                  </View>
                  <View ref={keep(`text-${s.id}-words-baseline`)} collapsable={false} style={{ width: LINE_W }}>
                    <WordLine s={s} trailing baseline />
                  </View>
                  {s.family ? (
                    <>
                      <View ref={keep(`text-${s.id}-ownrun`)} collapsable={false} style={{ width: LINE_W }}>
                        <RunLine s={{ ...s, ownMark: true }} />
                      </View>
                      <View ref={keep(`text-${s.id}-ownwords`)} collapsable={false} style={{ width: LINE_W }}>
                        <WordLine s={{ ...s, ownMark: true }} trailing />
                      </View>
                    </>
                  ) : null}
                </>
              ) : null}
            </View>
          ))}
        </View>
      </ScrollView>
    </ScrollView>
  );
}

