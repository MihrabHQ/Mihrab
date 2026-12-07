/**
 * App Store, iPad 13″: seven panels, 2752×2064 (landscape).
 */
import path from 'node:path';
import { ROOT } from '../kit.mjs';
import { widePanels } from './_wide.mjs';

export const W = 2752;
export const H = 2064;
export const face = 'sf';
export const out = path.join(ROOT, 'branding/store-panels/appstore-ipad');

const P = widePanels({ kind: 'ipad', raw: 'ipad', phoneKind: 'iphone', phoneRaw: 'ios' });
// No panel names another platform: Apple refuses Android, Windows or Linux
// in an App Store listing (guideline 2.3.10), so the every-device panel,
// whose words name them, is Play's and F-Droid's alone.
export const panels = [P.hero, P.accuracy, P.spread, P.tilawah, P.remember, P.month];
