#!/usr/bin/env node
/**
 * The card backgrounds: the contact sheet Hassan reviews, his decisions, and
 * the build of what he kept (docs/daily-cards-plan.md §2, §12.5).
 *
 *   node scripts/backgrounds/build.ts --sheet                 # ~/Mihrab-backgrounds/review.html
 *   node scripts/backgrounds/build.ts --apply <decisions.json> # the sheet's export → sources.json
 *   node scripts/backgrounds/build.ts                         # build what is kept
 *   node scripts/backgrounds/build.ts --own                   # list Mihrab's own drawings in sources.json
 *
 * ── ONLY HASSAN DECIDES ───────────────────────────────────────────────
 *
 * The contact sheet shows every candidate with both crops drawn on it and
 * the dark hue its dim would take. He marks keep or drop, the tier and the
 * category, and clicks the picture where the crops should centre; the
 * sheet exports that as a file, and --apply writes it into sources.json.
 * Nothing else sets `keep`. The build takes `keep: true` items only, and an
 * item with no tier is refused, not guessed.
 *
 * ── WHAT THE BUILD WRITES ─────────────────────────────────────────────
 *
 *   assets/backgrounds/thumbs/<id>.webp     every kept item, every tier (the picker uses nothing else)
 *   assets/backgrounds/standard/<id>-<p|l>.webp   the Standard tier's crops (in the app)
 *   assets/backgrounds/manifest.json        hashes, sizes, lum/busy grids, scrim, focus, source, licence
 *   src/daily/backgroundAssets.generated.ts static requires for the above (Metro needs literal paths)
 *   ~/Mihrab-backgrounds/out/<id>-<p|l>.webp the Extended and Full crops, for upload.sh
 *
 * Portrait 1080×1920 and landscape 1920×1080, cut around `focus`, WebP
 * quality 82; thumbnails 240 px on the long side, quality 70.
 *
 * ── MIHRAB'S OWN PICTURES ─────────────────────────────────────────────
 *
 * An item whose licence is `Mihrab` (id `m-…`) is drawn by
 * scripts/backgrounds/generate/generate.py, not fetched: one drawing
 * composed for portrait and one for landscape, each at twice the crop
 * (`originals/<id>-p.png` 2160×3840, `originals/<id>-l.png` 3840×2160).
 * The build only resizes them, at quality 90, because a drawn gradient
 * shows compression that a photograph hides. `--own` adds or refreshes
 * their entries in sources.json from the generator's own list.
 *
 * `lum` is each 8×8 cell's mean relative luminance (WCAG), `busy` its
 * standard deviation, both of the crop as cut: what §5's readability rules
 * read, so the phone measures nothing. `scrim` is the crop's own dark hue:
 * the mean colour of its darkest quarter, taken to 8 % lightness.
 */
import { createRequire } from 'module';
import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import https from 'https';
import { execFileSync } from 'child_process';
const require = createRequire(import.meta.url);

const ROOT = path.join(import.meta.dirname, '..', '..');
const SOURCES = path.join(import.meta.dirname, 'sources.json');
const HOME = path.join(os.homedir(), 'Mihrab-backgrounds');
const PREVIEWS = path.join(HOME, 'previews');
const ORIGINALS = path.join(HOME, 'originals');
const OUT = path.join(HOME, 'out');
const ASSETS = path.join(ROOT, 'assets', 'backgrounds');
const GENERATED = path.join(ROOT, 'src', 'daily', 'backgroundAssets.generated.ts');
const CATEGORIES = ['night', 'dawn', 'sea', 'green', 'mountains', 'fields', 'space', 'textures'];
const TIERS = ['standard', 'extended', 'full'];
// CC0 and public domain only (docs/daily-cards-plan.md §2.1; Hassan kept the
// rule on 2026-12-16 rather than allow CC BY). PD-self: the photographer's own
// release into the public domain, Commons' {{PD-self}}.
const LICENCES = ['CC0-1.0', 'PD-USGov', 'PD-self', 'PDM-1.0', 'Mihrab'];
const CROPS = { p: [1080, 1920], l: [1920, 1080] };
const UA = 'Mihrab-build/1.0 (https://github.com/MihrabHQ/Mihrab; backgrounds build)';

const read = () => JSON.parse(fs.readFileSync(SOURCES, 'utf8'));
const write = (f: any) => fs.writeFileSync(SOURCES, `${JSON.stringify(f, null, 1)}\n`);
const sha = (buf: crypto.BinaryLike) => crypto.createHash('sha256').update(buf).digest('hex');

/** The crop rectangle, in source pixels, of aspect w:h around focus [fx, fy] (0..1). */
function cropRect(W: number, H: number, w: number, h: number, focus: number[] | undefined) {
  const scale = Math.min(W / w, H / h);
  const cw = Math.floor(w * scale);
  const ch = Math.floor(h * scale);
  const [fx, fy] = focus ?? [0.5, 0.5];
  const left = Math.max(0, Math.min(W - cw, Math.round(fx * W - cw / 2)));
  const top = Math.max(0, Math.min(H - ch, Math.round(fy * H - ch / 2)));
  return { left, top, width: cw, height: ch };
}

const lin = (c: number) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};

/** lum and busy 8×8 grids, and the scrim hue, of raw RGB pixels w×h. */
function measure(data: any[], w: number, h: number) {
  const lum = Array.from({ length: 8 }, () => Array(8).fill(0));
  const sq = Array.from({ length: 8 }, () => Array(8).fill(0));
  const n = Array.from({ length: 8 }, () => Array(8).fill(0));
  const all = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3;
      const L = 0.2126 * lin(data[i]) + 0.7152 * lin(data[i + 1]) + 0.0722 * lin(data[i + 2]);
      const gy = Math.min(7, Math.floor((y * 8) / h));
      const gx = Math.min(7, Math.floor((x * 8) / w));
      lum[gy][gx] += L;
      sq[gy][gx] += L * L;
      n[gy][gx]++;
      all.push([L, data[i], data[i + 1], data[i + 2]]);
    }
  }
  const r3 = (v: number) => Math.round(v * 1000) / 1000;
  const L = lum.map((row, y) => row.map((s, x) => r3(s / n[y][x])));
  const B = sq.map((row, y) => row.map((s, x) => r3(Math.sqrt(Math.max(0, s / n[y][x] - (lum[y][x] / n[y][x]) ** 2)))));
  all.sort((a, b) => a[0] - b[0]);
  const dark = all.slice(0, Math.max(1, Math.floor(all.length / 4)));
  const mean = (k: number) => dark.reduce((s, p) => s + p[k], 0) / dark.length;
  return { lum: L, busy: B, scrim: scrimOf(mean(1), mean(2), mean(3)) };
}

/** The dark hue: the colour's hue and (capped) saturation at 8 % lightness. */
function scrimOf(r: number, g: number, b: number) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let hue = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    hue = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    hue /= 6;
  }
  s = Math.min(s, 0.45);
  const L2 = 0.08;
  const q = L2 < 0.5 ? L2 * (1 + s) : L2 + s - L2 * s;
  const p = 2 * L2 - q;
  const f = (t: number) => {
    t = (t + 1) % 1;
    return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p;
  };
  const hex = (v: number) => Math.round(v * 255).toString(16).padStart(2, '0');
  return `#${hex(f(hue + 1 / 3))}${hex(f(hue))}${hex(f(hue - 1 / 3))}`;
}

function download(url: any, dest: any, hops = 0) {
  return new Promise((resolve, reject) => {
    https
      .get(url, { headers: { 'User-Agent': UA } }, (res: any) => {
        if ([301, 302, 303, 307, 308].includes(res.statusCode) && hops < 6) {
          res.resume();
          return resolve(download(new URL(res.headers.location, url).toString(), dest, hops + 1));
        }
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`${res.statusCode} ${url}`));
        }
        const tmp = `${dest}.part`;
        const f = fs.createWriteStream(tmp);
        res.pipe(f);
        f.on('finish', () => f.close(() => (fs.renameSync(tmp, dest), resolve(dest))));
        f.on('error', reject);
      })
      .on('error', reject);
  });
}

/** The original on disk: downloaded once; for ambientCG, the colour map out of its zip. */
async function original(item: { id: string; source: { original: string | URL; }; w: number; h: number; title: string; }) {
  fs.mkdirSync(ORIGINALS, { recursive: true });
  const isZip = item.id.startsWith('a-');
  // Commons files can be 100–300 MB (16K HDR TIFFs); the crops need a short
  // side of 1920. Commons renders any width on request, so ask for the
  // smallest whose short side still reaches it (never below 3840 wide), and
  // take the original only when it is already no larger than that.
  const fromCommons = new URL(item.source.original).hostname === 'upload.wikimedia.org' && item.w && item.h && item.title;
  const width = fromCommons ? Math.max(3840, Math.ceil((1920 * item.w) / Math.min(item.w, item.h))) : 0;
  // Commons renders at most 3840 wide; a panorama wider than 2:1 needs more,
  // so it takes the original.
  const scaled = fromCommons && width === 3840 && item.w > width;
  const file = scaled
    ? path.join(ORIGINALS, `${item.id}-w${width}.img`)
    : path.join(ORIGINALS, `${item.id}${isZip ? '.zip' : path.extname(new URL(item.source.original).pathname) || '.jpg'}`);
  const url = scaled
    ? `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(item.title.replace(/ /g, '_'))}?width=${width}`
    : item.source.original;
  if (!fs.existsSync(file)) await download(url, file);
  if (scaled) {
    // The recorded size can be off (a different revision of the file): when
    // the rendering's short side falls short, take the original.
    const m = await require('sharp')(file, { limitInputPixels: false }).metadata();
    if (Math.min(m.width, m.height) < 1920) {
      const again = path.join(ORIGINALS, `${item.id}-original.img`);
      if (!fs.existsSync(again)) {
        await download(item.source.original, again);
      }
      return again;
    }
  }
  if (!isZip) return file;
  const dir = path.join(ORIGINALS, item.id);
  if (!fs.existsSync(dir)) execFileSync('unzip', ['-q', '-o', file, '-d', dir]);
  const colour = fs.readdirSync(dir).find(n => /_Color\.(jpg|png)$/i.test(n));
  if (!colour) throw new Error(`${item.id}: no colour map in the zip`);
  return path.join(dir, colour);
}

// ── The contact sheet ────────────────────────────────────────────────

async function sheet() {
  const sharp = require('sharp');
  const f = read();
  const cards = [];
  for (const it of f.items) {
    const prev = path.join(PREVIEWS, `${it.id}.jpg`);
    if (!fs.existsSync(prev)) continue;
    const { data, info } = await sharp(prev).resize(96, 96, { fit: 'inside' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const { scrim } = measure(data, info.width, info.height);
    cards.push({
      id: it.id,
      cat: it.category,
      title: it.title,
      w: it.w,
      h: it.h,
      img: `previews/${it.id}.jpg`,
      url: it.source.url,
      licence: it.source.licence,
      who: [it.source.author, it.source.institution].filter(Boolean).join(' · ').slice(0, 120),
      evidence: it.source.licenceEvidence,
      note: it.note ?? '',
      scrim,
      keep: it.keep,
      tier: it.tier,
      focus: it.focus,
    });
  }
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Mihrab backgrounds — review</title>
<style>
body{font:14px/1.4 -apple-system,system-ui,sans-serif;margin:0;background:#111;color:#eee}
header{position:sticky;top:0;z-index:2;background:#1b1b1b;padding:10px 16px;border-bottom:1px solid #333;display:flex;gap:12px;align-items:center;flex-wrap:wrap}
header b{font-size:15px} button{font:inherit;padding:6px 12px;border-radius:6px;border:1px solid #555;background:#2a2a2a;color:#eee;cursor:pointer}
main{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:14px;padding:16px}
.c{background:#1c1c1c;border:2px solid #333;border-radius:10px;overflow:hidden}.c.keep{border-color:#2e8b57}.c.drop{opacity:.35}
.f{position:relative;cursor:crosshair;line-height:0}.f img{width:100%;display:block}
.r{position:absolute;border:2px solid;pointer-events:none}.r.p{border-color:#ffd54a}.r.l{border-color:#4ac8ff}
.dot{position:absolute;width:10px;height:10px;margin:-5px;border-radius:50%;background:#fff;box-shadow:0 0 0 2px #000;pointer-events:none}
.m{padding:8px 10px;line-height:1.5}.m small{color:#aaa;display:block}.row{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:6px}
.sw{display:inline-block;width:14px;height:14px;border-radius:3px;vertical-align:middle;border:1px solid #555}
a{color:#8cf}select{font:inherit;background:#2a2a2a;color:#eee;border:1px solid #555;border-radius:6px;padding:3px}
</style></head><body>
<header><b>Backgrounds: ${cards.length} candidates</b><span id="count"></span>
<span>Yellow: portrait crop · blue: landscape · click the picture to centre the crops</span>
<select id="filter"><option value="">all categories</option>${CATEGORIES.map(c => `<option>${c}</option>`).join('')}</select>
<button id="export">Export decisions</button></header><main id="g"></main>
<script>
const CATS=${JSON.stringify(CATEGORIES)},TIERS=${JSON.stringify(TIERS)},cards=${JSON.stringify(cards)};
const KEY='mihrab-bg-review';let st={};try{st=JSON.parse(localStorage.getItem(KEY)||'{}')}catch(e){}
for(const c of cards){st[c.id]=Object.assign({keep:c.keep,tier:c.tier||'full',category:c.cat,focus:c.focus||[.5,.5]},st[c.id]||{})}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(st))}catch(e){};count()};
function rect(W,H,w,h,f){const s=Math.min(W/w,H/h),cw=w*s,ch=h*s;let l=f[0]*W-cw/2,t=f[1]*H-ch/2;l=Math.max(0,Math.min(W-cw,l));t=Math.max(0,Math.min(H-ch,t));return[l/W,t/H,cw/W,ch/H]}
function draw(el,c){const s=st[c.id];for(const[k,w,h]of[['p',1080,1920],['l',1920,1080]]){const[l,t,cw,ch]=rect(c.w,c.h,w,h,s.focus);const r=el.querySelector('.r.'+k);Object.assign(r.style,{left:l*100+'%',top:t*100+'%',width:cw*100+'%',height:ch*100+'%'})}const d=el.querySelector('.dot');d.style.left=s.focus[0]*100+'%';d.style.top=s.focus[1]*100+'%'}
function card(c){const s=st[c.id],e=document.createElement('div');e.className='c '+(s.keep===true?'keep':s.keep===false?'drop':'');e.dataset.cat=s.category;
e.innerHTML='<div class="f"><img loading="lazy" src="'+c.img+'"><div class="r p"></div><div class="r l"></div><div class="dot"></div></div><div class="m"><div>'+c.title.replace(/</g,'&lt;')+'</div><small>'+c.w+'×'+c.h+' · '+c.licence+' · '+(c.who||'').replace(/</g,'&lt;')+'</small><small>'+c.evidence.replace(/</g,'&lt;')+'</small>'+(c.note?'<small>⚠ '+c.note+'</small>':'')+'<small>dim tint <span class="sw" style="background:'+c.scrim+'"></span> '+c.scrim+' · <a target="_blank" href="'+c.url+'">source</a></small><div class="row"><button data-k="1">Keep</button><button data-k="0">Drop</button><select class="cat">'+CATS.map(x=>'<option'+(x===s.category?' selected':'')+'>'+x+'</option>').join('')+'</select><select class="tier">'+TIERS.map(x=>'<option'+(x===s.tier?' selected':'')+'>'+x+'</option>').join('')+'</select></div></div>';
const f=e.querySelector('.f');f.addEventListener('click',ev=>{const b=f.getBoundingClientRect();s.focus=[+((ev.clientX-b.left)/b.width).toFixed(3),+((ev.clientY-b.top)/b.height).toFixed(3)];draw(e,c);save()});
e.querySelector('img').addEventListener('load',()=>draw(e,c));
for(const b of e.querySelectorAll('button'))b.addEventListener('click',()=>{s.keep=b.dataset.k==='1';e.className='c '+(s.keep?'keep':'drop');save()});
e.querySelector('.cat').addEventListener('change',ev=>{s.category=ev.target.value;e.dataset.cat=s.category;save()});
e.querySelector('.tier').addEventListener('change',ev=>{s.tier=ev.target.value;save()});return e}
const g=document.getElementById('g');for(const c of cards)g.appendChild(card(c));
function count(){const v=Object.values<any>(st),k=v.filter(x=>x.keep===true),by={};for(const x of k)by[x.category]=(by[x.category]||0)+1;
document.getElementById('count').textContent=k.length+' kept, '+v.filter(x=>x.keep===false).length+' dropped, '+v.filter(x=>x.keep==null).length+' undecided · standard: '+k.filter(x=>x.tier==='standard').length+' · '+CATS.map(c=>c+' '+(by[c]||0)).join(', ')}
count();document.getElementById('filter').addEventListener('change',ev=>{for(const e of g.children)e.style.display=!ev.target.value||e.dataset.cat===ev.target.value?'':'none'});
document.getElementById('export').addEventListener('click',()=>{const out={};for(const[id,s]of Object.entries<any>(st))if(s.keep!=null)out[id]=s;const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(out,null,1)],{type:'application/json'}));a.download='background-decisions.json';a.click()});
</script></body></html>`;
  const file = path.join(HOME, 'review.html');
  fs.writeFileSync(file, html);
  console.log(`${cards.length} candidates → ${file}`);
}

// ── Hassan's decisions → sources.json ────────────────────────────────

function apply(file: fs.PathOrFileDescriptor) {
  const decisions = JSON.parse(fs.readFileSync(file, 'utf8'));
  const f = read();
  let n = 0;
  for (const it of f.items) {
    const d = decisions[it.id];
    if (!d) continue;
    if (typeof d.keep !== 'boolean') continue;
    if (d.keep && !TIERS.includes(d.tier)) throw new Error(`${it.id}: kept without a tier`);
    if (!CATEGORIES.includes(d.category)) throw new Error(`${it.id}: category ${d.category}`);
    it.keep = d.keep;
    it.tier = d.keep ? d.tier : null;
    it.category = d.category;
    it.focus = Array.isArray(d.focus) ? d.focus.map((v: any) => Math.max(0, Math.min(1, Number(v)))) : [0.5, 0.5];
    n++;
  }
  write(f);
  console.log(`${n} decisions written into sources.json`);
}

// ── Mihrab's own pictures → sources.json ─────────────────────────────

/** Add or refresh the entries for the pictures generate.py draws, and write their review previews. */
async function own() {
  const sharp = require('sharp');
  const list = JSON.parse(execFileSync('python3', [path.join(import.meta.dirname, 'generate', 'generate.py'), '--list'], { encoding: 'utf8' }));
  const f = read();
  fs.mkdirSync(PREVIEWS, { recursive: true });
  let added = 0;
  for (const s of list) {
    const p = path.join(ORIGINALS, `${s.id}-p.png`);
    if (!fs.existsSync(p)) throw new Error(`${s.id}: not drawn yet`);
    await sharp(p).resize(720, 1280).jpeg({ quality: 85 }).toFile(path.join(PREVIEWS, `${s.id}.jpg`));
    const entry = {
      id: s.id,
      category: s.category,
      w: 2160,
      h: 3840,
      title: s.title,
      source: {
        url: `https://github.com/MihrabHQ/Mihrab/blob/main/scripts/backgrounds/generate/${s.module}.py`,
        original: null,
        author: 'Mihrab',
        institution: null,
        licence: 'Mihrab',
        retrieved: new Date().toISOString().slice(0, 10),
        licenceEvidence: `Drawn by scripts/backgrounds/generate/${s.module}.py (${s.scene}); Mihrab's own work, with no third-party material.`,
      },
      note: 'Portrait and landscape are separate drawings; the crop rectangles on this sheet do not apply.',
    };
    const at = f.items.findIndex((i: any) => i.id === s.id);
    if (at < 0) {
      f.items.push({ ...entry, keep: null, tier: null, focus: [0.5, 0.5] });
      added++;
    } else {
      const was = f.items[at];
      f.items[at] = { ...entry, source: { ...entry.source, retrieved: was.source?.retrieved ?? entry.source.retrieved }, keep: was.keep, tier: was.tier, focus: was.focus ?? [0.5, 0.5] };
    }
  }
  write(f);
  console.log(`${list.length} of Mihrab's own pictures in sources.json (${added} new, undecided until reviewed)`);
}

// ── The build ────────────────────────────────────────────────────────

async function build() {
  const sharp = require('sharp');
  const f = read();
  const kept = f.items.filter((i: any) => i.keep === true);
  const errors = [];
  for (const it of kept) {
    if (!TIERS.includes(it.tier)) errors.push(`${it.id}: no tier`);
    if (!CATEGORIES.includes(it.category)) errors.push(`${it.id}: category`);
    if (!LICENCES.includes(it.source?.licence)) errors.push(`${it.id}: licence ${it.source?.licence}`);
    if (!it.source?.url || !it.source?.licenceEvidence) errors.push(`${it.id}: no source or licence evidence`);
  }
  if (errors.length) throw new Error(errors.join('\n'));
  for (const d of ['thumbs', 'standard']) fs.mkdirSync(path.join(ASSETS, d), { recursive: true });
  fs.mkdirSync(OUT, { recursive: true });
  const manifest: any = [];
  for (const it of kept) {
    const own = it.source.licence === 'Mihrab';
    const master = (k: string) => path.join(ORIGINALS, `${it.id}-${k}.png`);
    const src = own ? master('p') : await original(it);
    if (own) for (const k of Object.keys(CROPS)) if (!fs.existsSync(master(k))) throw new Error(`${it.id}: ${master(k)} is not drawn yet (scripts/backgrounds/generate/generate.py)`);
    const img = sharp(src, { limitInputPixels: false }).rotate();
    const meta = await img.metadata();
    const W = meta.autoOrient?.width ?? meta.width;
    const H = meta.autoOrient?.height ?? meta.height;
    if (Math.min(W, H) < 1920) throw new Error(`${it.id}: ${W}×${H}, short side under 1920`);
    const crops: any = {};
    const lum: any = {};
    const busy: any = {};
    let scrim = null;
    for (const [k, [w, h]] of Object.entries<any>(CROPS)) {
      const r = cropRect(W, H, w, h, it.focus);
      const buf = own
        ? await sharp(master(k)).resize(w, h, { fit: 'fill', kernel: 'lanczos3' }).webp({ quality: 90, smartSubsample: true }).toBuffer()
        : await sharp(src, { limitInputPixels: false }).rotate().extract(r).resize(w, h).webp({ quality: 82 }).toBuffer();
      const name = `${it.id}-${k}.webp`;
      const dest = it.tier === 'standard' ? path.join(ASSETS, 'standard', name) : path.join(OUT, name);
      fs.writeFileSync(dest, buf);
      crops[k === 'p' ? 'portrait' : 'landscape'] = { file: name, sha256: sha(buf), bytes: buf.length };
      const small = await sharp(buf).resize(160, 160, { fit: 'inside' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      const m = measure(small.data, small.info.width, small.info.height);
      lum[k === 'p' ? 'portrait' : 'landscape'] = m.lum;
      busy[k === 'p' ? 'portrait' : 'landscape'] = m.busy;
      if (k === 'p') scrim = m.scrim;
    }
    const pr = cropRect(W, H, CROPS.p[0], CROPS.p[1], it.focus);
    const thumb = await sharp(src, { limitInputPixels: false }).rotate().extract(pr).resize(135, 240).webp({ quality: 70 }).toBuffer();
    fs.writeFileSync(path.join(ASSETS, 'thumbs', `${it.id}.webp`), thumb);
    crops.thumb = { file: `${it.id}.webp`, sha256: sha(thumb), bytes: thumb.length };
    manifest.push({
      id: it.id,
      category: it.category,
      tier: it.tier,
      crops,
      source: {
        url: it.source.url,
        author: it.source.author,
        institution: it.source.institution,
        licence: it.source.licence,
        retrieved: it.source.retrieved,
        licenceEvidence: it.source.licenceEvidence,
      },
      lum,
      busy,
      scrim,
      focus: it.focus ?? [0.5, 0.5],
      reviewed: true,
    });
    console.log(`  ${it.id} (${it.tier}, ${it.category})`);
  }
  manifest.sort((a: any, b: any) => CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category) || a.id.localeCompare(b.id));
  fs.writeFileSync(
    path.join(ASSETS, 'manifest.json'),
    `${JSON.stringify({ note: 'Written by scripts/backgrounds/build.ts from sources.json; do not edit. Every item reviewed by Hassan.', items: manifest })}\n`,
  );
  const std = manifest.filter((m: any) => m.tier === 'standard');
  const lines = [
    '// Written by scripts/backgrounds/build.ts; do not edit. Metro needs literal paths.',
    'export const THUMBS: Record<string, number> = {',
    ...manifest.map((m: any) => `  '${m.id}': require('../../assets/backgrounds/thumbs/${m.id}.webp'),`),
    '};',
    'export const STANDARD: Record<string, { portrait: number; landscape: number }> = {',
    ...std.map(
      (m: any) =>
        `  '${m.id}': { portrait: require('../../assets/backgrounds/standard/${m.id}-p.webp'), landscape: require('../../assets/backgrounds/standard/${m.id}-l.webp') },`,
    ),
    '};',
    '',
  ];
  fs.mkdirSync(path.dirname(GENERATED), { recursive: true });
  fs.writeFileSync(GENERATED, lines.join('\n'));
  const bytes: any = (dir: any) => fs.readdirSync(dir).reduce((s, n) => s + fs.statSync(path.join(dir, n)).size, 0);
  const inApp = bytes(path.join(ASSETS, 'thumbs')) + bytes(path.join(ASSETS, 'standard'));
  console.log(`${manifest.length} built; in the app ${(inApp / 1e6).toFixed(2)} MB; by tier ${TIERS.map(t => `${t} ${manifest.filter((m: any) => m.tier === t).length}`).join(', ')}`);
}

if (process.argv[1] === import.meta.filename) {
  const arg = process.argv[2];
  (arg === '--sheet' ? sheet() : arg === '--apply' ? Promise.resolve(apply(process.argv[3])) : arg === '--own' ? own() : build()).catch(e => {
    console.error(e.message);
    process.exit(1);
  });
}

export { measure };
