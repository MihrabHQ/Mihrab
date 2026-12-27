#!/usr/bin/env node
/**
 * Reads what the card spike captured (src/dev/cardSpike) and answers its
 * questions with numbers (docs/daily-cards-plan.md §12.6 step 0).
 *
 *   node scripts/daily/spike-compare.ts <folder holding card-spike/>
 *
 * Cards: every capture must be exactly 1080×1920. Each effect is told from
 * the plain capture by what it alone does:
 *   blur     — fine detail (mean absolute Laplacian) drops by at least half;
 *   gradient — the corners darken by at least a quarter;
 *   grain    — a pixel difference appears that the plain capture lacks;
 *   file     — the file:// copy draws the same picture as the bundled one.
 * Text: every word of the run must be found in the word-by-word line,
 * drawn the same (correlation ≥ MATCH), within SLACK px of its place.
 */
import path from 'path';
import sharp from 'sharp';

const dir = path.join(process.argv[2] || '.', 'card-spike');
const at = (n: string) => path.join(dir, `${n}.png`);

async function grey(name: string, soften = false) {
  let img = sharp(at(name)).flatten({ background: '#fff' }).greyscale();
  if (soften) img = img.blur(1.2);
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}

function laplacian({ data, w, h }: any) {
  let s = 0;
  let n = 0;
  for (let y = 1; y < h - 1; y += 2) {
    for (let x = 1; x < w - 1; x += 2) {
      const i = y * w + x;
      s += Math.abs(4 * data[i] - data[i - 1] - data[i + 1] - data[i - w] - data[i + w]);
      n++;
    }
  }
  return s / n;
}

function region({ data, w }: any, x0: number, y0: number, x1: number, y1: number) {
  let s = 0;
  let n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++, n++) s += data[y * w + x];
  return s / n;
}

const corners: any = (c: any) => (region(c, 0, 0, 120, 120) + region(c, 960, 1800, 1080, 1920)) / 2;

function meanDiff(a: { data: string | any[]; }, b: { data: number[]; }) {
  let s = 0;
  for (let i = 0; i < a.data.length; i++) s += Math.abs(a.data[i] - b.data[i]);
  return s / a.data.length;
}

function inkBox({ data, w, h }: any) {
  let x0 = w;
  let x1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[y * w + x] < 128) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
      }
    }
  }
  return { x0, x1 };
}

/**
 * The run cut into its words (stretches of columns with ink, split where at
 * least GAP columns are empty), each found again in the other line within
 * ±SLACK px of where the right-aligned lines put it. Each word view rounds
 * its width to a whole device pixel, so the words may sit a pixel or so
 * apart from the run's; what must not differ is the glyphs.
 */
const GAP = 6;
const SLACK = 16;
const DY = Number(process.env.SPIKE_DY || 4);
/**
 * Below this, a word drawn alone is not the run's word. Identical glyphs
 * score 0.96–1.00 (a word view starts on a whole device pixel, the run's
 * word at a fraction of one; at 3× that alone costs a few hundredths); a
 * word drawn top-aligned instead of on the baseline, or in another face,
 * scored 0.1–0.5 in the spike.
 */
const MATCH = 0.95;
/** Segments narrower than SMALL px (marks, not words) need SMALL_MATCH. */
const SMALL = 20;
const SMALL_MATCH = 0.88;

function columns({ data, w, h }: any) {
  const has = new Array(w).fill(false);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[y * w + x] < 128) has[x] = true;
  return has;
}

function segments(has: string | any[]) {
  const out = [];
  let start = -1;
  let empty = 0;
  for (let x = 0; x <= has.length; x++) {
    if (x < has.length && has[x]) {
      if (start < 0) start = x;
      empty = 0;
    } else if (start >= 0 && ++empty >= GAP) {
      out.push([start, x - empty]);
      start = -1;
      empty = 0;
    }
  }
  if (start >= 0) out.push([start, has.length - 1]);
  return out;
}

/**
 * Normalised cross-correlation of one word of the run against the other
 * line, at the best offset within ±SLACK px across and ±4 px down. Both
 * images are softened first (σ 1.2): a word view starts on a whole device
 * pixel where the run placed the same word at a fraction of one, and on
 * hairline strokes that moves every edge pixel, so an exact pixel
 * comparison fails on text that is drawn identically.
 */
function textDiff(a: { data: any; w: any; h: any; }, b: { data: any; w: any; h: any; }) {
  const A = inkBox(a);
  const B = inkBox(b);
  const base = A.x1 - B.x1;
  const segs = segments(columns(a));
  const h = Math.min(a.h, b.h);
  let worst = 1;
  let worstShift = 0;
  for (const [s0, s1] of segs) {
    let best: any = { ncc: -1, dx: base };
    for (let dy = -DY; dy <= DY; dy++) {
      for (let dx = base - SLACK; dx <= base + SLACK; dx++) {
        let sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0, n = 0;
        for (let y = DY; y < h - DY; y++) {
          const by = y - dy;
          for (let x = s0; x <= s1; x++) {
            const bx = x - dx;
            const va = 255 - a.data[y * a.w + x];
            const vb = bx >= 0 && bx < b.w ? 255 - b.data[by * b.w + bx] : 0;
            sa += va; sb += vb; saa += va * va; sbb += vb * vb; sab += va * vb; n++;
          }
        }
        const cov = sab - (sa * sb) / n;
        const den = Math.sqrt((saa - (sa * sa) / n) * (sbb - (sb * sb) / n));
        const ncc = den > 0 ? cov / den : 0;
        if (ncc > best.ncc) best = { ncc, dx, dy };
      }
    }
    if (process.env.SPIKE_DEBUG) console.error(`  [${s0},${s1}] ncc ${best.ncc.toFixed(3)} shift ${best.dx - base} dy ${best.dy}`);
    // A mark a few pixels wide (a waqf sign, a dot) moves most of its edge
    // pixels when it lands a fraction of a pixel over, so it is held to
    // SMALL_MATCH; a word to MATCH.
    const score = s1 - s0 + 1 < SMALL ? Math.min(1, best.ncc + (MATCH - SMALL_MATCH)) : best.ncc;
    if (score < worst) worst = score;
    worstShift = Math.max(worstShift, Math.abs(best.dx - base));
  }
  return {
    inkWidthRun: A.x1 - A.x0 + 1,
    inkWidthWords: B.x1 - B.x0 + 1,
    words: segs.length,
    worstWordShiftPx: worstShift,
    worstWordMatch: +worst.toFixed(4),
  };
}

(async () => {
  const report: any = { cards: {}, text: {}, failures: [] };
  const fail = (why: any) => report.failures.push(why);
  const cards: any = {};
  for (const e of ['plain', 'file', 'blur', 'gradient', 'grain', 'all']) {
    try {
      cards[e] = await grey(`card-${e}`);
      if (cards[e].w !== 1080 || cards[e].h !== 1920) fail(`card-${e} is ${cards[e].w}×${cards[e].h}`);
    } catch (err: any) {
      fail(`card-${e}: ${err.message}`);
    }
  }
  const p = cards.plain;
  if (p) {
    report.cards.size = `${p.w}×${p.h}`;
    if (cards.blur) {
      const lp = laplacian(p);
      const lb = laplacian(cards.blur);
      report.cards.blur = { detailPlain: +lp.toFixed(2), detailBlurred: +lb.toFixed(2) };
      if (lb > lp / 2) fail('blur did not halve the fine detail');
    }
    if (cards.gradient) {
      report.cards.gradient = { cornersPlain: +corners(p).toFixed(1), cornersGradient: +corners(cards.gradient).toFixed(1) };
      if (corners(cards.gradient) > corners(p) * 0.75) fail('the gradient did not darken the corners');
    }
    if (cards.grain) {
      const d = meanDiff(cards.grain, p);
      report.cards.grain = { meanDiffFromPlain: +d.toFixed(2) };
      if (d < 0.5) fail('the grain left no mark');
    }
    if (cards.file) {
      const d = meanDiff(cards.file, p);
      report.cards.file = { meanDiffFromBundled: +d.toFixed(2) };
      if (d > 2) fail('the file:// copy does not draw the bundled picture');
    }
  }
  // [line, the run it must match, required]: the app's mark (top-aligned,
  // and baseline-aligned) and, for the downloaded faces, the face's own mark.
  const pairs = [
    ['words-trailing', 'run', false],
    ['words-spaced', 'run', false],
    ['words-baseline', 'run', false],
    ['ownwords', 'ownrun', false],
  ];
  for (const id of ['hafs', 'indopak', 'warsh']) {
    for (const [k, ref] of pairs) {
      try {
        const r = textDiff(await grey(`text-${id}-${ref}`, true), await grey(`text-${id}-${k}`, true));
        report.text[`${id} ${k}`] = r;
      } catch (err: any) {
        if (!/missing/.test(err.message)) report.text[`${id} ${k}`] = err.message;
      }
    }
  }
  // The spike passes on text if ONE way of drawing words matches its run
  // for all three scripts (the ownwords way stands for Hafs by words-trailing).
  const ok = (k: string) => ['hafs', 'indopak', 'warsh'].every(id => {
    const r = report.text[`${id} ${k}`] ?? (k === 'ownwords' ? report.text[`${id} words-trailing`] : null);
    return r && r.worstWordMatch >= MATCH;
  });
  report.textWays = Object.fromEntries(['words-trailing', 'words-baseline', 'ownwords'].map(k => [k, ok(k)]));
  if (!Object.values(report.textWays).some(Boolean)) fail('no way of drawing word by word matched the run in all three scripts');
  console.log(JSON.stringify(report, null, 1));
  process.exit(report.failures.length ? 1 : 0);
})();
