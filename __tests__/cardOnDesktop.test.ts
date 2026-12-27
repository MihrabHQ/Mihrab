/**
 * The card editor on Windows and Linux (2026-12-26): it stood empty with the
 * tafsir on, its pictures were asked for in the wrong folder, and the file it
 * made was a picture of the editor. The drawing itself is looked at in the
 * Electron build; this holds what can be held without a browser.
 */
import fs from 'fs';
import path from 'path';
import { tafsirPages } from '../src/daily/card/fit';
import { webTextLines } from '../src/daily/card/webTextLines';

const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

/** A text laid out `perLine` characters to a line, 20 high. */
function laidOut(text: string, perLine: number) {
  let at = 0;
  const range = {
    setStart: (_n: unknown, o: number) => {
      at = o;
    },
    setEnd: () => undefined,
    getClientRects: () => [{ top: Math.floor(at / perLine) * 20, height: 18 }],
  };
  return { firstChild: { data: text }, ownerDocument: { createRange: () => range } };
}

describe('the lines a browser gives', () => {
  const text = 'One two three. Four five six. Seven eight nine. Ten eleven twelve.';

  it('are the text, whole and in order, each at the line height', () => {
    const lines = webTextLines(laidOut(text, 15), 30);
    expect(lines.length).toBeGreaterThan(3);
    expect(lines.map(l => l.text).join('')).toBe(text);
    expect(lines.every(l => l.height === 30)).toBe(true);
  });

  it('page a tafsir that is too tall for one card', () => {
    const lines = webTextLines(laidOut(text, 15), 30);
    const pages = tafsirPages(text, lines, 90, 5);
    expect(pages!.length).toBeGreaterThan(1);
    expect(pages!.map(([a, b]) => text.slice(a, b)).join('')).toBe(text);
  });

  it('are none for an element with no text, never a wait without end', () => {
    expect(webTextLines(null, 30)).toEqual([]);
    expect(webTextLines({ firstChild: null }, 30)).toEqual([]);
  });
});

it('a picture is asked for from the root, whatever page is open', () => {
  expect(read('desktop/rspack.config.js')).toMatch(/publicPath: webApp \? `\$\{base\}\/` : '\/',/);
});

it('a page drawn for a picture runs no script and reaches no network', () => {
  const policy = /const POLICY = "([^"]+)"/.exec(read('desktop/electron/drawMarkup.js'))![1];
  expect(policy).toContain("default-src 'none'");
  expect(policy).not.toMatch(/https?:|script-src|connect-src/);
});
