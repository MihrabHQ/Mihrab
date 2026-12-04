/**
 * The Qibla compass says which way to turn (issue #146).
 *
 * The report: "it is unclear whether the Kaaba symbol or the pointy needle
 * that points the opposite way should be at the phone front". The dial had
 * a card that never turned, a needle with a grey tail, and a "Phone front"
 * the hint named and the screen did not. What is pinned here is the answer
 * to all three: the arithmetic of the turn, the words for it, and a dial
 * with one fixed thing and one moving thing.
 */
import { readFileSync } from 'fs';
import path from 'path';
import '../src/i18n';
import i18n from 'i18next';
import type { TFunction } from 'i18next';
import {
  FACING_ENTER_DEG,
  FACING_LEAVE_DEG,
  isFacing,
  qiblaOffset,
  qiblaTurn,
  turnText,
} from '../src/screens/compass/turnGuide';

const t = i18n.t.bind(i18n) as TFunction;

const code = (...parts: string[]) =>
  readFileSync(path.join(__dirname, '..', ...parts), 'utf8')
    .split('\n')
    .filter(line => {
      const l = line.trim();
      return !l.startsWith('//') && !l.startsWith('*') && !l.startsWith('/*') && !l.startsWith('{/*');
    })
    .join('\n');

describe('how far, and which way', () => {
  const STOCKHOLM = 148;

  test('the Qibla to the right is a positive turn, to the left a negative one', () => {
    expect(qiblaOffset(116, STOCKHOLM)).toBe(32);
    expect(qiblaOffset(180, STOCKHOLM)).toBe(-32);
    expect(qiblaOffset(STOCKHOLM, STOCKHOLM)).toBe(0);
  });

  test('it is the short way round, across north too', () => {
    // Facing 350°, Qibla at 10°: twenty degrees right, not 340 left.
    expect(qiblaOffset(350, 10)).toBe(20);
    expect(qiblaOffset(10, 350)).toBe(-20);
    // The old announcement said "Rotate 328 degrees" here.
    expect(qiblaOffset(180, STOCKHOLM)).not.toBe(328);
  });

  test('never more than half a turn, whatever the two bearings', () => {
    for (let heading = 0; heading < 360; heading += 7) {
      for (let qibla = 0; qibla < 360; qibla += 11) {
        const off = qiblaOffset(heading, qibla);
        expect(off).toBeGreaterThanOrEqual(-180);
        expect(off).toBeLessThan(180);
        // Turning by it does land on the Qibla.
        expect((((heading + off) % 360) + 360) % 360).toBeCloseTo(qibla, 6);
      }
    }
  });
});

describe('arriving', () => {
  test('within three degrees is facing; four is not', () => {
    expect(FACING_ENTER_DEG).toBe(3);
    expect(isFacing(false, 3)).toBe(true);
    expect(isFacing(false, -3)).toBe(true);
    expect(isFacing(false, 3.1)).toBe(false);
  });

  test('and once arrived, a trembling hand does not un-arrive', () => {
    expect(FACING_LEAVE_DEG).toBeGreaterThan(FACING_ENTER_DEG);
    expect(isFacing(true, 5)).toBe(true);
    expect(isFacing(true, -6)).toBe(true);
    expect(isFacing(true, 6.1)).toBe(false);
    // …and has to come all the way back in.
    expect(isFacing(false, 5)).toBe(false);
  });
});

describe('the turn, as the line under the dial says it', () => {
  test('right, left and facing', () => {
    expect(qiblaTurn(32, false)).toEqual({ kind: 'right', deg: 32 });
    expect(qiblaTurn(-32, false)).toEqual({ kind: 'left', deg: 32 });
    expect(qiblaTurn(2, true)).toEqual({ kind: 'facing' });
    expect(qiblaTurn(-180, false)).toEqual({ kind: 'left', deg: 180 });
  });

  test('never "Turn right 0°"', () => {
    expect(qiblaTurn(0.2, false)).toEqual({ kind: 'right', deg: 1 });
    expect(qiblaTurn(-0.2, false)).toEqual({ kind: 'left', deg: 1 });
  });

  test('in English', async () => {
    await i18n.changeLanguage('en');
    expect(turnText(t, { kind: 'right', deg: 32 })).toBe('Turn right ⁦32°⁩');
    expect(turnText(t, { kind: 'left', deg: 7 })).toBe('Turn left ⁦7°⁩');
    expect(turnText(t, { kind: 'facing' })).toBe('Facing the Qibla');
  });

  test('in Arabic the figure stays Latin and keeps its own direction', async () => {
    await i18n.changeLanguage('ar');
    const right = turnText(t, { kind: 'right', deg: 32 });
    expect(right).toContain('⁦32°⁩');
    expect(right).toContain('يمين');
    expect(turnText(t, { kind: 'left', deg: 32 })).toContain('يسار');
    expect(right).not.toMatch(/[٠-٩]/);
    await i18n.changeLanguage('en');
  });

  test('every language says right and left differently, with the figure in', async () => {
    for (const lang of ['en', 'sv', 'ar', 'bn', 'de', 'es', 'fr', 'hi', 'id', 'ru', 'tr', 'ur', 'zh']) {
      await i18n.changeLanguage(lang);
      const right = turnText(t, { kind: 'right', deg: 32 });
      const left = turnText(t, { kind: 'left', deg: 32 });
      expect(right).not.toBe(left);
      expect(right).toContain('32°');
      expect(left).toContain('32°');
      expect(turnText(t, { kind: 'facing' })).not.toContain('32');
    }
    await i18n.changeLanguage('en');
  });
});

describe('the dial: one thing fixed, one thing moving', () => {
  const dial = code('src', 'screens', 'compass', 'CompassDial.tsx');
  const screen = code('src', 'screens', 'CompassScreen.tsx');

  test('the card turns against the heading, so north is north', () => {
    expect(dial).toContain('<G transform={`rotate(${-turn} ${C} ${C})`}>');
    // The Qibla sits on the card at its bearing from north.
    expect(dial).toContain('<G transform={`rotate(${qiblaDeg} ${C} ${C})`}>');
    expect(dial).not.toContain('needleDeg');
  });

  test('the labels are turned back, so they are read upright', () => {
    expect(dial.match(/transform=\{upright\(p\)\}/g)).toHaveLength(2);
  });

  test('the needle has no tail', () => {
    // The counterweight ran from the pin to C + 26, away from the Kaaba.
    expect(dial).not.toMatch(/y2=\{C \+ \d+\}/);
  });

  test('the marker at the top is outside the card and takes the accent on arriving', () => {
    const card = dial.indexOf('<G transform={`rotate(${-turn}');
    const marker = dial.indexOf('fill={arrived ? accent : ink}');
    expect(card).toBeGreaterThan(-1);
    expect(marker).toBeGreaterThan(card);
    // After the card's closing tag: the last </G> before the marker is the card's.
    const between = dial.slice(card, marker);
    expect(between.match(/<G /g)!.length).toBe(between.match(/<\/G>/g)!.length);
  });

  test('the screen says the turn under the dial and to the screen reader', () => {
    expect(screen).toContain('<TurnLine text={turnLabel} facing={facingNow} />');
    expect(screen).toContain('useCompassAnnouncer({ mode, turn, signalQuality })');
    expect(screen).toContain('turnLabel={turnLabel}');
  });

  test('arriving is felt once, after a moment, and not on a reading it distrusts', () => {
    expect(screen).toContain("signalQuality !== 'very_weak'");
    expect(screen).toMatch(/setTimeout\(\(\) => \{\s*void hapticArrive\(\);\s*\}, ARRIVE_DWELL_MS\)/);
    expect(screen).toContain('return () => clearTimeout(id);');
  });

  test('the first reading is where the card starts, not a sweep from north', () => {
    const hook = code('src', 'screens', 'compass', 'useCompassSensor.ts');
    const first = hook.indexOf('if (!gotSampleRef.current) {');
    const set = hook.indexOf('smoothedRef.current = raw;');
    const blend = hook.indexOf('const prev = smoothedRef.current;');
    expect(first).toBeGreaterThan(-1);
    expect(set).toBeGreaterThan(first);
    expect(blend).toBeGreaterThan(set);
  });

  test('the hint no longer names a "Phone front" the screen does not show', () => {
    const en = JSON.parse(
      readFileSync(path.join(__dirname, '..', 'src', 'i18n', 'locales', 'en.json'), 'utf8'),
    ).compass;
    expect(en.hint).not.toContain('Phone front');
    expect(en.hint).toContain('marker at the top');
    expect(en.phoneFront).toBeUndefined();
  });
});
