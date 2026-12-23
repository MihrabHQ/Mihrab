/**
 * The editor's rows open on what the reader can use and has chosen: the
 * backgrounds on the phone before those still to download, the chosen
 * reciter before the others.
 */
import fs from 'fs';
import path from 'path';
import { chosenFirst, hereFirst, isPickerCategory } from '../src/daily/card/CardEditorScreen';
import { SCRIM_OVER } from '../src/daily/card/CardView';
import { coerceCardChoices } from '../src/daily/types';
import manifest from '../assets/backgrounds/manifest.json';

describe('hereFirst', () => {
  it('puts what is on the phone first across the whole strip, each part in its own order', () => {
    const strip = [
      { id: 'night-drawn', here: true },
      { id: 'night-photo', here: false },
      { id: 'dawn-drawn', here: true },
      { id: 'dawn-downloaded', here: true },
      { id: 'dawn-photo', here: false },
    ];
    expect(hereFirst(strip, p => p.here).map(p => p.id)).toEqual(['night-drawn', 'dawn-drawn', 'dawn-downloaded', 'night-photo', 'dawn-photo']);
  });
});

describe('chosenFirst', () => {
  it('moves the chosen one to the front and leaves the rest as they were', () => {
    expect(chosenFirst(['a', 'b', 'c', 'd'], x => x === 'c')).toEqual(['c', 'a', 'b', 'd']);
    expect(chosenFirst(['a', 'b'], () => false)).toEqual(['a', 'b']);
  });
});

describe('the editor uses them', () => {
  const src = fs.readFileSync(path.join(__dirname, '../src/daily/card/CardEditorScreen.tsx'), 'utf8');
  it('for the background strip, under All too', () => {
    expect(src).toContain("c === 'all' ? BACKGROUND_CATEGORIES.flatMap(picksIn) : picksIn(c),");
    expect(src).toContain('p => inApp(p) || local[p.photo!.id] != null,');
  });
  it('for the reciters', () => {
    expect(src).toContain('chosenFirst(reciters, r => r.id === reciter?.id)');
  });
});

describe('beside the card, on a tablet or a phone on its side', () => {
  it('the controls keep their own width, which the card is sized against', () => {
    const src = fs.readFileSync(path.join(__dirname, '../src/daily/card/CardEditorScreen.tsx'), 'utf8');
    expect(src).toContain('const boxW = (wide ? pageW - panelWidth : pageW) - 32;');
    expect(src).toContain('wide ? { width: panelWidth, flexGrow: 0, flexShrink: 0 } : null');
  });
});

describe('the picker\'s rows', () => {
  const src = fs.readFileSync(path.join(__dirname, '../src/daily/card/CardEditorScreen.tsx'), 'utf8');
  it('Mihrab\'s own and All are rows of their own, beside each kind of scene', () => {
    expect(isPickerCategory('standard')).toBe(true);
    expect(isPickerCategory('all')).toBe(true);
    expect(isPickerCategory('night')).toBe(true);
    // A row that was: it overlapped Mihrab's own, and nothing in either name said how they differed.
    expect(isPickerCategory('recommended')).toBe(false);
    expect(isPickerCategory('nonsense')).toBe(false);
    expect(src).toContain("chip(category === 'standard', t('app.name')");
    expect(src).toContain("chip(category === 'all', t('dailyCard.catAll')");
  });
  it('Mihrab\'s own is what ships in the app, the day\'s scenes first; All is everything, what is on the phone first', () => {
    expect(src).toContain("c === 'standard'\n      ? suited.flatMap(picksIn).filter(inApp)");
    expect(src).toContain('subject.daily ? [...recommended, ...BACKGROUND_CATEGORIES.filter(c => !recommended.includes(c))]');
    expect(src).toContain("c === 'all' ? BACKGROUND_CATEGORIES.flatMap(picksIn)");
  });
});

describe('the picture last chosen is the picture next time, for an ayah and a hadith alike', () => {
  const src = fs.readFileSync(path.join(__dirname, '../src/daily/card/CardEditorScreen.tsx'), 'utf8');
  it('choosing one remembers it and the row it came from', () => {
    expect(src).toContain('setChoices({ background: id, backgroundCategory: category });');
    expect(src).toContain('const bgId = pickedBg ?? remembered ?? opening?.id');
  });
  it('is kept with the other choices, and a value no build wrote is dropped', () => {
    expect(coerceCardChoices({ background: 'm-niche', backgroundCategory: 'standard' })).toMatchObject({ background: 'm-niche', backgroundCategory: 'standard' });
    const c = coerceCardChoices({ background: '../../etc', backgroundCategory: 7 });
    expect(c.background).toBeUndefined();
    expect(c.backgroundCategory).toBeUndefined();
  });
  it('nothing in the choice depends on whether the card is an ayah or a hadith', () => {
    const at = src.indexOf('const remembered =\n');
    expect(at).toBeGreaterThan(0);
    // Read as the saved choices stand, never once at the first draw: they arrive after it.
    expect(src).not.toContain('const remembered = useMemo(');
    expect(src.slice(at, at + 400)).not.toMatch(/subject\.kind|asked\.kind/);
  });
});

describe('the dim reaches every edge of the card', () => {
  const view = fs.readFileSync(path.join(__dirname, '../src/daily/card/CardView.tsx'), 'utf8');
  it('is drawn past each edge, so a scaled preview never shows the picture undimmed along one', () => {
    expect(SCRIM_OVER).toBeGreaterThanOrEqual(4);
    expect(view).toContain("<Svg width={width + 2 * SCRIM_OVER} height={height + 2 * SCRIM_OVER} style={{ position: 'absolute', left: -SCRIM_OVER, top: -SCRIM_OVER }}>");
    expect(view).toContain('<Rect x={0} y={0} width={width + 2 * SCRIM_OVER} height={height + 2 * SCRIM_OVER} fill="url(#scrim)" />');
    // …and its centre has moved with it, so the card itself is dimmed as before.
    expect(view).toContain('cx={cx * width + SCRIM_OVER} cy={cy * height + SCRIM_OVER}');
  });
});

describe('only Mihrab\'s own pictures are in the app', () => {
  const items = (manifest as unknown as { items: { id: string; tier: string; source: { licence: string } }[] }).items;
  it('every photograph is in a downloaded tier', () => {
    const photosInApp = items.filter(i => i.tier === 'standard' && i.source.licence !== 'Mihrab');
    expect(photosInApp.map(i => i.id)).toEqual([]);
  });
  it('and no photograph\'s crop is left in the app\'s folder', () => {
    const files = fs.readdirSync(path.join(__dirname, '../assets/backgrounds/standard'));
    expect(files.filter(f => !f.startsWith('m-'))).toEqual([]);
    expect(files.length).toBe(items.filter(i => i.tier === 'standard').length * 2);
  });
});
