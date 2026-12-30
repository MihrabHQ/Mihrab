/**
 * Fitting a card on the device (docs/daily-cards-plan.md §4.3, §12.6
 * step 5): the measuring half of `fit.ts`.
 *
 * Text can only be measured by laying it out in the real fonts, so the
 * hook renders the card, unseen, once per step it has to try: first the
 * whole card (with the tafsir, if on) from the largest type down, then, if
 * nothing fits, the Arabic and translation alone, and pages the tafsir from
 * the lines the whole card's layout gave. `decide` makes every choice; this
 * only feeds it measurements. Each trial is a fresh mount (its `key`), so
 * nothing measured for one step leaks into the next.
 *
 * Returns the result (null while measuring) and the element that does the
 * measuring, to be rendered anywhere in the tree: it is invisible and
 * takes no room.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';

import { MAX_PAGES } from '../constants';
import { arabicLayout, CardView, type CardContent, type CardMeasure } from './CardView';
import { decide, lineBreaks, growSteps, tafsirPages, typeSteps, type FitResult, type Line } from './fit';
import { firstBackground } from '../generated';

type Trial = { phase: 'whole' | 'main'; step: number };

/** The Arabic's words and row as a step measured them, for `lineBreaks`: by phase, since page 1 of a paged card is the `main` layout. */
type Rows = Record<string, { words: number[]; row: number }>;
type Measured = { key: string; whole: (number | undefined)[]; main: (number | undefined)[]; lines: (Line[] | null | undefined)[]; room: number | null; rows: Rows };
const empty = (key: string): Measured => ({ key, whole: [], main: [], lines: [], room: null, rows: {} });

type FitOptions = { width: number; height: number; exportWidth: number; content: CardContent };
type Fit = { result: FitResult | null; measurer: React.ReactElement | null };

/**
 * `framed`: the picture has an arch for the words to stand in. They are
 * fitted there first; a text too long for it is fitted to the whole card,
 * as on any other picture, so the arch never costs a reader their card.
 */
export function useCardFit(opts: FitOptions & { framed?: boolean }): Fit {
  const framed = !!opts.framed;
  const inside = useFitIn(opts, true, framed);
  const spilt = !!inside.result && inside.result.kind !== 'one';
  const whole = useFitIn(opts, false, !framed || spilt);
  const result = useMemo((): FitResult | null => {
    const r = inside.result;
    return r?.kind === 'one' ? { kind: 'one', type: { ...r.type, framed: true } } : null;
  }, [inside.result]);
  if (!framed || spilt) return whole;
  return { result, measurer: inside.measurer };
}

function useFitIn(opts: FitOptions, framed: boolean, on: boolean): Fit {
  const { width, height, exportWidth, content } = opts;
  // The larger sizes a short text may take, then the start sizes down to the floors.
  const grown = useMemo(() => growSteps(), []);
  const steps = useMemo(() => [...grown, ...typeSteps()], [grown]);
  // Anything that changes the text or the size starts the measuring over:
  // what was measured is kept under the key it was measured for, and a
  // measurement for another key is never read.
  const contentKey = useMemo(() => JSON.stringify([content, width, height, exportWidth]), [content, width, height, exportWidth]);
  const [measured, setMeasured] = useState<Measured>(() => empty(contentKey));
  const current = measured.key === contentKey ? measured : empty(contentKey);
  const { whole, main, lines, room } = current;
  useEffect(() => {
    setMeasured(m => (m.key === contentKey ? m : empty(contentKey)));
  }, [contentKey]);

  const tafsirText = content.tafsir?.text ?? '';
  const outcome = useMemo(() => {
    if (room == null) return 'measure-more' as const;
    return decide({
      steps,
      room,
      whole,
      main,
      hasTafsir: !!content.tafsir,
      grown: grown.length,
      paged: i => {
        const l = lines[i];
        if (l === undefined) return undefined;
        return l ? tafsirPages(tafsirText, l, room, MAX_PAGES - 1) : null;
      },
    });
  }, [content.tafsir, grown.length, lines, main, room, steps, tafsirText, whole]);

  // What to measure next: the first step whose number the decision is still missing.
  let trial: Trial | null = null;
  if (on && outcome === 'measure-more') {
    const w = whole.findIndex(v => v === undefined);
    const firstWhole = w < 0 ? whole.length : w;
    // `decide` asks for the whole card at every step in turn before it looks
    // at the Arabic and translation alone, and those only from the start sizes.
    if (room == null || firstWhole < steps.length) {
      trial = { phase: 'whole', step: Math.min(firstWhole, steps.length - 1) };
    } else {
      const m = main.findIndex((v, i) => i >= grown.length && v === undefined);
      trial = { phase: 'main', step: m < 0 ? Math.max(main.length, grown.length) : m };
    }
  }

  const onMeasure = (t: Trial, key: string) => (m: CardMeasure) => {
    setMeasured(prev => {
      const cur = prev.key === key ? prev : empty(key);
      if (key !== contentKey) return prev;
      const put = <T,>(arr: T[], v: T) => (arr[t.step] !== undefined ? arr : Object.assign([...arr], { [t.step]: v }));
      const at = `${t.phase}:${t.step}`;
      const rows = cur.rows[at] || !m.words?.length || !m.row ? cur.rows : { ...cur.rows, [at]: { words: m.words, row: m.row } };
      cur.rows = rows;
      return t.phase === 'whole'
        ? { ...cur, room: cur.room ?? m.room, whole: put(cur.whole, m.used as number | undefined), lines: put(cur.lines, m.tafsirLines as Line[] | null | undefined) }
        : { ...cur, room: cur.room ?? m.room, main: put(cur.main, m.used as number | undefined) };
    });
  };

  const measurer =
    trial && trial.step < steps.length ? (
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, opacity: 0 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <CardView
          key={`${contentKey}:${trial.phase}:${trial.step}`}
          width={width}
          height={height}
          exportWidth={exportWidth}
          background={{ kind: 'generated', bg: firstBackground() }}
          dim={0}
          blur={0}
          tone={1}
          content={trial.phase === 'whole' ? content : { ...content, tafsir: null }}
          type={framed ? { ...steps[trial.step]!, framed } : steps[trial.step]}
          onMeasure={onMeasure(trial, contentKey)}
        />
      </View>
    ) : null;

  // The chosen sizes, with the Arabic's lines chosen from what that step measured.
  const rows = current.rows;
  const result = useMemo(() => {
    if (outcome === 'measure-more') return null;
    if (outcome.kind === 'tooLong') return outcome;
    const step = steps.indexOf(outcome.type);
    const measuredAs = rows[`${outcome.kind === 'one' ? 'whole' : 'main'}:${step}`];
    if (!measuredAs) return outcome;
    const { must, stops } = arabicLayout(content);
    if (must.length !== measuredAs.words.length) return outcome;
    const breaks = lineBreaks(measuredAs.words, measuredAs.row, { must, stops });
    return breaks ? { ...outcome, type: { ...outcome.type, breaks } } : outcome;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the text is in contentKey
  }, [outcome, rows, steps, contentKey]);

  return { result, measurer };
}

/** The pages a fit result makes: page 1 the ayat (and translation); the rest the tafsir, one range each. */
export function pagesOf(content: CardContent, result: FitResult): CardContent[] {
  if (result.kind === 'one') return [content];
  if (result.kind !== 'pages' || !content.tafsir) return [{ ...content, tafsir: null }];
  const tafsir = content.tafsir;
  return [
    { ...content, tafsir: null },
    ...result.tafsir.map(([a, b]) => ({
      ...content,
      surah: undefined,
      arabic: [],
      translation: null,
      tafsir: { ...tafsir, text: tafsir.text.slice(a, b).trim() },
    })),
  ];
}
