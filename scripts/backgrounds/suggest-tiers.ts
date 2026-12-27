#!/usr/bin/env node
/**
 * A suggestion for the tiers (docs/daily-cards-plan.md §2.4), for Hassan to
 * confirm: never written into sources.json by itself.
 *
 *   node scripts/backgrounds/suggest-tiers.ts   → ~/Mihrab-backgrounds/tiers.html
 *
 * Per category, the kept photos are ordered calmest first — the least
 * variation of brightness where the text sits (`busy` over the middle of
 * the frame, the measure §5 reads) — and the first is suggested for
 * Standard (in the app), the next seven for Extended (one download; eight
 * a category with Standard's), the rest for Full. The sheet shows them in
 * that order with the suggestion selected; he changes any, and its
 * "Export tiers" writes the same file `build.ts --apply` reads.
 */
import { createRequire } from 'module';
import fs from 'fs';
import os from 'os';
import path from 'path';
const require = createRequire(import.meta.url);

const SOURCES = path.join(import.meta.dirname, 'sources.json');
const HOME = path.join(os.homedir(), 'Mihrab-backgrounds');
const PREVIEWS = path.join(HOME, 'previews');
const STANDARD = 1;
const EXTENDED = 8;

/** Mean `busy` over the middle of an 8×8 grid: rows 2–5, columns 1–6. */
function calm(busy: number[][]) {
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
  const { measure } = require('./build.ts');
  const file = JSON.parse(fs.readFileSync(SOURCES, 'utf8'));
  const kept = file.items.filter((i: any) => i.keep === true);
  const rows = [];
  for (const it of kept) {
    const prev = path.join(PREVIEWS, `${it.id}.jpg`);
    if (!fs.existsSync(prev)) continue;
    const { data, info } = await sharp(prev).resize(96, 96, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    rows.push({ it, score: calm(measure(data, info.width, info.height).busy) });
  }
  const byCat: any = {};
  for (const r of rows) (byCat[r.it.category] ??= []).push(r);
  const cards: { id: any; cat: string; title: any; img: string; focus: any; score: number; tier: string; }[] = [];
  for (const [cat, list] of Object.entries<any>(byCat)) {
    list.sort((a: { score: number; }, b: { score: number; }) => a.score - b.score);
    list.forEach((r: { it: { id: any; title: any; focus: any; }; score: number; }, i: number) => {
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
<style>body{font:14px system-ui;background:#111;color:#eee;margin:0}header{position:sticky;top:0;z-index:2;background:#1b1b1b;padding:10px 16px;border-bottom:1px solid #333;display:flex;gap:12px;align-items:center;flex-wrap:wrap}
h2{margin:18px 16px 6px}main{display:flex;flex-wrap:wrap;gap:12px;padding:0 16px}.c{width:var(--w);background:#1c1c1c;border-radius:8px;overflow:hidden}.c img{width:100%;aspect-ratio:3/2;object-fit:cover;display:block;cursor:zoom-in}
.c div{padding:6px 8px}small{color:#999}select{width:100%;margin-top:4px}.standard{outline:3px solid #6bd18f}.extended{outline:3px solid #6b9bd1}
#lb{position:fixed;inset:0;background:#000e;z-index:5;display:none;gap:16px;padding:16px;box-sizing:border-box}#lb.on{display:flex}
#lb .full{flex:1;min-width:0;display:flex;align-items:center;justify-content:center}#lb .full img{max-width:100%;max-height:100%;object-fit:contain}
#lb .side{width:300px;display:flex;flex-direction:column;gap:10px}#lb .p{width:100%;aspect-ratio:9/16;background-size:cover;border-radius:10px;position:relative;overflow:hidden}
#lb .p span{position:absolute;left:12%;right:12%;top:30%;color:#fff;text-shadow:0 1px 6px #000c;font:22px/1.5 serif;text-align:center}
#lb button{padding:8px;font-size:15px}#lb .on3{outline:2px solid #fff}</style>
<header><b>Tiers</b><span id="n"></span><label>Size <input id="sz" type="range" min="220" max="900" value="420"></label><button id="x">Export tiers</button><small>Click a photo to see it full size. There: ← → to move, 1 Standard · 2 Extended · 3 Full, Esc to close.</small></header>
<div id="g"></div>
<div id="lb"><div class="full"><img id="lbi"></div><div class="side"><div id="lbt"></div><small id="lbs"></small><div>As a story card (9:16):</div><div class="p" id="lbp"><span>بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ<br>In the name of Allah, the Most Merciful</span></div>
<div style="display:flex;gap:6px"><button data-t="standard">1 Standard</button><button data-t="extended">2 Extended</button><button data-t="full">3 Full</button></div><button id="lbc">Close (Esc)</button></div></div>
<script>
const C=${JSON.stringify(cards)};const K='mihrab-tiers-v1';let st={};try{st=JSON.parse(localStorage.getItem(K)||'{}')}catch(e){}
for(const c of C)if(!st[c.id])st[c.id]=c.tier;const els={};
const save=()=>{try{localStorage.setItem(K,JSON.stringify(st))}catch(e){}count()};
const setTier=(c,t)=>{st[c.id]=t;const e=els[c.id];e.className='c '+t;e.querySelector('select').value=t;save()};
const sz=document.getElementById('sz');const applySize=()=>document.documentElement.style.setProperty('--w',sz.value+'px');sz.oninput=applySize;applySize();
const g=document.getElementById('g');for(const cat of [...new Set(C.map(c=>c.cat))]){const h=document.createElement('h2');h.textContent=cat;g.appendChild(h);const m=document.createElement('main');g.appendChild(m);
for(const c of C.filter(c=>c.cat===cat)){const e=document.createElement('div');els[c.id]=e;e.className='c '+st[c.id];e.innerHTML='<img loading="lazy" src="'+c.img+'"><div>'+c.title.replace(/</g,'&lt;').slice(0,80)+'<br><small>calm '+c.score+' · suggested '+c.tier+'</small><select>'+['standard','extended','full'].map(t=>'<option'+(t===st[c.id]?' selected':'')+'>'+t+'</option>').join('')+'</select></div>';
e.querySelector('select').addEventListener('change',ev=>setTier(c,ev.target.value));e.querySelector('img').addEventListener('click',()=>open(C.indexOf(c)));m.appendChild(e)}}
const lb=document.getElementById('lb');let cur=-1;
function show(){const c=C[cur];document.getElementById('lbi').src=c.img;const p=document.getElementById('lbp');p.style.backgroundImage='url('+c.img+')';p.style.backgroundPosition=(c.focus[0]*100)+'% '+(c.focus[1]*100)+'%';
document.getElementById('lbt').textContent=c.cat+' — '+c.title;document.getElementById('lbs').textContent='calm '+c.score+' · suggested '+c.tier+' · now '+st[c.id];
lb.querySelectorAll('[data-t]').forEach(b=>b.classList.toggle('on3',b.dataset.t===st[c.id]))}
function open(i){cur=i;lb.classList.add('on');show()}function close(){lb.classList.remove('on');els[C[cur].id]?.scrollIntoView({block:'center'})}
lb.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{setTier(C[cur],b.dataset.t);show()});document.getElementById('lbc').onclick=close;
addEventListener('keydown',e=>{if(!lb.classList.contains('on'))return;if(e.key==='Escape')close();else if(e.key==='ArrowRight'){cur=Math.min(C.length-1,cur+1);show()}else if(e.key==='ArrowLeft'){cur=Math.max(0,cur-1);show()}
else if('123'.includes(e.key)){setTier(C[cur],['standard','extended','full'][+e.key-1]);show()}});
function count(){const by={};for(const c of C)by[st[c.id]]=(by[st[c.id]]||0)+1;document.getElementById('n').textContent=Object.entries<any>(by).map(([k,v])=>k+' '+v).join(' · ')}count();
document.getElementById('x').addEventListener('click',()=>{const out={};for(const c of C)out[c.id]={keep:true,tier:st[c.id],category:c.cat,focus:c.focus};const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(out,null,1)],{type:'application/json'}));a.download='background-tiers.json';a.click()});
</script>`;
  fs.writeFileSync(path.join(HOME, 'tiers.html'), html);
  console.log(`${cards.length} kept → ${path.join(HOME, 'tiers.html')}`);
  for (const [cat, list] of Object.entries<any>(byCat)) console.log(`  ${cat}: ${list.length} (standard ${Math.min(STANDARD, list.length)}, extended ${Math.max(0, Math.min(EXTENDED, list.length) - STANDARD)})`);
}

main().catch(e => {
  console.error(e.stack || e.message);
  process.exit(1);
});
