/**
 * §4.3 of docs/daily-cards-plan.md: the fitting's arithmetic. Where words
 * land is measured on a device (the fit sweep); this holds the decisions.
 */
import { MAX_PAGES, TEXT_BLOCK_MAX, TYPE_FLOOR } from '../src/daily/constants';
import { decide, sentenceEnds, START_TYPE, tafsirPages, textRoom, typeSteps, type Line } from '../src/daily/card/fit';

describe('the steps', () => {
  const steps = typeSteps();
  it('start at the starting sizes, shrink every time, and end at the floors', () => {
    expect(steps[0]).toEqual(START_TYPE);
    for (let i = 1; i < steps.length; i++) {
      const a = steps[i - 1];
      const b = steps[i];
      expect(b.arabic <= a.arabic && b.translation <= a.translation && b.tafsir <= a.tafsir).toBe(true);
      expect(JSON.stringify(b)).not.toBe(JSON.stringify(a));
    }
    expect(steps[steps.length - 1]).toEqual({ arabic: TYPE_FLOOR.arabic, translation: TYPE_FLOOR.translation, tafsir: TYPE_FLOOR.tafsir, credits: TYPE_FLOOR.credits });
  });
  it('keep the Arabic about twice the translation until a floor stops it', () => {
    for (const s of steps.slice(0, 3)) expect(s.arabic / s.translation).toBeCloseTo(2, 0);
  });
  it('never give the text more than TEXT_BLOCK_MAX of the card', () => {
    expect(textRoom(10_000, 1000)).toBe(TEXT_BLOCK_MAX * 1000);
    expect(textRoom(500, 1000)).toBe(500);
  });
});

describe('sentence ends', () => {
  it('end after the mark and any closing quote, in every script the app has', () => {
    const t = 'He said: "Be patient." Then he left! Did he? Yes.';
    expect(sentenceEnds(t).map(e => t.slice(0, e).slice(-3))).toEqual(['t."', 'ft!', 'he?', 'es.']);
    expect(sentenceEnds('قال الله تعالى. ثم قال؟ نعم').length).toBe(3);
    expect(sentenceEnds('یہ ہے۔ وہ ہے۔').length).toBe(2);
    expect(sentenceEnds('他说。好的！').length).toBe(2);
  });
  it('do not break a number, or before a lower-case word', () => {
    expect(sentenceEnds('It is 1.5 cubits long.')).toEqual([22]);
    expect(sentenceEnds('See p. three of it.')).toEqual([19]);
  });
  it('always end at the text’s end', () => {
    expect(sentenceEnds('No mark at the end').pop()).toBe(18);
  });
});

describe('the tafsir’s pages', () => {
  // Ten sentences of ten characters each, one per 20 pt line.
  const sentences = Array.from({ length: 10 }, (_, i) => `Sentence${i}.`).map(s => `${s} `);
  const text = sentences.join('').trimEnd();
  const lines: Line[] = sentences.map(s => ({ text: s, height: 20 }));

  it('split only at sentence ends, each page within the room', () => {
    const pages = tafsirPages(text, lines, 65, 5)!;
    expect(pages.map(p => text.slice(...p).trim().split(' ').length)).toEqual([3, 3, 3, 1]);
    for (const [a, b] of pages) expect(/[.]\s*$/.test(text.slice(a, b))).toBe(true);
    expect(pages.map(p => text.slice(...p)).join('')).toBe(text); // nothing lost, nothing repeated
  });

  it('are refused when one sentence is taller than a page', () => {
    const tall: Line[] = [{ text: 'One very long sentence that runs over three lines. ', height: 60 }];
    expect(tafsirPages('One very long sentence that runs over three lines.', tall, 40, 5)).toBeNull();
  });

  it('are refused past the page limit', () => {
    expect(tafsirPages(text, lines, 25, 5)).toBeNull(); // ten pages
  });
});

describe('the decision', () => {
  const steps = typeSteps();
  const n = steps.length;
  const fill = (v: number | undefined) => Array(n).fill(v);

  it('takes the first step at which the whole card fits', () => {
    const whole = steps.map((_, i) => 900 - i * 60);
    const r = decide({ steps, room: 700, whole, main: fill(undefined), hasTafsir: true });
    expect(r).toEqual({ kind: 'one', type: steps[4] });
  });

  it('asks for more measuring before it decides', () => {
    expect(decide({ steps, room: 700, whole: [900, undefined], main: [], hasTafsir: true })).toBe('measure-more');
  });

  it('pages the tafsir when only the ayat fit, and refuses an edition that needs too many pages', () => {
    const whole = fill(2000);
    const main = fill(500);
    expect(decide({ steps, room: 700, whole, main, hasTafsir: true, paged: () => [[0, 10], [10, 20]] })).toEqual({ kind: 'pages', type: steps[0], tafsir: [[0, 10], [10, 20]] });
    const many = Array.from({ length: MAX_PAGES }, (_, i) => [i, i + 1] as [number, number]);
    expect(decide({ steps, room: 700, whole, main, hasTafsir: true, paged: () => many })).toEqual({ kind: 'tafsirTooLong', type: steps[0] });
    expect(decide({ steps, room: 700, whole, main, hasTafsir: true, paged: () => null })).toEqual({ kind: 'tafsirTooLong', type: steps[0] });
  });

  it('says when even the ayat do not fit at the floors', () => {
    expect(decide({ steps, room: 700, whole: fill(2000), main: fill(900), hasTafsir: true, paged: () => [] })).toEqual({ kind: 'tooLong' });
    expect(decide({ steps, room: 700, whole: fill(2000), main: fill(undefined), hasTafsir: false })).toEqual({ kind: 'tooLong' });
  });
});

import { pagesOf } from '../src/daily/card/useCardFit';

describe('the pages a fit makes', () => {
  const content = {
    surah: 103,
    arabic: [{ ayah: 1, text: 'وَٱلْعَصْرِ' }],
    arabicFont: null,
    translation: { text: 'By time.', rtl: false },
    tafsir: { text: 'One. Two. Three.', rtl: false },
    credits: ['Al-ʿAṣr · 103:1'],
  };
  it('puts the ayat and translation on page 1 and the tafsir after it, untouched, with the credits on every page', () => {
    const pages = pagesOf(content, { kind: 'pages', type: typeSteps()[0], tafsir: [[0, 5], [5, 16]] });
    expect(pages).toHaveLength(3);
    expect(pages[0]).toMatchObject({ surah: 103, tafsir: null, translation: content.translation });
    expect(pages.slice(1).map(p => p.tafsir?.text)).toEqual(['One.', 'Two. Three.']);
    for (const p of pages.slice(1)) expect(p).toMatchObject({ arabic: [], translation: null, credits: content.credits, surah: undefined });
  });
  it('drops the tafsir rather than cutting it when the edition needs too many pages', () => {
    expect(pagesOf(content, { kind: 'tafsirTooLong', type: typeSteps()[0] })).toEqual([{ ...content, tafsir: null }]);
  });
  it('keeps one card whole', () => {
    expect(pagesOf(content, { kind: 'one', type: typeSteps()[0] })).toEqual([content]);
  });
});
