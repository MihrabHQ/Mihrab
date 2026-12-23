/**
 * How a card's Arabic is set (Dec 2026): pause marks drawn, a short text
 * given larger type, and a few short ayat one to a line.
 */
import { behind, worstContrast } from '../src/daily/card/readability';
import { DIM_DEFAULT } from '../src/daily/constants';
import { findPhoto, isBundled, OPENING_PICTURES } from '../src/daily/photoBackgrounds';
import fs from 'fs';
import path from 'path';

jest.mock('react-native-svg', () => ({ __esModule: true, default: 'Svg', Defs: 'Defs', Path: 'Path', Polygon: 'Polygon', RadialGradient: 'RadialGradient', Rect: 'Rect', Stop: 'Stop' }));

import { arabicLayout, cardWords } from '../src/daily/card/CardView';
import { decide, lineBreaks, GROW, GROW_FILL, growSteps, START_TYPE, typeSteps } from '../src/daily/card/fit';

const src = fs.readFileSync(path.join(__dirname, '..', 'src/daily/card/CardView.tsx'), 'utf8');

describe('a pause mark', () => {
  it('rides with the word it follows, which keeps its own place among the tokens', () => {
    // 29:69 — the mark after سُبُلَنَا is a token of its own in the text.
    const text = 'وَٱلَّذِينَ جَٰهَدُوا۟ فِينَا لَنَهْدِيَنَّهُمْ سُبُلَنَا ۚ وَإِنَّ ٱللَّهَ لَمَعَ ٱلْمُحْسِنِينَ';
    const words = cardWords(text);
    expect(words.map(w => w.w)).toContain('سُبُلَنَا ۚ');
    expect(words.some(w => /^[ۖ-ۭ]+$/.test(w.w))).toBe(false);
    // The video's timings count whitespace tokens: the word after the mark is token 6, not 5.
    expect(words.map(w => w.token)).toEqual([0, 1, 2, 3, 4, 6, 7, 8, 9]);
    // Nothing of the text is lost.
    expect(words.map(w => w.w).join(' ')).toBe(text);
  });

  it('with no word before it stands as it was, and plain text is untouched', () => {
    expect(cardWords('ۚ قُلْ')).toEqual([{ w: 'ۚ', token: 0 }, { w: 'قُلْ', token: 1 }]);
    expect(cardWords('  one  two ')).toEqual([{ w: 'one', token: 0 }, { w: 'two', token: 1 }]);
  });
});

describe('larger type for a short text', () => {
  const grown = growSteps();
  const steps = [...grown, ...typeSteps()];
  const fill = (v: number | undefined) => steps.map(() => v);

  it('is tried largest first, grows the Arabic most, and leaves the tafsir and credits alone', () => {
    expect(grown.map(t => t.arabic)).toEqual(GROW.map(f => Math.round(START_TYPE.arabic * f)));
    for (const t of grown) {
      expect(t.arabic / START_TYPE.arabic).toBeGreaterThan(t.translation / START_TYPE.translation);
      expect(t.translation).toBeGreaterThan(START_TYPE.translation);
      expect([t.tafsir, t.credits]).toEqual([START_TYPE.tafsir, START_TYPE.credits]);
    }
  });

  it('is taken only where the card is then no fuller than GROW_FILL of its room', () => {
    const room = 1000;
    expect(decide({ steps, room, whole: fill(room * GROW_FILL), main: [], hasTafsir: false, grown: grown.length })).toEqual({ kind: 'one', type: grown[0] });
    // Fits the room but would crowd it: the start sizes, as before.
    expect(decide({ steps, room, whole: fill(room * GROW_FILL + 1), main: [], hasTafsir: false, grown: grown.length })).toEqual({ kind: 'one', type: START_TYPE });
  });

  it('is never taken for a word wider than its row, which is measured as not fitting', () => {
    const whole = steps.map((_, i) => (i < 2 ? Infinity : 300));
    expect(decide({ steps, room: 1000, whole, main: [], hasTafsir: false, grown: grown.length })).toEqual({ kind: 'one', type: grown[2] });
    expect(src).toContain('used: tooWide ? Infinity : inner.h');
  });

  it('pages a tafsir from the start sizes, never from a grown one', () => {
    const whole = fill(5000);
    const main = steps.map(() => 500);
    expect(decide({ steps, room: 1000, whole, main, hasTafsir: true, grown: grown.length, paged: () => [[0, 5]] })).toEqual({ kind: 'pages', type: START_TYPE, tafsir: [[0, 5]] });
  });
});

describe('a few short ayat', () => {
  it('are set one to a line, and a long passage is not', () => {
    const { must } = arabicLayout({ arabic: [{ ayah: 5, text: 'فَإِنَّ مَعَ ٱلْعُسْرِ يُسْرًا' }, { ayah: 6, text: 'إِنَّ مَعَ ٱلْعُسْرِ يُسْرًا' }] });
    expect(must).toEqual([false, false, false, true, false, false, false, false]);
    const fatiha = arabicLayout({ arabic: Array.from({ length: 7 }, (_, i) => ({ ayah: i + 1, text: 'كلمة كلمة كلمة' })) });
    expect(fatiha.must.some(Boolean)).toBe(false);
    // …but each of its ayat is somewhere a line may well end.
    expect(fatiha.stops.filter(Boolean)).toHaveLength(7);
  });
});

describe('where the Arabic\'s lines end', () => {
  it('keeps the number of lines and evens them out', () => {
    // Nine words of 100 in a row of 420: as it falls, 4, 4, and one word alone.
    // Chosen: 4, 3, 2 — three lines still, tapering, and no word left by itself.
    expect(lineBreaks(Array(9).fill(100), 420)).toEqual([3, 6]);
  });

  it('ends a line where the sense pauses, when that costs little evenness', () => {
    // Eight words of 100 in a row of 450: 4 and 4 is even. A pause after the third makes it 3 and 5? No: five do not fit.
    const stops = [false, false, true, false, false, false, false, false];
    expect(lineBreaks(Array(8).fill(100), 450, { stops })).toEqual([3]);
    // A pause after the fourth is taken; and one after the fifth is too, though the lines are then 5 and 3 … if five fit.
    expect(lineBreaks(Array(8).fill(100), 560, { stops: [false, false, false, false, true, false, false, false] })).toEqual([4]);
    // Not at any price: a pause after the first word does not make a line of one word and a line that cannot fit.
    expect(lineBreaks(Array(8).fill(100), 450, { stops: [true, false, false, false, false, false, false, false] })).toEqual([3]);
  });

  it('keeps every break that must be, and never adds a line to make room for one', () => {
    const must = [false, true, false, false, false, false];
    const out = lineBreaks(Array(6).fill(100), 450, { must })!;
    expect(out).toContain(1);
    expect(out).toHaveLength(1);
  });

  it('has nothing to choose for one line or one word', () => {
    expect(lineBreaks([100, 100], 420)).toBeNull();
    expect(lineBreaks([100], 420)).toBeNull();
    expect(lineBreaks([100, 100, 100], 0)).toBeNull();
  });

  it('sets a word wider than the row on a line of its own rather than failing', () => {
    const out = lineBreaks([100, 500, 100], 420);
    expect(out).toEqual([0, 1]);
  });
});

describe('the look of a card (Dec 2026)', () => {
  const editor = fs.readFileSync(path.join(__dirname, '..', 'src/daily/card/CardEditorScreen.tsx'), 'utf8');

  it('opens on a picture that ships in the app, a calm one, the same one for the same text', () => {
    expect(editor).toContain('PHOTOS.filter(p => isBundled(p) && OPENING_PICTURES.includes(p.id))');
    expect(editor).toContain('opening?.id ?? inCategory(category)[0]?.id');
    for (const id of OPENING_PICTURES) {
      const p = findPhoto(id)!;
      expect(isBundled(p)).toBe(true);
      // White on it clears large text's 3:1 at its worst cell, in either
      // shape, at the dim the editor starts with, and nothing busy is left.
      for (const shape of ['portrait', 'landscape'] as const) {
        const block = { x: 0.12, y: 0.18, w: 0.76, h: 0.64 };
        const card = shape === 'portrait' ? { w: 1080, h: 1920 } : { w: 1920, h: 1080 };
        const scene = { bg: { lum: p.lum[shape], busy: p.busy[shape], scrim: p.scrim }, dim: DIM_DEFAULT, block, blurPx: 0, card };
        const b = behind(scene as never, block);
        expect(worstContrast(1, 1, b)).toBeGreaterThanOrEqual(3);
        expect(b.busiest).toBeLessThan(0.15);
      }
    }
    expect(editor).not.toMatch(/Math\.random|Date\.now\(\)[^\n]*opening/);
  });

  it('opens Paper on its cream page', () => {
    expect(editor).toContain("st === 'paper' && choices.style !== 'paper' ? { style: st, tone: 'auto' }");
  });

  it('sets a hadith\'s lead-in smaller than its saying, only where the source marks the saying', () => {
    const hadith = arabicLayout({ arabic: [{ ayah: 0, text: 'عن أبي هريرة قال: «إنما الأعمال بالنيات»' }] });
    expect(hadith.leadIn).toBe(4);
    // The saying starts a line of its own.
    expect(hadith.must[3]).toBe(true);
    expect(arabicLayout({ arabic: [{ ayah: 0, text: 'إنما الأعمال بالنيات' }] }).leadIn).toBe(0);
    expect(src).toContain('fontSize: lead ? arabicSize * LEAD_IN.size : arabicSize');
  });

  it('draws the app\'s mark beside its name, and a translation in Latin letters in a serif', () => {
    expect(src).toContain('<Mark size={u(type.credits * 1.25)} color={color(INK.wordmark)} />');
    expect(src).toContain('fontFamily: takesSerif(content.translation.text) ? SERIF : undefined');
  });

  it('gives a pause mark room only while the type has not had to shrink', () => {
    expect(src).toContain('type.arabic >= START_TYPE.arabic && allWords.some(');
  });
});

describe('the video\'s layers of one card', () => {
  const stage = fs.readFileSync(path.join(__dirname, '..', 'src/daily/video/CardVideoStage.tsx'), 'utf8');
  const kotlin = fs.readFileSync(path.join(__dirname, '..', 'android/app/src/main/java/com/prayer_times/MihrabCardVideoModule.kt'), 'utf8');

  it('never ask Android for a transparent text colour, which it draws black', () => {
    expect(src).toContain("const INKLESS = 'rgba(255,255,255,0.004)';");
    expect(src).not.toMatch(/inkless \? 'transparent'/);
  });

  it('rest the Arabic a little dimmed only where there are words to light, and bring the recited back to full ink', () => {
    expect(stage).toContain('const inks = tl.words.length ? { ...job.inks, arabic: fullInk * INK.restingWord } : job.inks;');
    expect(stage).toContain('layer={{ upTo: index }} trailInk={fullInk}');
    expect(stage).toContain('layer={{ word: index }} highlight={job.highlight} glow');
  });

  it('are blended on Android as the straight alpha they are', () => {
    expect(kotlin).toContain('BitmapFactory.Options().apply { inPremultiplied = false }');
    expect(kotlin).toContain('BitmapFactory.decodeFile(items[i].path, STRAIGHT_ALPHA)');
  });
});

describe('the card as one group (Dec 2026)', () => {
  const editor = fs.readFileSync(path.join(__dirname, '..', 'src/daily/card/CardEditorScreen.tsx'), 'utf8');
  const stage = fs.readFileSync(path.join(__dirname, '..', 'src/daily/video/CardVideoStage.tsx'), 'utf8');

  it('sets the credits under the text, keeps their room in the fitting, and holds them at the foot in a video', () => {
    expect(src).toContain('<View style={{ marginTop: u(CREDITS_GAP) }} onLayout={place(\'foot\')}>');
    expect(src).toContain('room: textRoom(column.h - footRoom.current, height)');
    expect(stage).toContain('creditsAtFoot: true');
    // The preview of a video is shaped as the video will be.
    expect(editor).toContain('creditsAtFoot={videoOn}');
  });

  it('heads a hadith with who reported it, and does not say so twice', () => {
    expect(fs.readFileSync(path.join(__dirname, '..', 'src/daily/card/cardContent.ts'), 'utf8')).toContain('heading: h.attribution || undefined');
    expect(src).toContain("line.startsWith(content.heading) ? line.slice(content.heading.length).replace(/^\\s*·\\s*/, '')");
  });

  it('draws a pause mark smaller than its word', () => {
    expect(src).toContain('const PAUSE_SIZE = 0.75;');
  });

  it('shows each style as the card itself', () => {
    expect(editor).toContain('style={st}');
    expect(editor).toContain('noGrain');
  });
});
