/**
 * Development only: the fit sweep (docs/daily-cards-plan.md §4.3, §12.6
 * step 11). Not in release builds (RootNavigator registers it under
 * `__DEV__`); reached by `mihrab://dev/fit-sweep?pass=…`.
 *
 * Text can only be measured on a device, in the real fonts. This lays out
 * the day's picks the way the editor does — the same content
 * (`loadCardBase`, `composeCard`), the same size (`exportLayout`), the same
 * fitting (`useCardFit`) — and writes what each one came to.
 *
 * Fit depends on three things, so three passes cover the plan's
 * pick × language × format × riwāyah × edition without multiplying them:
 *   - `lang`:    every pick × each app language's translation × every format, Ḥafṣ;
 *   - `riwayah`: every pick × each riwāyah × every format, English;
 *   - `tafsir`:  every pick × each language's first tafsir edition, 9:16 and 1:1.
 * Query: `pass` (lang | riwayah | tafsir), optional `langs`, `riwayat`,
 * `formats` (comma lists), `limit` (picks) and `tag` (appended to the
 * report's name).
 *
 * Writes `<Documents>/card-fit-<pass>.json` as it goes and logs
 * `FITSWEEP progress n/N` and `FITSWEEP done`. `scripts/daily/fit-summary.js`
 * turns the reports into docs/quran/daily-fit.md.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import ReactNativeBlobUtil from 'react-native-blob-util';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { CARD_FORMATS, type CardFormat } from '../daily/constants';
import { composeCard, loadCardBase } from '../daily/card/cardContent';
import { exportLayout } from '../daily/card/CardExport';
import type { CardContent } from '../daily/card/CardView';
import type { FitResult } from '../daily/card/fit';
import { pagesOf, useCardFit } from '../daily/card/useCardFit';
import { unitInRiwayah } from '../daily/riwayahUnit';
import type { RootStackParamList } from '../navigation/types';
import LIST from '../quran/daily-list.json';
import type { DailyAyahPick } from '../quran/dailyAyah';
import { dailyAyahUnit } from '../quran/dailyAyah';
import { downloadRiwayah } from '../quran/riwayahDownload';
import { hydrateRiwayahData } from '../quran/riwayahData';
import { RIWAYAT, type RiwayahId } from '../quran/riwayat';
import { resolveTafsirEdition } from '../quran/tafsir';
import { defaultEditionForLocale } from '../quran/translations';

type Props = NativeStackScreenProps<RootStackParamList, 'DevFitSweep'>;

const LANGS = ['en', 'sv', 'ar', 'bn', 'de', 'es', 'fr', 'hi', 'id', 'ru', 'tr', 'ur', 'zh'];
const FORMATS = Object.keys(CARD_FORMATS) as CardFormat[];

type Case = { s: number; from: number; to: number; hafsFrom: number; hafsTo: number; lang: string; riwayah: RiwayahId; format: CardFormat; tafsir: boolean };
const keyOf = (c: Case) => `${c.s}:${c.from}-${c.to}|${c.lang}|${c.riwayah}|${c.format}|${c.tafsir ? 't' : ''}`;

type Row = Case & { result: string; arabicPx?: number; pages?: number; widened?: boolean; missing?: boolean; error?: string };

function list(q: string | undefined, all: readonly string[]): string[] {
  return q ? q.split(',').filter(x => all.includes(x)) : [...all];
}

function cases(pass: string, q: Props['route']['params']): Case[] {
  const picks = (LIST.picks as unknown as DailyAyahPick[]).slice(0, q?.limit ? Number(q.limit) : undefined);
  const out: Case[] = [];
  const add = (p: DailyAyahPick, lang: string, riwayah: RiwayahId, format: CardFormat, tafsir: boolean) => {
    const { from, to } = dailyAyahUnit(p);
    const u = unitInRiwayah(riwayah, p.s, from, to);
    out.push({ s: p.s, from: u.from, to: u.to, hafsFrom: from, hafsTo: to, lang, riwayah, format, tafsir });
  };
  const formats = list(q?.formats, FORMATS) as CardFormat[];
  for (const p of picks) {
    if (pass === 'lang') for (const lang of list(q?.langs, LANGS)) for (const f of formats) add(p, lang, 'hafs', f, false);
    if (pass === 'riwayah')
      for (const r of list(q?.riwayat, RIWAYAT.map(x => x.id)) as RiwayahId[]) for (const f of formats) add(p, 'en', r, f, false);
    if (pass === 'tafsir')
      for (const lang of list(q?.langs, LANGS)) for (const f of list(q?.formats, ['9:16', '1:1']) as CardFormat[]) add(p, lang, 'hafs', f, true);
  }
  return out;
}

/** One card, measured by the editor's own fitting; reports when it has an answer. */
function Probe({ content, format, onDone }: { content: CardContent; format: CardFormat; onDone: (r: FitResult) => void }) {
  const fmt = CARD_FORMATS[format];
  const layout = exportLayout(fmt);
  const fit = useCardFit({ width: layout.w, height: layout.h, exportWidth: fmt.w, content });
  const sent = useRef(false);
  useEffect(() => {
    if (fit.result && !sent.current) {
      sent.current = true;
      onDone(fit.result);
    }
  }, [fit.result, onDone]);
  return <View style={{ position: 'absolute', left: 0, top: 0, opacity: 0 }}>{fit.measurer}</View>;
}

export function CardFitSweep({ route }: Props) {
  const pass = route.params?.pass ?? 'lang';
  const all = useMemo(() => cases(pass, route.params), [pass, route.params]);
  const [i, setI] = useState(-1);
  const [content, setContent] = useState<CardContent | null>(null);
  const rows = useRef<Row[]>([]);
  const current = useRef<{ missing?: boolean }>({}).current;
  const [status, setStatus] = useState('preparing');
  // `tag` names a re-run (e.g. the 9:16 cases again after a layout change) apart from the first.
  const path = `${ReactNativeBlobUtil.fs.dirs.DocumentDir}/card-fit-${pass}${route.params?.tag ?? ''}.json`;

  const save = async (done: boolean) => {
    await ReactNativeBlobUtil.fs.writeFile(path, JSON.stringify({ pass, done, total: all.length, rows: rows.current }), 'utf8');
  };

  // The riwāyāt the cases need, downloaded once before the first case.
  useEffect(() => {
    (async () => {
      // An unfinished report from an earlier run is continued, not redone.
      if (!rows.current.length && (await ReactNativeBlobUtil.fs.exists(path))) {
        try {
          const prev = JSON.parse(await ReactNativeBlobUtil.fs.readFile(path, 'utf8'));
          if (prev && !prev.done && Array.isArray(prev.rows)) rows.current = prev.rows;
        } catch {
          // a half-written report: start again
        }
      }
      const need = [...new Set(all.map(c => c.riwayah))].filter(r => r !== 'hafs');
      await hydrateRiwayahData();
      for (const r of need) {
        try {
          await downloadRiwayah(r, { direct: RIWAYAT.find(x => x.id === r)?.source?.direct }).promise;
        } catch (e) {
          console.log(`FITSWEEP download ${r} failed: ${String(e)}`);
        }
      }
      await hydrateRiwayahData();
      console.log(`FITSWEEP start ${pass} ${all.length}`);
      setI(0);
    })().catch(e => console.log(`FITSWEEP failed ${String(e)}`));
  }, [all, pass, path]);

  // Each case: its text, then a fresh probe. A case already measured is
  // skipped: Fast Refresh re-runs the effects when a file the sweep uses
  // changes, and the sweep resumes where it was instead of starting over.
  useEffect(() => {
    if (i < 0) return;
    const measured = new Set(rows.current.map(keyOf));
    let next = i;
    while (next < all.length && measured.has(keyOf(all[next]))) next++;
    if (next !== i) {
      setI(next);
      return;
    }
    if (i >= all.length) {
      void save(true).then(() => console.log(`FITSWEEP done ${pass} ${path}`));
      setStatus('done');
      return;
    }
    const c = all[i];
    let live = true;
    setContent(null);
    (async () => {
      const translationId = defaultEditionForLocale(c.lang);
      const tafsir = resolveTafsirEdition('', c.lang);
      const subject = { kind: 'ayah' as const, surah: c.s, from: c.from, to: c.to };
      const base = await loadCardBase(subject, { riwayah: c.riwayah, translationId, tafsir, language: c.lang });
      if (!live) return;
      if (!base) throw new Error('no text');
      const card = composeCard(subject, base, { translation: true, tafsir: c.tafsir, translationId, tafsirEdition: tafsir, language: c.lang });
      if (c.tafsir && !card.tafsir) {
        rows.current.push({ ...c, result: 'noTafsir', missing: base.missing });
        setI(n => n + 1);
        return;
      }
      current.missing = base.missing;
      setContent(card);
    })().catch(e => {
      rows.current.push({ ...c, result: 'error', error: String(e) });
      setI(n => n + 1);
    });
    // A case that never answers (a download that hangs) is recorded and passed.
    const stuck = setTimeout(() => {
      if (!live) return;
      live = false;
      console.log(`FITSWEEP timeout ${keyOf(c)}`);
      rows.current.push({ ...c, result: 'error', error: 'timeout' });
      setI(n => n + 1);
    }, 30000);
    return () => {
      live = false;
      clearTimeout(stuck);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one case per index
  }, [i]);

  const onDone = (r: FitResult) => {
    const c = all[i];
    if (rows.current.some(x => keyOf(x) === keyOf(c))) return;
    const pages = content && r.kind !== 'tooLong' ? pagesOf(content, r).length : undefined;
    rows.current.push({
      ...c,
      result: r.kind,
      arabicPx: r.kind !== 'tooLong' ? r.type.arabic : undefined,
      pages,
      widened: c.from !== c.hafsFrom || c.to !== c.hafsTo,
      missing: current.missing,
    });
    if (rows.current.length % 25 === 0) {
      console.log(`FITSWEEP progress ${rows.current.length}/${all.length}`);
      void save(false);
    }
    setStatus(`${rows.current.length}/${all.length}`);
    setI(n => n + 1);
  };

  return (
    <ScrollView>
      <Text style={{ padding: 12 }}>
        Fit sweep · {pass} · {status}
      </Text>
      {content && i >= 0 && i < all.length ? <Probe key={i} content={content} format={all[i].format} onDone={onDone} /> : null}
    </ScrollView>
  );
}
