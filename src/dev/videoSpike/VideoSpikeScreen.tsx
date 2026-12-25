/**
 * Development only: the Android encoder spike (docs/daily-cards-plan.md
 * §12.10 step 1a). Not in release builds (RootNavigator registers it under
 * `__DEV__`); reached by `mihrab://dev/video-spike`.
 *
 * It draws what the real pipeline will hand the encoder, at the export's
 * size: a background (a generated one, its scrim baked in), a text layer
 * with two screens, and a word-sized layer whose picture changes three
 * times. It fetches two ayat (103:1–2) through the reader's own audio path,
 * exports 10 s at 1080×1920, and logs `VIDEOSPIKE …` with the time taken.
 */
import React, { useEffect, useRef, useState } from 'react';
import { PixelRatio, ScrollView, StyleSheet, Text, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { GeneratedBackgroundView } from '../../daily/card/GeneratedBackgroundView';
import { firstBackground, GENERATED_BACKGROUNDS } from '../../daily/generated';
import type { CardVideoJob, CardVideoResult } from '../../daily/video/job';
import NativeMihrabCardVideo from '../../native/specs/NativeMihrabCardVideo';
import { prefetchAyahAudio } from '../../quran/audio/audioStore';
import { DEFAULT_RECITER_ID } from '../../quran/audio/reciters';

const W = 1080;
const H = 1920;
const WORD_W = 360;
const WORD_H = 160;

type ViewEl = React.ComponentRef<typeof View>;

export function VideoSpikeScreen() {
  const ratio = PixelRatio.get();
  const bgRef = useRef<ViewEl>(null);
  const s1 = useRef<ViewEl>(null);
  const s2 = useRef<ViewEl>(null);
  const w1 = useRef<ViewEl>(null);
  const w2 = useRef<ViewEl>(null);
  const w3 = useRef<ViewEl>(null);
  const [log, setLog] = useState<string[]>([]);
  const say = (m: string) => {
    console.log(`VIDEOSPIKE ${m}`);
    setLog(l => [...l, m]);
  };

  useEffect(() => {
    const timer = setTimeout(async () => {
      try {
        if (!NativeMihrabCardVideo) throw new Error('no MihrabCardVideo module');
        const video = NativeMihrabCardVideo;
        const shot = async (ref: React.RefObject<ViewEl | null>) =>
          (await captureRef(ref.current!, { format: 'png', quality: 1, result: 'tmpfile' })).replace(/^file:\/\//, '');
        const bg = await shot(bgRef);
        const p1 = await shot(s1);
        const p2 = await shot(s2);
        const q1 = await shot(w1);
        const q2 = await shot(w2);
        const q3 = await shot(w3);
        say('pictures ready');
        const a1 = await prefetchAyahAudio(DEFAULT_RECITER_ID, 103, 1);
        const a2 = await prefetchAyahAudio(DEFAULT_RECITER_ID, 103, 2);
        if (!a1 || !a2) throw new Error('audio not fetched');
        say(`audio ${a1} ${a2}`);
        const job: CardVideoJob = {
          width: W,
          height: H,
          fps: 30,
          durationMs: 10000,
          background: { path: bg, from: { scale: 1.0, x: 0, y: 0 }, to: { scale: 1.08, x: 0.02, y: -0.02 } },
          layers: [
            [
              { path: p1, startMs: 0, endMs: 5000, x: 0, y: 0 },
              { path: p2, startMs: 5000, endMs: 10000, x: 0, y: 0 },
            ],
            [
              { path: q1, startMs: 500, endMs: 2000, x: 360, y: 1300 },
              { path: q2, startMs: 2000, endMs: 3500, x: 360, y: 1300 },
              { path: q3, startMs: 5500, endMs: 8000, x: 360, y: 1300 },
            ],
          ],
          audio: [a1, a2],
          name: 'video-spike.mp4',
        };
        say('export start');
        const poll = setInterval(() => {
          void video.progress().then(p => {
            if (p >= 0) say(`progress ${p}`);
          });
        }, 1000);
        try {
          const r = (await video.make(JSON.stringify(job))) as CardVideoResult;
          say(`done ${JSON.stringify(r)}`);
        } finally {
          clearInterval(poll);
        }
      } catch (e) {
        say(`failed ${e instanceof Error ? e.message : String(e)}`);
      }
    }, 1500);
    return () => clearTimeout(timer);
  }, []);

  const bgDef = GENERATED_BACKGROUNDS.find(b => b.id === 'g-indigo') ?? firstBackground();
  const pt = (px: number) => px / ratio;
  const screen = (text: string) => (
    <View style={[styles.full, { width: pt(W), height: pt(H) }]}>
      <Text style={[styles.arabic, { fontSize: pt(96), lineHeight: pt(190) }]}>{text}</Text>
    </View>
  );
  const word = (text: string) => (
    <View style={[styles.word, { width: pt(WORD_W), height: pt(WORD_H), borderRadius: pt(24) }]}>
      <Text style={[styles.wordText, { fontSize: pt(72) }]}>{text}</Text>
    </View>
  );

  return (
    <ScrollView>
      {log.map((l, i) => (
        <Text key={i} style={styles.log}>
          {l}
        </Text>
      ))}
      {/* Off the screen's edge, laid out at the export's size. Every captured
          view has an explicit size: in a right-to-left app a wrapper without
          one stretched to the stage's width and put the word at its far end,
          off the frame (the first iOS run). */}
      <View style={styles.stage} pointerEvents="none">
        <View ref={bgRef} collapsable={false} style={{ width: pt(W), height: pt(H) }}>
          <GeneratedBackgroundView bg={bgDef} width={pt(W)} height={pt(H)} />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: bgDef.scrim, opacity: 0.35 }]} />
        </View>
        <View ref={s1} collapsable={false} style={{ width: pt(W), height: pt(H) }}>
          {screen('وَٱلْعَصْرِ')}
        </View>
        <View ref={s2} collapsable={false} style={{ width: pt(W), height: pt(H) }}>
          {screen('إِنَّ ٱلْإِنسَـٰنَ لَفِى خُسْرٍ')}
        </View>
        <View ref={w1} collapsable={false} style={{ width: pt(WORD_W), height: pt(WORD_H) }}>
          {word('one')}
        </View>
        <View ref={w2} collapsable={false} style={{ width: pt(WORD_W), height: pt(WORD_H) }}>
          {word('two')}
        </View>
        <View ref={w3} collapsable={false} style={{ width: pt(WORD_W), height: pt(WORD_H) }}>
          {word('three')}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  stage: { position: 'absolute', left: 10000, top: 0 },
  full: { alignItems: 'center', justifyContent: 'center', backgroundColor: 'transparent' },
  arabic: { color: '#fff', textAlign: 'center', writingDirection: 'rtl' },
  word: { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,214,120,0.9)' },
  wordText: { color: '#222' },
  log: { fontSize: 12, padding: 4 },
});
