import { heroTickDelay } from '../src/screens/home/heroTick';
import { _resetClockJumpsForTests, noteClockTick, onClockJump } from '../src/utils/clockJumps';

// A prayer on the minute, and a moment some way before it.
const target = Date.UTC(2026, 10, 10, 13, 15, 0);

describe('heroTickDelay', () => {
  it('ticks when the minute shown changes', () => {
    // 44m 30.25s left: the figures read 44m until 44m 0s left.
    const now = target - (44 * 60_000 + 30_250);
    const d = heroTickDelay(now, target);
    expect(d).toBeGreaterThanOrEqual(30_250);
    expect(d).toBeLessThan(30_300);
    // Landed there, the minute shown is the next one…
    expect(Math.floor((target - (now + d)) / 60_000)).toBe(43);
    // …and the next tick is a whole minute on.
    expect(heroTickDelay(now + d, target)).toBeGreaterThan(59_000);
  });

  it('on the mark itself, moves on at once: the figure is true for that instant alone', () => {
    const now = target - 53 * 60_000;
    const d = heroTickDelay(now, target);
    expect(d).toBeLessThan(50);
    expect(Math.floor((target - (now + d)) / 60_000)).toBe(52);
  });

  it('ticks at the prayer itself', () => {
    expect(heroTickDelay(target - 12_000, target)).toBe(12_005);
  });

  it('ticks on the seconds past the target, while the next prayer is put up', () => {
    expect(heroTickDelay(target + 400, target)).toBe(600);
  });
});

describe('noteClockTick with a minute between ticks', () => {
  afterEach(() => _resetClockJumpsForTests());

  it('hears a minute’s tick as a tick, and a jump as a jump', () => {
    let jumps = 0;
    const off = onClockJump(() => jumps++);
    let t = target;
    noteClockTick(t, 60_000);
    noteClockTick((t += 60_000), 60_000);
    expect(jumps).toBe(0);
    noteClockTick((t -= 24 * 3600_000), 60_000);
    expect(jumps).toBe(1);
    off();
  });
});
