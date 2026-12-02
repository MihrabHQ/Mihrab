/**
 * The hero's lines under the status bar: "Isha in" was drawn through the
 * clock when Today scrolled (a small phone in Ramadan, 2026-12-02).
 */
import fs from 'fs';
import path from 'path';
import { BAR_FADE_LENGTH, barFadeRange } from '../src/screens/home/UnderBarFade';

const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf-8');

describe('barFadeRange', () => {
  it('is gone when the line reaches the bar, and whole a fade-length before', () => {
    expect(barFadeRange(200, 24)).toEqual([176 - BAR_FADE_LENGTH, 176]);
  });

  it('leaves a line that starts just under the bar whole at rest', () => {
    // The top row stands 12dp under the bar: it may not start half faded.
    const [from, gone] = barFadeRange(36, 24);
    expect(from).toBe(0);
    expect(gone).toBe(12);
  });

  it('never hands the interpolation two equal stops', () => {
    const [from, gone] = barFadeRange(24, 24);
    expect(gone).toBeGreaterThan(from);
  });
});

describe('the wiring', () => {
  it('wraps the top row, the eyebrow, the countdown and the rail', () => {
    const hero = read('src/screens/home/HeroToday.tsx');
    expect(hero.match(/<UnderBarFade>/g)).toHaveLength(4);
    expect(hero.match(/<\/UnderBarFade>/g)).toHaveLength(4);
  });

  it('is on only where the hero runs under the status bar', () => {
    const home = read('src/screens/HomeScreen.tsx');
    expect(home).toMatch(/!isDashboard && !desktopLayout && !bannerInFlow && insets\.top > 0\s+\? \{ scrollY, insetTop: insets\.top \}\s+: null/);
    expect(home).toContain('<BarFadeContext.Provider value={barFade}>');
  });
});
