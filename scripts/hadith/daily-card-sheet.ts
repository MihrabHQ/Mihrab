#!/usr/bin/env node
/**
 * The hadith-of-the-day candidates as cards, for Hassan's review (STOP 3,
 * docs/daily-cards-plan.md §6): one card at a time, in any of the 13 app
 * languages, kept or dropped with one key.
 *
 *   node scripts/hadith/daily-card-sheet.ts              # reads build/hadith/v1/
 *   node scripts/hadith/daily-card-sheet.ts --packs <dir>
 *
 * Writes ~/Mihrab-review/hadith-cards.html (outside the repository: it holds
 * HadeethEnc's texts, which the repository does not keep). Reads
 * scripts/hadith/daily-card-draft.json for the candidates and
 * daily-picks.json for today's list, which is shown as a badge, not as a
 * choice: nothing is preselected. Its export is the picks file's shape,
 * `{ picks, dropped }`; the agent writes `picks` into daily-picks.json.
 *
 * The card here is a sketch of the app's (dark ground, Arabic, the hadith,
 * the explanation, the reference); it is for judging the content. The app's
 * own fit is measured by the fit sweep.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';

const ROOT = path.join(import.meta.dirname, '..', '..');
const args = process.argv.slice(2);
const at = args.indexOf('--packs');
const PACKS = at >= 0 ? args[at + 1] : path.join(ROOT, 'build', 'hadith', 'v1');
const LANGS = ['en', 'sv', 'ar', 'bn', 'de', 'es', 'fr', 'hi', 'id', 'ru', 'tr', 'ur', 'zh'];
const OUT_DIR = path.join(os.homedir(), 'Mihrab-review');

const load: any = (rel: string) => JSON.parse(fs.readFileSync(path.join(PACKS, rel), 'utf8'));

const draft = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'daily-card-draft.json'), 'utf8'));
const today = new Set(JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'daily-picks.json'), 'utf8')).picks);
const packs: any = {};
for (const l of LANGS) packs[l] = new Map(load(`henc/all/${l}.json`).entries.map((e: { id: any; }) => [e.id, e]));

const cards = draft.candidates.map((c: any) => {
  const text: any = {};
  for (const l of LANGS) {
    const e = packs[l].get(c.id);
    if (e) text[l] = { t: e.t, h: e.h, e: c.explanation ? e.e : null, a: e.a, g: e.g };
  }
  const ar = packs.ar.get(c.id);
  return { id: c.id, today: today.has(c.id), explanation: c.explanation, langs: c.langs, arabic: ar?.ar ?? packs.en.get(c.id)?.ar ?? '', text };
});

const html = `<!doctype html><meta charset="utf-8"><title>Hadith of the day — review</title>
<style>
body{margin:0;font:15px system-ui;background:#151515;color:#eee;display:flex;height:100vh}
aside{width:300px;overflow:auto;border-right:1px solid #333;background:#1b1b1b}
aside div{padding:6px 10px;border-bottom:1px solid #262626;cursor:pointer;font-size:13px;display:flex;gap:8px}
aside div.cur{background:#2c3a33}aside .k{color:#6bd18f}aside .d{color:#d66}aside .u{color:#777}
main{flex:1;display:flex;flex-direction:column;align-items:center;overflow:auto;padding:14px}
.bar{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:12px}
.card{width:450px;min-height:800px;border-radius:14px;padding:56px 44px;box-sizing:border-box;background:linear-gradient(#1d2b3a,#2a3d3a 60%,#1b2420);display:flex;flex-direction:column;justify-content:center;gap:22px;text-align:center}
.ar{font:26px/1.9 "Geeza Pro","Amiri","Noto Naskh Arabic",serif;direction:rtl}
.tr{font-size:16px;line-height:1.55}.ex{font-size:13px;line-height:1.5;color:#cfd6d2;border-top:1px solid #ffffff30;padding-top:14px}
.ref{font-size:11px;color:#c9cfcb;line-height:1.6}.rtl{direction:rtl}
.badge{background:#3a3220;color:#f2cc6b;border-radius:10px;padding:2px 8px;font-size:12px}
button{padding:8px 14px;font-size:14px;border-radius:8px;border:0;cursor:pointer}.keep{background:#2f6b4a;color:#fff}.drop{background:#6b2f2f;color:#fff}
small{color:#999}
</style>
<aside id="list"></aside>
<main>
<div class="bar"><b id="pos"></b><span id="counts"></span>
<label>Language <select id="lang">${LANGS.map(l => `<option>${l}</option>`).join('')}</select></label>
<button id="x">Export picks</button></div>
<div class="bar"><button class="keep" id="k">Keep (K)</button><button class="drop" id="d">Drop (D)</button><small>← → move · K keep · D drop · U undecided · 1–9 language</small></div>
<div class="bar" id="meta"></div>
<div class="card" id="card"></div>
</main>
<script>
const C=${JSON.stringify(cards)};const K='mihrab-hadith-review-v1';
let st={},lang='en',cur=0;try{const s=JSON.parse(localStorage.getItem(K)||'{}');st=s.st||{};lang=s.lang||'en';cur=s.cur||0}catch(e){}
const save=()=>{try{localStorage.setItem(K,JSON.stringify({st,lang,cur}))}catch(e){}};
const esc=s=>String(s??'').replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'})[c]);
const sel=document.getElementById('lang');sel.value=lang;sel.onchange=()=>{lang=sel.value;save();show()};
function list(){const L=document.getElementById('list');L.innerHTML='';C.forEach((c,i)=>{const d=document.createElement('div');if(i===cur)d.className='cur';const s=st[c.id];
d.innerHTML='<span class="'+(s==='keep'?'k':s==='drop'?'d':'u')+'">'+(s==='keep'?'✓':s==='drop'?'✗':'·')+'</span><span>'+esc(c.id)+(c.today?' ★':'')+' '+esc((c.text.en||c.text[c.langs[0]]||{}).t||'').slice(0,60)+'</span>';d.onclick=()=>{cur=i;save();show()};L.appendChild(d)});
L.children[cur]?.scrollIntoView({block:'nearest'})}
function show(){const c=C[cur];const t=c.text[lang];const fb=!t;const T=t||c.text.en;const rtl=lang==='ar'||lang==='ur';
document.getElementById('pos').textContent=(cur+1)+' / '+C.length;
const n={keep:0,drop:0};for(const c of C)if(st[c.id])n[st[c.id]]++;document.getElementById('counts').textContent='kept '+n.keep+' · dropped '+n.drop+' · left '+(C.length-n.keep-n.drop);
document.getElementById('meta').innerHTML=(c.today?'<span class="badge">in today\\'s list</span>':'')+(c.explanation?'':'<span class="badge">explanation too long: card without it</span>')+(fb?'<span class="badge">not in '+lang+': shown in English</span>':'')+'<small>'+c.langs.length+'/13 languages · now: '+(st[c.id]||'undecided')+'</small>';
document.getElementById('card').innerHTML='<div class="ar">'+esc(c.arabic)+'</div>'+(lang==='ar'?'':'<div class="tr '+(rtl&&!fb?'rtl':'')+'">'+esc(T.h)+'</div>')+(T.e?'<div class="ex '+(rtl&&!fb?'rtl':'')+'">'+esc(T.e)+'</div>':'')+'<div class="ref">'+esc(T.a)+' · '+esc(T.g)+'<br>Source: HadeethEnc.com · '+esc(c.id)+'<br>Mihrab</div>';
list()}
function set(v){st[C[cur].id]=v;if(v===undefined)delete st[C[cur].id];save();if(cur<C.length-1&&v)cur++;show()}
document.getElementById('k').onclick=()=>set('keep');document.getElementById('d').onclick=()=>set('drop');
addEventListener('keydown',e=>{if(e.target.tagName==='SELECT')return;const k=e.key.toLowerCase();
if(k==='arrowright'||k==='arrowdown'){cur=Math.min(C.length-1,cur+1);save();show();e.preventDefault()}else if(k==='arrowleft'||k==='arrowup'){cur=Math.max(0,cur-1);save();show();e.preventDefault()}
else if(k==='k')set('keep');else if(k==='d')set('drop');else if(k==='u')set(undefined);else if(/^[1-9]$/.test(k)){lang=${JSON.stringify(LANGS)}[+k-1]||lang;sel.value=lang;save();show()}});
document.getElementById('x').onclick=()=>{const picks=C.filter(c=>st[c.id]==='keep').map(c=>c.id),dropped=C.filter(c=>st[c.id]==='drop').map(c=>c.id);
const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({picks,dropped,undecided:C.length-picks.length-dropped.length},null,1)],{type:'application/json'}));a.download='hadith-picks.json';a.click()};
show();
</script>`;

fs.mkdirSync(OUT_DIR, { recursive: true });
const out = path.join(OUT_DIR, 'hadith-cards.html');
fs.writeFileSync(out, html);
console.log(`${cards.length} candidates (${cards.filter((c: { explanation: { explanation: any; }; }) => c.explanation).length} with their explanation, ${cards.filter((c: { today: { today: any; }; }) => c.today).length} in today's list) → ${out}`);
