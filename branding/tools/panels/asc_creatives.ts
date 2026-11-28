/**
 * The App Store's product page header and search results pictures, through
 * the App Store Connect asset library.
 *
 *   node --experimental-strip-types --no-warnings branding/tools/panels/asc_creatives.ts list
 *   node --experimental-strip-types --no-warnings branding/tools/panels/asc_creatives.ts replace
 *
 * `replace` needs the version editable (not in review). For every locale that
 * has a header or search placement it uploads that locale's panel from
 * store-panels/appstore-header and appstore-search (English where the locale
 * has none built), deletes the old placement and places the new image. A
 * placement cannot be changed, only replaced. The key is asc.json, as for the
 * release tool.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Asc } from '../../../scripts/release/asc.ts';
import { realIo } from '../../../scripts/release/io.ts';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const asc = new Asc(realIo(), os.homedir());
const LANG: Record<string, string> = {
  'en-US': 'en', sv: 'sv', 'ar-SA': 'ar', 'de-DE': 'de', 'es-ES': 'es', 'fr-FR': 'fr', id: 'id',
  tr: 'tr', ru: 'ru', 'zh-Hans': 'zh', hi: 'hi', 'bn-BD': 'bn', 'ur-PK': 'ur',
};
const KINDS: Record<string, [string, string]> = {
  PRODUCT_PAGE_HEADER_ASSET: ['appstore-header', '01_header.png'],
  APP_STORE_SEARCH_RESULTS_ASSET: ['appstore-search', '01_search.png'],
};
const mode = process.argv[2] ?? 'list';
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

const app = (await asc.call('/v1/apps?filter[bundleId]=com.hassan.prayerapp')).data[0].id;
const versions = (await asc.call(`/v1/apps/${app}/appStoreVersions?filter[platform]=IOS&limit=1`)).data;
const version = versions[0];
console.log('version', version.attributes.versionString, version.attributes.appStoreState);
const library = (await asc.call(`/v1/apps/${app}/assetLibrary`)).data.id;

const uploaded = new Map<string, string>();
async function upload(file: string): Promise<string> {
  if (uploaded.has(file)) return uploaded.get(file)!;
  const buf = fs.readFileSync(file);
  const rel = path.relative(path.join(ROOT, 'branding/store-panels'), file).replace(/\//g, '-');
  const img = (await asc.call('/v1/appAssetLibraryImages', {
    data: {
      type: 'appAssetLibraryImages',
      attributes: { fileName: rel, fileSize: buf.length, category: 'CREATIVE_ASSETS', referenceName: `${rel.replace('.png', '')} ${version.attributes.versionString}` },
      relationships: { assetLibrary: { data: { type: 'appAssetLibraries', id: library } } },
    },
  })).data;
  for (const op of img.attributes.uploadOperations) {
    const headers: Record<string, string> = {};
    for (const h of op.requestHeaders ?? []) headers[h.name] = h.value;
    const r = await fetch(op.url, { method: op.method, headers, body: buf.subarray(op.offset, op.offset + op.length) });
    if (!r.ok) throw new Error(`upload ${rel}: ${r.status}`);
  }
  await asc.patch(`/v1/appAssetLibraryImages/${img.id}`, { data: { type: 'appAssetLibraryImages', id: img.id, attributes: { uploaded: true } } });
  for (let i = 0; i < 40; i++) {
    const s = (await asc.call(`/v1/appAssetLibraryImages/${img.id}`)).data.attributes;
    if (s.state === 'PREPARE_FOR_SUBMISSION') break;
    if (s.state === 'FAILED') throw new Error(`${rel}: processing failed: ${JSON.stringify(s.stateDetails)}`);
    await sleep(3000);
  }
  uploaded.set(file, img.id);
  return img.id;
}

const locs = (await asc.call(`/v1/appStoreVersions/${version.id}/appStoreVersionLocalizations?limit=50`)).data;
for (const loc of locs) {
  const locale = loc.attributes.locale;
  const placements = (await asc.call(`/v1/appStoreVersionLocalizations/${loc.id}/placements?limit=200`)).data.filter((p: any) => p.attributes.placementType in KINDS);
  if (!placements.length) { console.log(locale, 'no header or search picture'); continue; }
  for (const p of placements) {
    const [set, name] = KINDS[p.attributes.placementType];
    const own = path.join(ROOT, 'branding/store-panels', set, LANG[locale] ?? 'en', name);
    const file = fs.existsSync(own) ? own : path.join(ROOT, 'branding/store-panels', set, 'en', name);
    const what = `${locale} ${p.attributes.placementType} (${p.attributes.state}) <- ${path.relative(ROOT, file)}`;
    if (mode !== 'replace') { console.log(what); continue; }
    const image = await upload(file);
    await asc.write('DELETE', `/v1/appAssetLibraryPlacements/${p.id}`, undefined);
    const made = (await asc.call('/v1/appAssetLibraryPlacements', {
      data: {
        type: 'appAssetLibraryPlacements',
        attributes: { placementType: p.attributes.placementType, placementGroup: p.attributes.placementGroup },
        relationships: {
          image: { data: { type: 'appAssetLibraryImages', id: image } },
          appStoreVersionLocalization: { data: { type: 'appStoreVersionLocalizations', id: loc.id } },
        },
      },
    })).data;
    console.log(what, '->', made.attributes.state);
  }
}
console.log(mode === 'replace' ? 'REPLACED' : 'listed; nothing changed');
