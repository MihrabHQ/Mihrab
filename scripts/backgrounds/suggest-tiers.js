#!/usr/bin/env node
/**
 * A suggestion for the tiers (docs/daily-cards-plan.md §2.4), for Hassan to
 * confirm: never written into sources.json by itself.
 *
 *   node scripts/backgrounds/suggest-tiers.js   → ~/Mihrab-backgrounds/tiers.html
 *
 * Per category, the kept photos are ordered calmest first — the least
 * variation of brightness where the text sits (`busy` over the middle of
 * the frame, the measure §5 reads) — and the first is suggested for
 * Standard (in the app), the next seven for Extended (one download; eight
 * a category with Standard's), the rest for Full. The sheet shows them in
 * that order with the suggestion selected; he changes any, and its
 * "Export tiers" writes the same file `build.js --apply` reads.
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const SOURCES = path.join(__dirname, 'sources.json');
const HOME = path.join(os.homedir(), 'Mihrab-backgrounds');
const PREVIEWS = path.join(HOME, 'previews');
const STANDARD = 1;
const EXTENDED = 8;

/** Mean `busy` over the middle of an 8×8 grid: rows 2–5, columns 1–6. */
function calm(busy) {
  let s = 0;
  let n = 0;
  for (let y = 2; y <= 5; y++) for (let x = 1; x <= 6; x++) {
    s += busy[y][x];
    n++;
  }
  return s / n;
}

async function main() {
  const sharp = require('sharp');
  const { measure } = require('./build');
  const file = JSON.parse(fs.readFileSync(SOURCES, 'utf8'));
  const kept = file.items.filter(i => i.keep === true);
  const rows = [];
  for (const it of kept) {
    const prev = path.join(PREVIEWS, `${it.id}.jpg`);
    if (!fs.existsSync(prev)) continue;
    const { data, info } = await sharp(prev).resize(96, 96, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    rows.push({ it, score: calm(measure(data, info.width, info.height).busy) });
  }
  const byCat = {};
  for (const r of rows) (byCat[r.it.category] ??= []).push(r);
  const cards = [];
  for (const [cat, list] of Object.entries(byCat)) {
    list.sort((a, b) => a.score - b.score);
    list.forEach((r, i) => {
      cards.push({
        id: r.it.id,
        cat,
        title: r.it.title,
        img: `previews/${r.it.id}.jpg`,
        focus: r.it.focus ?? [0.5, 0.5],
        score: Math.round(r.score * 1000) / 1000,
        tier: i < STANDARD ? 'standard' : i < EXTENDED ? 'extended' : 'full',
      });
    });
  }
  const html = `<!doctype html><meta charset="utf-8"><title>Mihrab backgrounds — tiers</title>
<style>body{font:14px system-ui;background:#111;color:#eee;margin:0}header{position:sticky;top:0;background:#1b1b1b;padding:10px 16px;border-bottom:1px solid #333;display:flex;gap:12px;align-items:center}
h2{margin:18px 16px 6px}main{display:flex;flex-wrap:wrap;gap:10px;padding:0 16px}.c{width:220px;background:#1c1c1c;border-radius:8px;overflow:hidden}.c img{width:220px;height:146px;object-fit:cover;display:block}
.c div{padding:6px 8px}small{color:#999}select{width:100%;margin-top:4px}.standard{outline:3px solid #6bd18f}.extended{outline:3px solid #6b9bd1}</style>
<header><b>Tiers</b><span id="n"></span><button id="x">Export tiers</button><small>Suggested: calmest first per category. Standard = in the app (1 per category), Extended = one download (8 per category with Standard), Full = the rest.</small></header>
<div id="g"></div><script>
const C=${JSON.stringify(cards)};const K='mihrab-tiers-v1';let st={};try{st=JSON.parse(localStorage.getItem(K)||'{}')}catch(e){}
for(const c of C)if(!st[c.id])st[c.id]=c.tier;const save=()=>{try{localStorage.setItem(K,JSON.stringify(st))}catch(e){}count()};
const g=document.getElementById('g');for(const cat of [...new Set(C.map(c=>c.cat))]){const h=document.createElement('h2');h.textContent=cat;g.appendChild(h);const m=document.createElement('main');g.appendChild(m);
for(const c of C.filter(c=>c.cat===cat)){const e=document.createElement('div');e.className='c '+st[c.id];e.innerHTML='<img loading="lazy" src="'+c.img+'"><div>'+c.title.replace(/</g,'&lt;').slice(0,60)+'<br><small>calm '+c.score+' · suggested '+c.tier+'</small><select>'+['standard','extended','full'].map(t=>'<option'+(t===st[c.id]?' selected':'')+'>'+t+'</option>').join('')+'</select></div>';
e.querySelector('select').addEventListener('change',ev=>{st[c.id]=ev.target.value;e.className='c '+st[c.id];save()});m.appendChild(e)}}
function count(){const by={};for(const c of C)by[st[c.id]]=(by[st[c.id]]||0)+1;document.getElementById('n').textContent=Object.entries(by).map(([k,v])=>k+' '+v).join(' · ')}count();
document.getElementById('x').addEventListener('click',()=>{const out={};for(const c of C)out[c.id]={keep:true,tier:st[c.id],category:c.cat,focus:c.focus};const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(out,null,1)],{type:'application/json'}));a.download='background-tiers.json';a.click()});
</script>`;
  fs.writeFileSync(path.join(HOME, 'tiers.html'), html);
  console.log(`${cards.length} kept → ${path.join(HOME, 'tiers.html')}`);
  for (const [cat, list] of Object.entries(byCat)) console.log(`  ${cat}: ${list.length} (standard ${Math.min(STANDARD, list.length)}, extended ${Math.max(0, Math.min(EXTENDED, list.length) - STANDARD)})`);
}

main().catch(e => {
  console.error(e.stack || e.message);
  process.exit(1);
});
