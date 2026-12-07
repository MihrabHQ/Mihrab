/**
 * The App Store's screenshots, through the App Store Connect API.
 *
 *   node --experimental-strip-types --no-warnings branding/tools/panels/asc_screenshots.ts list [X.Y.Z]
 *   node --experimental-strip-types --no-warnings branding/tools/panels/asc_screenshots.ts replace X.Y.Z
 *
 * `list` says what each locale's iPhone and iPad sets hold on the version
 * (the newest iOS version when none is named) and changes nothing.
 * `replace` needs the version editable — created, not yet in review: for
 * every locale it uploads that locale's panels from store-panels/
 * appstore-iphone and appstore-ipad (English where the locale has none
 * built), waits for Apple to process each, and only then deletes what the
 * set held before, so a failed upload leaves the old pictures in place.
 * The new ones end up in the panels' own order.
 *
 * The Mac's pictures are not here: the Mac is not sold through the App
 * Store (Homebrew), and a macOS version has no screenshot sets to fill.
 * The key is asc.json, as for the release tool.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Asc } from '../../../scripts/release/asc.ts';
import { realIo } from '../../../scripts/release/io.ts';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const P = path.join(ROOT, 'branding/store-panels');
const asc = new Asc(realIo(), os.homedir());
const LANG: Record<string, string> = {
  'en-US': 'en', sv: 'sv', 'ar-SA': 'ar', 'de-DE': 'de', 'es-ES': 'es', 'fr-FR': 'fr', id: 'id',
  tr: 'tr', ru: 'ru', 'zh-Hans': 'zh', hi: 'hi', 'bn-BD': 'bn', 'ur-PK': 'ur',
};
// Apple's display type -> the set that fills it. 6.9" (1320×2868) and 13" (2752×2064).
const SETS: Record<string, string> = {
  APP_IPHONE_67: 'appstore-iphone',
  APP_IPAD_PRO_3GEN_129: 'appstore-ipad',
};
const EDITABLE = new Set(['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED']);
const [mode = 'list', wanted] = process.argv.slice(2);
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

const app = (await asc.call('/v1/apps?filter[bundleId]=com.hassan.prayerapp')).data[0].id;
const versions = (
  await asc.call(
    `/v1/apps/${app}/appStoreVersions?filter[platform]=IOS&limit=5${wanted ? `&filter[versionString]=${wanted}` : ''}`,
  )
).data;
if (!versions.length) throw new Error(`no iOS App Store version ${wanted ?? ''} — create it first (appstore-metadata --create)`);
const version = versions[0];
const state = version.attributes.appStoreState ?? version.attributes.appVersionState;
console.log('version', version.attributes.versionString, state);
if (mode === 'replace') {
  if (!wanted) throw new Error('replace needs the version, e.g. replace 2.43.0');
  if (!EDITABLE.has(state)) throw new Error(`version ${wanted} is ${state}: screenshots can only change before review`);
}

function panels(set: string, lang: string): string[] {
  const own = path.join(P, set, lang);
  const dir = fs.existsSync(own) && fs.readdirSync(own).some(f => f.endsWith('.png')) ? own : path.join(P, set, 'en');
  return fs
    .readdirSync(dir)
    .filter(f => f.endsWith('.png'))
    .sort()
    .map(f => path.join(dir, f));
}

async function uploadOne(setId: string, file: string): Promise<string> {
  const buf = fs.readFileSync(file);
  const name = path.basename(file);
  const shot = (
    await asc.call('/v1/appScreenshots', {
      data: {
        type: 'appScreenshots',
        attributes: { fileName: name, fileSize: buf.length },
        relationships: { appScreenshotSet: { data: { type: 'appScreenshotSets', id: setId } } },
      },
    })
  ).data;
  for (const op of shot.attributes.uploadOperations) {
    const headers: Record<string, string> = {};
    for (const h of op.requestHeaders ?? []) headers[h.name] = h.value;
    const r = await fetch(op.url, { method: op.method, headers, body: buf.subarray(op.offset, op.offset + op.length) });
    if (!r.ok) throw new Error(`upload ${name}: ${r.status}`);
  }
  const md5 = crypto.createHash('md5').update(buf).digest('hex');
  await asc.write('PATCH', `/v1/appScreenshots/${shot.id}`, {
    data: { type: 'appScreenshots', id: shot.id, attributes: { uploaded: true, sourceFileChecksum: md5 } },
  });
  for (let i = 0; i < 60; i++) {
    const s = (await asc.call(`/v1/appScreenshots/${shot.id}`)).data.attributes.assetDeliveryState;
    if (s?.state === 'COMPLETE') return shot.id;
    if (s?.state === 'FAILED') throw new Error(`${name}: processing failed: ${JSON.stringify(s.errors)}`);
    await sleep(3000);
  }
  throw new Error(`${name}: not processed after three minutes`);
}

const locs = (await asc.call(`/v1/appStoreVersions/${version.id}/appStoreVersionLocalizations?limit=50`)).data;
for (const loc of locs) {
  const locale = loc.attributes.locale;
  const sets = (await asc.call(`/v1/appStoreVersionLocalizations/${loc.id}/appScreenshotSets?limit=50`)).data;
  for (const [type, setName] of Object.entries(SETS)) {
    let set = sets.find((s: any) => s.attributes.screenshotDisplayType === type);
    const files = panels(setName, LANG[locale] ?? 'en');
    const before = set ? (await asc.call(`/v1/appScreenshotSets/${set.id}/appScreenshots?limit=50`)).data : [];
    const what = `${locale} ${type}: ${before.length} now <- ${files.length} from ${path.relative(ROOT, path.dirname(files[0]))}`;
    if (mode !== 'replace') {
      console.log(what);
      continue;
    }
    if (!set) {
      set = (
        await asc.call('/v1/appScreenshotSets', {
          data: {
            type: 'appScreenshotSets',
            attributes: { screenshotDisplayType: type },
            relationships: { appStoreVersionLocalization: { data: { type: 'appStoreVersionLocalizations', id: loc.id } } },
          },
        })
      ).data;
    }
    // The new ones first: the old stay until every new one is processed.
    // Apple holds at most ten a set, so the old are let go just ahead of
    // the room they take.
    const fresh: string[] = [];
    const old = before.map((s: any) => s.id);
    for (const f of files) {
      while (old.length && old.length + fresh.length >= 10) {
        await asc.write('DELETE', `/v1/appScreenshots/${old.shift()}`, undefined);
      }
      fresh.push(await uploadOne(set.id, f));
    }
    for (const id of old) await asc.write('DELETE', `/v1/appScreenshots/${id}`, undefined);
    await asc.write('PATCH', `/v1/appScreenshotSets/${set.id}/relationships/appScreenshots`, {
      data: fresh.map(id => ({ type: 'appScreenshots', id })),
    });
    console.log(what, '-> replaced');
  }
}
console.log(mode === 'replace' ? 'REPLACED' : 'listed; nothing changed');
