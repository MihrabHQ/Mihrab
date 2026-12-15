#!/usr/bin/env node
/**
 * The cards' grain tile (docs/daily-cards-plan.md §4.6, §12.2): 128×128
 * grey noise from the fixed seed 0x4d696872 ("Mihr"), so the same card
 * exports identically every time. The card draws it repeated at 2.5 %.
 *
 *   node scripts/daily/grain.js          # writes src/daily/card/grain.png
 *   node scripts/daily/grain.js --check  # exits 1 if the file is not what this writes
 */
'use strict';
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const OUT = path.join(__dirname, '..', '..', 'src', 'daily', 'card', 'grain.png');
const SIZE = 128;
const SEED = 0x4d696872;

function mulberry32(a) {
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

(async () => {
  const rand = mulberry32(SEED);
  const px = Buffer.alloc(SIZE * SIZE);
  for (let i = 0; i < px.length; i++) px[i] = Math.floor(rand() * 256);
  const png = await sharp(px, { raw: { width: SIZE, height: SIZE, channels: 1 } })
    .png({ compressionLevel: 9, adaptiveFiltering: false })
    .toBuffer();
  if (process.argv.includes('--check')) {
    const same = fs.existsSync(OUT) && Buffer.compare(fs.readFileSync(OUT), png) === 0;
    if (!same) {
      console.error('src/daily/card/grain.png is not what scripts/daily/grain.js writes.');
      process.exit(1);
    }
    return;
  }
  fs.writeFileSync(OUT, png);
  console.log(`wrote ${path.relative(process.cwd(), OUT)} (${png.length} bytes)`);
})();
