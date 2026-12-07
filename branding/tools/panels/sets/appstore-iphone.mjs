/**
 * App Store, iPhone 6.9″: ten panels (Apple's cap), 1320×2868.
 * App Store Connect scales these to every smaller iPhone class.
 */
import path from 'node:path';
import { ROOT } from '../kit.mjs';
import { phonePanels } from './_phone.mjs';

export const W = 1320;
export const H = 2868;
export const face = 'sf';
export const out = path.join(ROOT, 'branding/store-panels/appstore-iphone');

const P = phonePanels({ kind: 'iphone', raw: 'ios', tabletKind: 'ipad', tabletRaw: 'ipad' });
// No panel names another platform: Apple refuses Android, Windows or Linux
// in an App Store listing (guideline 2.3.10), so the every-device panel,
// whose words name them, is Play's and F-Droid's alone.
export const panels = [P.hero, P.accuracy, P.mushaf, P.recite, P.tilawah, P.understand, P.hadith, P.hifz, P.remember, P.dayIos];
