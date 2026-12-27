/**
 * The card's structure (docs/daily-cards-plan.md §12.6 step 4). Jest cannot
 * lay out or draw (§12.12), so this holds what the layout rests on; where
 * the words land is checked on the emulator and simulator.
 */
import React from 'react';
import { I18nManager, StyleSheet, Text, View } from 'react-native';
import { act, create, type ReactTestInstance } from '../jest/tree';

import { CardView, SILENT_MS, type CardContent } from '../src/daily/card/CardView';
import { GENERATED_BACKGROUNDS } from '../src/daily/generated';

const content: CardContent = {
  surah: 103,
  arabic: [
    { ayah: 1, text: 'وَٱلْعَصْرِ' },
    { ayah: 2, text: 'إِنَّ ٱلْإِنسَٰنَ لَفِى خُسْرٍ' },
  ],
  arabicFont: null,
  translation: { text: 'By time, indeed mankind is in loss', rtl: false },
  tafsir: null,
  credits: ['Al-ʿAṣr · 103:1–2', 'Sahih International · Tanzil Project'],
};

function render(c: CardContent, appRtl: boolean) {
  I18nManager.isRTL = appRtl;
  let r!: ReturnType<typeof create>;
  act(() => {
    r = create(
      <View style={{ direction: appRtl ? 'rtl' : 'ltr' }}>
        <CardView width={360} height={640} exportWidth={1080} background={{ kind: 'generated', bg: GENERATED_BACKGROUNDS[0] }} dim={0.35} blur={0} tone={1} content={c} />
      </View>,
    );
  });
  return r;
}

const flat = (n: ReactTestInstance) => StyleSheet.flatten(n.props.style) ?? {};
const textOf = (n: ReactTestInstance): string =>
  n.children.map(ch => (typeof ch === 'string' ? ch : textOf(ch))).join('');

function arabicRow(root: ReactTestInstance) {
  return root.findAll(n => n.type === View && flat(n).alignItems === 'baseline')[0];
}

/** The word Texts: the ones that set a size (a mark rides inside with only its face). */
const wordsOf = (row: ReactTestInstance) => row.findAll(n => n.type === Text && flat(n).fontSize != null);

afterAll(() => {
  I18nManager.isRTL = false;
});

describe('the Arabic, word by word', () => {
  it('is a right-to-left row of its own, aligned on the baseline, never row-reverse', () => {
    const root = render(content, false).root;
    const row = arabicRow(root);
    expect(flat(row)).toMatchObject({ direction: 'rtl', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline' });
    expect(root.findAll(n => flat(n).flexDirection === 'row-reverse')).toHaveLength(0);
  });

  it('gives every word its own Text with its trailing space, and the mark to each ayah’s last word', () => {
    const row = arabicRow(render(content, false).root);
    const ws = wordsOf(row);
    expect(ws).toHaveLength(5);
    const texts = ws.map(textOf);
    expect(texts[0].startsWith('وَٱلْعَصْرِ')).toBe(true);
    expect(texts[0]).toMatch(/۝|[-]/); // ayah 1's mark (the Android medallion is in the PUA)
    expect(texts[1]).toBe('إِنَّ ');
    expect(texts[4].endsWith(' ')).toBe(false); // the last word carries no space
  });

  it('draws the face\u2019s own medallion only where the reader\u2019s page does (IndoPak, D41)', () => {
    const indopak = arabicRow(render({ ...content, arabicFont: 'DigitalKhatt IndoPak', faceMark: true }, false).root);
    const first = wordsOf(indopak)[0];
    expect(textOf(first)).toContain('\u202E\u06DD');
    expect(flat(first).fontFamily).toBe('DigitalKhatt IndoPak');
    // Warsh's face does not shape U+06DD and a number into one medallion: the app's mark.
    const warsh = arabicRow(render({ ...content, arabicFont: 'KFGQPC Warsh Uthmanic Script' }, false).root);
    expect(textOf(wordsOf(warsh)[0])).not.toContain('\u202E');
  });

  it('lays out the same under an English app and an Arabic one', () => {
    const ltr = JSON.stringify(render(content, false).root.findByType(CardView).props);
    const rtl = JSON.stringify(render(content, true).root.findByType(CardView).props);
    expect(rtl).toBe(ltr);
    const a = render(content, false).toJSON() as { children: unknown[] };
    const b = render(content, true).toJSON() as { children: unknown[] };
    expect(JSON.stringify(b.children)).toBe(JSON.stringify(a.children));
  });
});

describe('the rest of the card', () => {
  it('sets the translation’s direction from its edition', () => {
    const root = render({ ...content, translation: { text: 'بے شک انسان', rtl: true } }, false).root;
    const t = root.findAll(n => n.type === Text && textOf(n) === 'بے شک انسان')[0];
    expect(flat(t).writingDirection).toBe('rtl');
  });

  it('draws every credit line and the wordmark, and nothing for what is not shown', () => {
    const root = render({ ...content, translation: null }, false).root;
    const all = root.findAll(n => n.type === Text).map(textOf);
    for (const line of content.credits) expect(all).toContain(line);
    expect(all).toContain('Mihrab');
    expect(all.some(t => t.includes('By time'))).toBe(false);
  });

  it('draws no surah name on a hadith card', () => {
    const root = render({ ...content, surah: undefined, arabic: [{ ayah: 0, text: 'إنما الأعمال بالنيات' }] }, false).root;
    expect(root.findAll(n => n.type === Text && flat(n).fontFamily === 'SurahNames')).toHaveLength(0);
  });
});

import { GeneratedBackgroundView } from '../src/daily/card/GeneratedBackgroundView';
import { paperGround, PAPER } from '../src/daily/card/paper';
import { chooseTone, luminanceOf } from '../src/daily/card/readability';

describe('the three styles (§4.6)', () => {
  function renderStyle(style: 'atmospheric' | 'paper' | 'glass', tone = 1) {
    let r!: ReturnType<typeof create>;
    act(() => {
      r = create(
        <CardView width={360} height={640} exportWidth={1080} background={{ kind: 'generated', bg: GENERATED_BACKGROUNDS[0] }} dim={0.35} blur={0} tone={tone} content={content} style={style} />,
      );
    });
    return r.root;
  }

  it('Atmospheric draws the picture full-bleed', () => {
    expect(renderStyle('atmospheric').findAllByType(GeneratedBackgroundView)).toHaveLength(1);
  });

  it('Paper draws no picture: parchment under dark text, obsidian under light, inside a double frame', () => {
    const dark = renderStyle('paper', 0);
    expect(dark.findAllByType(GeneratedBackgroundView)).toHaveLength(0);
    expect(dark.findAll(n => flat(n).backgroundColor === PAPER.parchment).length).toBeGreaterThan(0);
    expect(dark.findAll(n => flat(n).borderWidth != null && flat(n).left != null && n.type === View)).toHaveLength(2);
    const light = renderStyle('paper', 1);
    expect(light.findAll(n => flat(n).backgroundColor === PAPER.obsidian).length).toBeGreaterThan(0);
  });

  it('Soft Glass keeps the picture sharp and draws it again, frosted, in the panel behind the text', () => {
    expect(renderStyle('glass').findAllByType(GeneratedBackgroundView)).toHaveLength(2);
  });

  it('measures Paper as its own ground: auto is black on parchment, and a light tone reads on obsidian', () => {
    const block = { x: 0.1, y: 0.2, w: 0.8, h: 0.6 };
    const layers = [{ box: block, ink: 0.88, min: 4.5 }];
    const card = { w: 1080, h: 1920 };
    expect(chooseTone('auto', { bg: paperGround(0), dim: 0, block, blurPx: 0, card }, layers).tone).toBe(0);
    expect(chooseTone(0.9, { bg: paperGround(0.9), dim: 0, block, blurPx: 0, card }, layers)).toMatchObject({ tone: 0.9, moved: false });
    expect(luminanceOf(PAPER.parchment)).toBeGreaterThan(0.8);
    expect(luminanceOf(PAPER.obsidian)).toBeLessThan(0.02);
  });
});

describe('a card whose layout is never reported', () => {
  // A Mac, in a wide window: React Native lost every onLayout of the card
  // the text is measured in, and the editor stood empty (2026-12-26).
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const measured = (onMeasure: () => void) => {
    let r!: ReturnType<typeof create>;
    act(() => {
      r = create(
        <CardView width={360} height={640} exportWidth={1080} background={{ kind: 'generated', bg: GENERATED_BACKGROUNDS[0] }} dim={0} blur={0} tone={1} content={content} onMeasure={onMeasure} />,
      );
    });
    return r;
  };
  const listeners = (r: ReturnType<typeof create>) => r.root.findAll(n => n.type === View && typeof n.props.onLayout === 'function');
  const layout = { nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 100 } } };
  const mountOf = (r: ReturnType<typeof create>) => listeners(r)[0].instance ?? listeners(r)[0].props.onLayout;

  it('is mounted again, and measured then', () => {
    const onMeasure = jest.fn();
    const r = measured(onMeasure);
    const first = mountOf(r);
    act(() => jest.advanceTimersByTime(SILENT_MS + 10));
    expect(mountOf(r)).not.toBe(first);
    act(() => listeners(r).forEach(n => n.props.onLayout(layout)));
    act(() => r.root.findAll(n => n.type === Text && typeof n.props.onLayout === 'function').forEach(n => n.props.onLayout(layout)));
    expect(onMeasure).toHaveBeenCalled();
  });

  it('is left alone once it has reported', () => {
    const r = measured(jest.fn());
    act(() => listeners(r).forEach(n => n.props.onLayout(layout)));
    const first = mountOf(r);
    act(() => jest.advanceTimersByTime(SILENT_MS * 100));
    expect(mountOf(r)).toBe(first);
  });
});

describe('the tafsir', () => {
  // Its block sets its own direction, and a phone mirrors `right` inside a
  // right-to-left one: an Arabic tafsir set `right` was against the left edge.
  it.each([
    ['Arabic', true, false],
    ['Arabic', true, true],
    ['English', false, false],
    ['English', false, true],
  ])('in %s starts at its block’s own start, whichever way the app runs', (_name, rtl, appRtl) => {
    const root = render({ ...content, translation: null, tafsir: { text: 'tafsir', rtl } }, appRtl).root;
    const line = root.findAll(n => n.type === Text && textOf(n) === 'tafsir')[0];
    expect(flat(line)).toMatchObject({ textAlign: 'left', writingDirection: rtl ? 'rtl' : 'ltr' });
    expect(root.findAll(n => n.type === View && flat(n).direction === (rtl ? 'rtl' : 'ltr') && textOf(n) === 'tafsir').length).toBeGreaterThan(0);
  });
});
