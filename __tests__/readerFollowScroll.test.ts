/**
 * Landscape: the column is a reading zoom, taller than the window, and the
 * recitation walks off the bottom of it within a few āyāt. Reported as the
 * player "not following the word highlight as it moves across the page" —
 * which is what it looked like: the highlight was moving, out of sight.
 *
 * And with the player up there was no room for it: the page rail and the
 * player are ~48 and ~50 of about 300dp, so the player ran off the bottom
 * of the window with its title and buttons cut in half.
 */
import fs from 'fs';
import path from 'path';

import { followOffset, type AyahLineBox } from '../src/quran/mushafFollowScroll';

const read = (p: string) =>
  fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

const line = (y: number): AyahLineBox => ({ y, lineHeight: 60 });

describe('where a following column scrolls to', () => {
  // A third of the way down, not centred: the reader is going DOWN the
  // page, so the lines that matter next are the ones below this one.
  it('puts the line a third of the way down', () => {
    expect(followOffset(line(900), 300, 2000)).toBe(900 + 30 - 100);
  });

  it('never scrolls above the top of the page', () => {
    expect(followOffset(line(0), 300, 2000)).toBe(0);
    expect(followOffset(line(40), 300, 2000)).toBe(0);
  });

  it('never scrolls past the end of the column', () => {
    expect(followOffset(line(1980), 300, 2000)).toBe(1700);
  });

  // A column shorter than its viewport has nowhere to go.
  it('stays put when everything is already in view', () => {
    expect(followOffset(line(100), 800, 500)).toBe(0);
  });
});

describe('the reader follows only where a column scrolls', () => {
  const reader = sourceOf('src/quran/MushafPhoneReader.tsx');

  it('does nothing on a page that fits, and nothing on a silent page', () => {
    // `scrolls`: landscape, or a portrait page too tall for the screen.
    expect(reader).toContain('if (!geometry || !scrolls || wordLine < 0) return;');
    expect(reader).toContain(
      'if (!geometry || !scrolls || !playingAyah || wordLine >= 0) return;',
    );
    expect(reader).toContain('ayahLineBox(page, geometry.textWidth');
  });

  // And neither bar is the one that gives way: the pager is `flex: 1` and
  // has room to give, while a squashed player card clipped its own row —
  // "a white thing covering the player controls".
  it('the bottom chrome keeps its height', () => {
    expect(read('src/quran/audio/MiniPlayer.tsx')).toMatch(
      /card: \{[\s\S]*?flexShrink: 0,/,
    );
    expect(read('src/quran/MushafPageScrubber.tsx')).toMatch(
      /wrap: \{[\s\S]*?flexShrink: 0,/,
    );
  });

  // The page's box must not change with a recitation: the strip is there or
  // not by full screen alone, and the player is drawn in it, under nothing.
  it('the player takes no room of its own from the page', () => {
    const spread = read('src/quran/MushafSpreadReader.tsx');
    expect(reader).toContain('const strip = !isFullscreen;');
    expect(spread).toMatch(/const showSidebar = !isFullscreen && sidebarShown\(boxW\);/);
    for (const src of [reader, spread]) {
      expect(src).toContain('<PagePlayer page={currentPage} onPressPage={openJump} />');
      expect(src).not.toContain('<MiniPlayer');
    }
  });

  /**
   * And for nothing else. The rail used to retire with the header in
   * fullscreen, which was the wrong company to keep: a title and its
   * buttons are what you hide to see the page, and the rail is how you
   * move through the muṣḥaf. Without it, fullscreen reading was a page at
   * a time — and since the medallion went, the rail is also the only
   * thing on screen that names the page.
   */
  it('stays through fullscreen', () => {
    expect(reader).toContain('{strip ? (');
    // The header still goes: that is what fullscreen is for.
    expect(reader).toMatch(/StatusBar\s+hidden=\{isFullscreen\}/);
  });
});

import { activeWordLineIndex, phoneFollowOffset, windowOffset } from '../src/quran/mushafFollowScroll';
import { getPageLayout } from '../src/quran/mushafLayout';
import { sourceOf } from '../jest/sourceOf';

describe('word-highlighted follow', () => {
  it('puts the recited line at the top of the window', () => {
    expect(windowOffset({ y: 300, lineHeight: 60 }, 180, 2000)).toBe(300);
  });
  it('stops at the foot of the page', () => {
    expect(windowOffset({ y: 1980, lineHeight: 60 }, 180, 2000)).toBe(1820);
  });
  it('finds the line carrying the recited word', () => {
    const layout = getPageLayout(1);
    if (!layout) return;
    const i = layout.lines.findIndex(l => l.kind === 'ayah');
    const w = (layout.lines[i] as any).words[0];
    expect(
      activeWordLineIndex(1, { surah: w.surah, ayah: w.ayah, wordIndex: w.position - 1 }),
    ).toBe(i);
    expect(activeWordLineIndex(1, null)).toBe(-1);
  });
});

describe('the phone column follows by the window it has', () => {
  test('four lines: the recited line at the top', () => {
    expect(phoneFollowOffset({ y: 300, lineHeight: 60 }, 240, 2000)).toBe(windowOffset({ y: 300, lineHeight: 60 }, 240, 2000));
  });
  test('a dozen lines (portrait under a tall bar): a third of the way down, with what came before in view', () => {
    const box = { y: 900, lineHeight: 60 };
    expect(phoneFollowOffset(box, 720, 2000)).toBe(followOffset(box, 720, 2000));
    expect(phoneFollowOffset(box, 720, 2000)).toBeLessThan(box.y);
  });
  test('a page a few points taller than its window holds still for a line in view', () => {
    expect(phoneFollowOffset({ y: 0, lineHeight: 50 }, 760, 770)).toBe(0);
    expect(phoneFollowOffset({ y: 500, lineHeight: 50 }, 760, 770)).toBe(0);
    // The last line, cut by the edge, brings the rest of the page up.
    expect(phoneFollowOffset({ y: 715, lineHeight: 50 }, 760, 770)).toBe(10);
  });
});
