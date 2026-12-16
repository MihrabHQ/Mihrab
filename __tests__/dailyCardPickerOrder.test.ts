/**
 * The editor's rows open on what the reader can use and has chosen: the
 * backgrounds on the phone before those still to download, the chosen
 * reciter before the others.
 */
import fs from 'fs';
import path from 'path';
import { chosenFirst, hereFirst } from '../src/daily/card/CardEditorScreen';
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
  it('for the background strip, under Recommended too', () => {
    expect(src).toContain("hereFirst(c === 'recommended' ? recommended.flatMap(picksIn) : picksIn(c)");
  });
  it('for the reciters', () => {
    expect(src).toContain('chosenFirst(reciters, r => r.id === reciter?.id)');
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
