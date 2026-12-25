#!/usr/bin/env node
/**
 * Gathers CANDIDATE backgrounds for the card editor, for Hassan to review
 * (docs/daily-cards-plan.md §2.6, §12.5 step 2). It decides nothing: every
 * candidate is written with `keep: null`, and only Hassan sets it.
 *
 *   node scripts/backgrounds/gather.ts            # every category
 *   node scripts/backgrounds/gather.ts sea night  # some categories
 *
 * Appends to scripts/backgrounds/sources.json (never removes, never
 * changes a reviewed item) and saves a preview of each candidate, about
 * 1600 px, to ~/Mihrab-backgrounds/previews/. Originals are downloaded only
 * for what Hassan keeps (build.ts).
 *
 * ── THE LICENCE IS READ FROM EACH ITEM'S OWN RECORD ───────────────────
 *
 *   Commons    the file's own licence template, searched for directly
 *              (`hastemplate:`), and its LicenseShortName confirmed: CC0,
 *              or a US-government work of the Park Service, NOAA, the
 *              Forest Service, BLM or Fish & Wildlife. Never a gallery's.
 *   NASA       the Image and Video Library; accepted only where every
 *              credit field is NASA alone (NASA, or NASA/<centre>). A
 *              partner's name (ESA, JPL-Caltech, STScI, a university, a
 *              photographer) rejects it: those are not public domain.
 *   ambientCG  CC0, the whole site.
 *   Poly Haven CC0, the whole site; skies only.
 *
 * `licenceEvidence` records what was read, and `retrieved` when.
 *
 * ── PEOPLE, ANIMALS AND THE REST ARE HASSAN'S TO JUDGE ────────────────
 *
 * A keyword screen on the title, description and categories drops the
 * obvious (people, animals, buildings of worship, flags, text) to save his
 * time. It is a screen, not a judgement: what passes still goes past him.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import https from 'https';

const SOURCES = path.join(import.meta.dirname, 'sources.json');
const HOME = path.join(os.homedir(), 'Mihrab-backgrounds');
const PREVIEWS = path.join(HOME, 'previews');
const MIN_SHORT = 1920;
const PER_CATEGORY = 40;
const UA = 'Mihrab-build/1.0 (https://github.com/MihrabHQ/Mihrab; backgrounds gatherer)';

const COMMONS_TEMPLATES = {
  'Cc-zero': 'CC0-1.0',
  'PD-USGov-NPS': 'PD-USGov',
  'PD-USGov-NOAA': 'PD-USGov',
  'PD-USGov-USDA-FS': 'PD-USGov',
  'PD-USGov-BLM': 'PD-USGov',
  'PD-USGov-FWS': 'PD-USGov',
};

/** What each category searches for, per source. Plain words, nothing clever. */
const PLAN: any = {
  night: { commons: ['milky way night sky', 'starry night sky', 'star trails'], polyhaven: ['night'] },
  dawn: { commons: ['sunrise sky clouds', 'dawn horizon', 'sunrise over mountains', 'sunrise sea'], polyhaven: ['sunrise', 'dawn', 'sunset'] },
  sea: { commons: ['ocean waves', 'sea horizon', 'calm sea', 'coast waves rocks'] },
  green: { commons: ['rain forest', 'raindrops leaves', 'green forest mist', 'moss forest'] },
  mountains: { commons: ['mountain range', 'sand dunes desert', 'canyon landscape', 'snow mountains'] },
  fields: { commons: ['meadow', 'grassland sunlight', 'wheat field', 'prairie'] },
  space: { nasa: ['earth from space', 'earth limb', 'aurora from space station', 'city lights earth night', 'clouds from orbit'] },
  textures: { ambientcg: ['Paper', 'Plaster', 'Fabric', 'Ground'] },
};

const PEOPLE: any = /\b(people|person|persons|man|men|woman|women|child|children|kid|kids|girl|boy|visitor|visitors|tourist|tourists|hiker|hikers|ranger|rangers|crowd|portrait|selfie|silhouette|family|camper|campers|kayak|climber|cyclist|biker|fisherman|worker|workers|volunteer|volunteers|student|students|astronaut|astronauts|crew|team|engineer|technician|wedding|swimmer|surfer|runner)\b/i;
const ANIMALS = /\b(bird|birds|deer|elk|moose|bear|horse|horses|cow|cows|cattle|dog|cat|bison|buffalo|sheep|goat|fish|whale|seal|seals|sea lion|wolf|fox|insect|butterfly|bee|camel|eagle|owl|gull|gulls|pelican|duck|geese|goose|heron|turtle|lizard|snake|frog|coyote|squirrel|rabbit|wildlife|animal|animals)\b/i;
const OTHER = /\b(church|cathedral|chapel|temple|mosque|cross|crucifix|statue|sculpture|monument|flag|flags|logo|sign|signs|graffiti|text|poster|car|cars|truck|bus|tent|cabin|house|houses|building|buildings|bridge|tower|lighthouse|ship|boat|boats|antenna|satellite dish|rocket|launch|shuttle|spacecraft|space station module|solar panel)\b/i;
const UNSPLASH = /unsplash/i;
const screen = (text: string) => PEOPLE.test(text) || ANIMALS.test(text) || OTHER.test(text);
const NASA_CREDIT = /^\s*NASA(\s*\/\s*[A-Z]{2,6})*\s*$/;

function get(url: any, { json = true, binary = false } = {}, hops = 0) {
  return new Promise((resolve, reject) => {
    https
      .get(url, { headers: { 'User-Agent': UA } }, (res: any) => {
        if ([301, 302, 303, 307, 308].includes(res.statusCode) && hops < 6) {
          res.resume();
          return resolve(get(new URL(res.headers.location, url).toString(), { json, binary }, hops + 1));
        }
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`${res.statusCode} ${url}`));
        }
        const chunks: any = [];
        res.on('data', (c: any) => chunks.push(c));
        res.on('end', () => {
          const buf = Buffer.concat(chunks);
          if (binary) return resolve(buf);
          const text = buf.toString('utf8');
          try {
            resolve(json ? JSON.parse(text) : text);
          } catch (e) {
            reject(new Error(`bad JSON from ${url}`));
          }
        });
      })
      .on('error', reject);
  });
}
const sleep = (ms: number | undefined) => new Promise(r => setTimeout(r, ms));
const today = () => new Date().toISOString().slice(0, 10);
const strip = (html: any) => String(html ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

async function commons(category: any, query: any) {
  const out: any = [];
  for (const [template, licence] of Object.entries<any>(COMMONS_TEMPLATES)) {
    const q = `hastemplate:"${template}" ${query} filew:>${MIN_SHORT - 1} fileh:>${MIN_SHORT - 1} filetype:bitmap`;
    const url =
      'https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=20' +
      `&gsrsearch=${encodeURIComponent(q)}&prop=imageinfo|categories&cllimit=50&iiprop=url|size|extmetadata&iiurlwidth=1600` +
      '&iiextmetadatafilter=LicenseShortName|License|Artist|Credit|ImageDescription|ObjectName';
    let data: any;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        data = await get(url);
      } catch (e: any) {
        data = { error: { info: e.message } };
      }
      // Commons answers a busy moment with an error object, not a failure: it
      // was skipped silently once, and sea came back with one candidate.
      if (!data.error) break;
      console.error(`  commons ${template} "${query}": ${data.error.info ?? data.error.code} (retrying)`);
      await sleep(5000 * (attempt + 1));
    }
    if (data.error) continue;
    for (const p of Object.values<any>(data.query?.pages ?? {})) {
      const ii: any = p.imageinfo?.[0];
      if (!ii) continue;
      const meta = ii.extmetadata ?? {};
      const short = meta.LicenseShortName?.value ?? '';
      const ok = licence === 'CC0-1.0' ? /^CC0/i.test(short) : /public domain/i.test(short);
      if (!ok) continue;
      if (Math.min(ii.width, ii.height) < MIN_SHORT) continue;
      const cats = (p.categories ?? []).map((c: { title: { title: any; }; }) => c.title).join(' ');
      const text: any = `${p.title} ${strip(meta.ImageDescription?.value)} ${strip(meta.ObjectName?.value)} ${cats}`;
      if (screen(text)) continue;
      // Plan §2.1: not Unsplash. Photos uploaded there before June 2017 were
      // CC0 and Commons tags them so, but whether one predates the change
      // rests on the uploader's word, and the rule is meant to leave no doubt.
      if (UNSPLASH.test(`${text} ${strip(meta.Credit?.value)} ${strip(meta.Artist?.value)}`)) continue;
      out.push({
        id: `c-${p.pageid}`,
        category,
        w: ii.width,
        h: ii.height,
        title: p.title.replace(/^File:/, ''),
        preview: ii.thumburl,
        source: {
          url: ii.descriptionurl,
          original: ii.url,
          author: strip(meta.Artist?.value) || null,
          institution: template === 'Cc-zero' ? null : template.replace('PD-USGov-', ''),
          licence,
          retrieved: today(),
          licenceEvidence: `Commons template {{${template}}}; LicenseShortName "${short}"`,
        },
      });
    }
    await sleep(300);
  }
  return out;
}

async function nasa(category: any, query: string | number | boolean) {
  const out: { id: string; category: any; w: number; h: number; title: any; preview: string; source: { url: string; original: string; author: any; institution: string; licence: string; retrieved: string; licenceEvidence: string; }; }[] = [];
  let data: any;
  try {
    data = await get(`https://images-api.nasa.gov/search?q=${encodeURIComponent(query)}&media_type=image&page_size=60`);
  } catch (e: any) {
    console.error(`  nasa "${query}": ${e.message}`);
    return out;
  }
  for (const item of data.collection?.items ?? []) {
    const d = item.data?.[0];
    if (!d) continue;
    const credits = [d.secondary_creator, d.photographer].filter(Boolean);
    if (credits.some(c => !NASA_CREDIT.test(c))) continue;
    const text = `${d.title} ${d.description ?? ''} ${(d.keywords ?? []).join(' ')}`;
    if (screen(text)) continue;
    let meta: any;
    try {
      meta = await get(`https://images-assets.nasa.gov/image/${encodeURIComponent(d.nasa_id)}/metadata.json`);
    } catch {
      continue;
    }
    const w = Number(meta['File:ImageWidth'] ?? meta['EXIF:ExifImageWidth'] ?? 0);
    const h = Number(meta['File:ImageHeight'] ?? meta['EXIF:ExifImageHeight'] ?? 0);
    if (Math.min(w, h) < MIN_SHORT) continue;
    // The metadata's own credit fields too: a partner named only there still rejects it.
    const metaCredit = [meta['XMP:Credit'], meta['IPTC:Credit'], meta['XMP:Creator'], meta['EXIF:Artist']].filter(Boolean).map(String);
    if (metaCredit.some(c => !/NASA/i.test(c) || /ESA|Caltech|STScI|AURA|JAXA|Universit|Institute/i.test(c))) continue;
    const base = `https://images-assets.nasa.gov/image/${encodeURIComponent(d.nasa_id)}/${encodeURIComponent(d.nasa_id)}`;
    out.push({
      id: `n-${d.nasa_id}`,
      category,
      w,
      h,
      title: d.title,
      preview: `${base}~medium.jpg`,
      source: {
        url: `https://images.nasa.gov/details/${encodeURIComponent(d.nasa_id)}`,
        original: `${base}~orig.jpg`,
        author: d.photographer ?? d.secondary_creator ?? 'NASA',
        institution: `NASA${d.center ? ` ${d.center}` : ''}`,
        licence: 'PD-USGov',
        retrieved: today(),
        licenceEvidence: `NASA Image and Video Library; credit fields: ${credits.length ? credits.join('; ') : '(none: NASA)'}; centre ${d.center ?? 'unknown'}`,
      },
    });
    await sleep(150);
  }
  return out;
}

async function ambientcg(category: any, query: string | number | boolean) {
  const out: { id: string; category: any; w: number; h: number; title: any; preview: any; source: { url: string; original: any; author: string; institution: null; licence: string; retrieved: string; licenceEvidence: string; }; }[] = [];
  let data: any;
  try {
    data = await get(`https://ambientcg.com/api/v2/full_json?type=Material&q=${encodeURIComponent(query)}&limit=30&include=downloadData,imageData`);
  } catch (e: any) {
    console.error(`  ambientcg "${query}": ${e.message}`);
    return out;
  }
  for (const a of data.foundAssets ?? []) {
    const dl = (a.downloadFolders?.default?.downloadFiletypeCategories?.zip?.downloads ?? []).find((x: any) => x.attribute === '4K-JPG');
    const preview = a.previewImage?.['1024-JPG-242424'] ?? a.previewImage?.['1024-PNG'] ?? null;
    if (!dl || !preview) continue;
    out.push({
      id: `a-${a.assetId}`,
      category,
      w: 4096,
      h: 4096,
      title: a.displayName ?? a.assetId,
      preview,
      source: {
        url: `https://ambientcg.com/view?id=${encodeURIComponent(a.assetId)}`,
        original: dl.fullDownloadPath ?? dl.downloadLink,
        author: 'ambientCG',
        institution: null,
        licence: 'CC0-1.0',
        retrieved: today(),
        licenceEvidence: 'ambientCG: every asset CC0 (ambientcg.com/license); the colour map of the 4K JPG set',
      },
    });
  }
  return out;
}

async function polyhaven(category: any, word: any) {
  const out: any = [];
  let list: any;
  try {
    list = await get('https://api.polyhaven.com/assets?t=hdris&c=skies');
  } catch (e: any) {
    console.error(`  polyhaven: ${e.message}`);
    return out;
  }
  for (const [slug, a] of Object.entries<any>(list)) {
    const hay: any = `${slug} ${a.name} ${(a.tags ?? []).join(' ')} ${(a.categories ?? []).join(' ')}`;
    if (!new RegExp(`\\b${word}\\b`, 'i').test(hay)) continue;
    if (screen(hay)) continue;
    let files: any;
    try {
      files = await get(`https://api.polyhaven.com/files/${encodeURIComponent(slug)}`);
    } catch {
      continue;
    }
    const tm = files.tonemapped;
    if (!tm?.url) continue;
    out.push({
      id: `p-${slug}`,
      category,
      w: 8192,
      h: 4096,
      title: a.name,
      preview: `https://cdn.polyhaven.com/asset_img/primary/${encodeURIComponent(slug)}.png?height=780`,
      source: {
        url: `https://polyhaven.com/a/${encodeURIComponent(slug)}`,
        original: tm.url,
        author: Object.keys(a.authors ?? {})[0] ?? 'Poly Haven',
        institution: null,
        licence: 'CC0-1.0',
        retrieved: today(),
        licenceEvidence: 'Poly Haven: every asset CC0 (polyhaven.com/license); the tonemapped JPG of the HDRI, sky only',
      },
      note: 'an equirectangular panorama: crop the sky only, never the stretched horizon',
    });
    await sleep(150);
  }
  return out;
}

const RUN: any = { commons, nasa, ambientcg, polyhaven };

async function main() {
  const wanted = process.argv.slice(2).filter(a => !a.startsWith('-'));
  const cats = wanted.length ? wanted : Object.keys(PLAN);
  const file = fs.existsSync(SOURCES) ? JSON.parse(fs.readFileSync(SOURCES, 'utf8')) : { note: '', items: [] };
  file.note =
    "Background candidates and Hassan's decisions (docs/daily-cards-plan.md §2). gather.ts appends candidates with keep: null; only Hassan sets keep, tier, category and focus (through the contact sheet, build.ts --apply). Never fetched by the app.";
  const have = new Set(file.items.map((i: { id: { id: any; }; }) => i.id));
  const stems = new Set(file.items.map((i: { title: { replace: (arg0: RegExp, arg1: string) => { (): any; new(): any; toLowerCase: { (): { title: string; }; new(): any; }; }; }; }) => i.title.replace(/\.[a-z0-9]+$/i, '').toLowerCase()));
  fs.mkdirSync(PREVIEWS, { recursive: true });
  for (const cat of cats) {
    if (!PLAN[cat]) throw new Error(`no such category: ${cat}`);
    const already = file.items.filter((i: any) => i.category === cat).length;
    let added = 0;
    for (const [src, queries] of Object.entries<any>(PLAN[cat])) {
      for (const q of queries) {
        if (already + added >= PER_CATEGORY) break;
        for (const c of await RUN[src](cat, q)) {
          // The same picture uploaded twice (a NARA scan as .tif and .jpg) is one candidate.
          const stem = c.title.replace(/\.[a-z0-9]+$/i, '').toLowerCase();
          if (have.has(c.id) || stems.has(stem) || already + added >= PER_CATEGORY) continue;
          stems.add(stem);
          try {
            const img: any = await get(c.preview, { binary: true });
            fs.writeFileSync(path.join(PREVIEWS, `${c.id}.jpg`), img);
          } catch (e: any) {
            console.error(`  preview ${c.id}: ${e.message}`);
            continue;
          }
          have.add(c.id);
          file.items.push({ ...c, keep: null, tier: null, focus: null });
          added++;
        }
      }
    }
    console.log(`${cat}: ${added} new candidates (${already + added} in all)`);
    fs.writeFileSync(SOURCES, `${JSON.stringify(file, null, 1)}\n`);
  }
}

if (process.argv[1] === import.meta.filename) {
  main().catch(e => {
    console.error(e.stack || e.message);
    process.exit(1);
  });
}

export { commons, nasa, ambientcg, polyhaven, screen, NASA_CREDIT };
