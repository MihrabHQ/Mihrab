/**
 * The hero's countdown is one line on one baseline, and the time it counts
 * to stands at the other end of the row, over that prayer's name on the
 * rail, on the same baseline.
 *
 * Three Text views aligned on 'baseline' let the seconds ride high beside
 * the figures on both platforms; spans of one Text cannot.
 */
import { readFileSync } from 'fs';
import path from 'path';
import { todayCardSource } from './fixtures/todayCardSource';

const src = todayCardSource();
/** The figures themselves, a component of their own (they turn with the seconds). */
const figures = readFileSync(path.join(__dirname, '..', 'src/screens/home/HeroFigures.tsx'), 'utf8');
// The row's opening: centred under Minimal (settings.minimalUi), else as it was.
const ROW_OPEN = '<View style={[styles.heroCountdownRow, minimal && styles.heroCountdownRowMinimal]}>';
const row = src.slice(src.indexOf(ROW_OPEN), src.indexOf('{rail ? (', src.indexOf(ROW_OPEN)));

describe('the hero countdown', () => {
  it('sets hours, minutes and seconds as spans of one Text', () => {
    const outer = figures.indexOf('onTextLayout={onTextLayout}');
    expect(outer).toBeGreaterThan(-1);
    // The figures and the seconds are nested inside it, before it closes.
    const close = figures.indexOf(') : null}\n    </Text>');
    expect(close).toBeGreaterThan(-1);
    expect(figures.indexOf('{pieces.m}')).toBeGreaterThan(outer);
    expect(figures.indexOf('{pieces.s}')).toBeGreaterThan(outer);
    expect(figures.indexOf('{pieces.s}')).toBeLessThan(close);
    expect(row).toContain('onTextLayout={onCountdownLine}');
  });

  it('sets the units apart from the figures, and shows the seconds only close in', () => {
    // Each unit a span of its own: smaller, the muted ink, on the baseline.
    expect(figures).toContain('<Text style={unitStyle}>{units.hour}</Text>');
    expect(figures).toContain('<Text style={unitStyle}>{units.minute}</Text>');
    expect(figures).toContain('<Text style={secondsUnitStyle}>{units.second}</Text>');
    expect(src).toContain('const UNIT_EM = 0.4;');
    // The seconds: the last hour on the full page, the last minutes under Minimal.
    expect(src).toContain('const secondsUnder = minimal ? MINIMAL_SECONDS_UNDER : FULL_SECONDS_UNDER;');
    expect(src).toContain('const FULL_SECONDS_UNDER = 60 * 60;');
    expect(figures).toContain('{showSeconds ? (');
  });

  it('reads in the language’s direction, hours first (#71)', () => {
    expect(figures).toContain("writingDirection: rtl && !unitLang ? 'rtl' : 'ltr'");
  });

  it('keeps Latin units left to right in a right-to-left language (Urdu)', () => {
    // "2h 52m" was set as "h 52m 2" on iOS: the hours' unit on the minutes.
    expect(figures).toContain("const unitLang = /^[a-z]*$/i.test(units.hour) ? 'en-US' : undefined;");
    const ur = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'src/i18n/locales/ur.json'), 'utf-8'));
    expect(/^[a-z]*$/i.test(ur.home.countdownUnitHour)).toBe(true);
  });

  it('puts the time at the far end, brought down onto the countdown’s baseline', () => {
    expect(src).toMatch(/heroCountdownRow: \{[^}]*justifyContent: 'space-between'/);
    expect(row.indexOf('{targetClock}')).toBeGreaterThan(row.indexOf('<HeroFigures'));
    expect(row).toContain('marginTop: atShift');
    expect(src).toContain('countdownBase - atBase');
  });
});
