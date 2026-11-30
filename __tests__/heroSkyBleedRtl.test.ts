/**
 * Today's sky reaches the edges of the screen on a right-to-left phone too.
 *
 * Reported 2026-11-30, from 2.40.0: a strip of page down each side of the
 * hero. The sky bleeds past its box with `start` and `end` (2.40.0 made
 * them logical), on top of a style that also said `left: 0, right: 0`. On
 * a phone that is itself right-to-left (`I18nManager.isRTL` — the system,
 * or the app's own language in Android's settings, set to Arabic or Urdu)
 * React Native turns `left`/`right` into `start`/`end` before Yoga sees
 * them; the two named the same edge and the zero won. Measured on a Pixel
 * 10 Pro: the sky's box at x = 0, 363 dp wide, where it should be at
 * x = −24, 411 dp. An English phone with the app in Arabic never showed
 * it: nothing is swapped there, and `start` outranks `left`.
 *
 * Yoga does not run under Jest, so what is held here is the rule that
 * avoids the collision: where the sky bleeds, nothing in its style names
 * the left or the right.
 */
import { readFileSync } from 'fs';
import path from 'path';

const source = readFileSync(path.join(__dirname, '..', 'src', 'screens', 'home', 'HeroSky.tsx'), 'utf8');

/** The body of one entry of the stylesheet. */
function styleBody(name: string): string {
  const at = source.indexOf(`\n  ${name}: {`);
  expect(at).toBeGreaterThan(-1);
  return source.slice(at, source.indexOf('\n  },', at));
}

describe('the sky, where it bleeds past its box', () => {
  it('is placed by `start` and `end`', () => {
    expect(source).toMatch(/start: -bleed\.horizontal - extraStart,\s*end: -bleed\.horizontal - extraEnd,/);
  });

  it('on a style that says nothing of the left or the right', () => {
    expect(source).toMatch(/bleed \? styles\.fillBleed : styles\.fill,/);
    const body = styleBody('fillBleed');
    expect(body).toMatch(/position: 'absolute'/);
    expect(body).not.toMatch(/absoluteFill|\b(left|right|start|end|inset\w*)\s*:/);
  });

  it('and still does not mirror', () => {
    expect(styleBody('fillBleed')).toMatch(/direction: 'ltr'/);
    expect(styleBody('fill')).toMatch(/direction: 'ltr'/);
  });
});
