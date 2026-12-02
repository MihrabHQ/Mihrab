/**
 * Found walking Ramadan on a device (2026-12-02):
 *
 *  - Today and the Log each hold their own prayer day (`usePrayerDay`), and
 *    shared ONE gate for "refresh on return to the app". Today's listener
 *    ran first and marked the gate; the Log's was told there was nothing to
 *    do, and went on showing the times of the day the app was started on —
 *    "Iftar 16:25" a fortnight later, and prayers greyed by an old Maghrib.
 *  - Choosing Mālikī renames `prayer.Fajr` to Ṣubḥ silently, so a screen
 *    already drawn kept "Fajr" while the next one said "Subh".
 */
import * as fs from 'fs';
import * as path from 'path';
import i18n from '../src/i18n';
import { applyMadhabNaming } from '../src/prayer/madhab';
import { dayTzFingerprint, forgetResyncGates, markResynced, shouldResync } from '../src/utils/resyncGate';

const HOOK = fs.readFileSync(path.join(__dirname, '..', 'src', 'hooks', 'usePrayerDay.ts'), 'utf8');

describe('the foreground refresh is gated per screen', () => {
  beforeEach(() => forgetResyncGates());

  it('the hook makes a key of its own for each instance, and gates on that', () => {
    expect(HOOK).toMatch(/resyncKeyRef\.current = `\$\{RESYNC_KEY\}\.\$\{\+\+resyncKeySeq\}`/);
    expect(HOOK).not.toMatch(/(shouldResync|markResynced)\(RESYNC_KEY,/);
    expect((HOOK.match(/(shouldResync|markResynced)\(resyncKey,/g) ?? []).length).toBe(3);
  });

  it('one screen refreshing on a new day does not stop the other', () => {
    const day1 = dayTzFingerprint(new Date(2027, 1, 7, 12));
    const day2 = dayTzFingerprint(new Date(2027, 1, 21, 12));
    const now = Date.now();
    markResynced('prayerDay.foreground.1', day1, now);
    markResynced('prayerDay.foreground.2', day1, now);
    // Back in the app a fortnight later: Today looks, and marks its gate…
    expect(shouldResync('prayerDay.foreground.1', day2, now + 1000)).toBe(true);
    markResynced('prayerDay.foreground.1', day2, now + 1000);
    // …and the Log, a moment after, still has its own look to take.
    expect(shouldResync('prayerDay.foreground.2', day2, now + 1001)).toBe(true);
    // (With one shared key it was refused: same fingerprint, inside the gap.)
    expect(shouldResync('prayerDay.foreground.1', day2, now + 1001)).toBe(false);
  });
});

describe('a change of madhab renames the dawn prayer on screens already drawn', () => {
  it('says so, once, when the name moves — and is quiet when it does not', async () => {
    await i18n.changeLanguage('en');
    applyMadhabNaming(i18n, null, 'en');
    const heard: string[] = [];
    const on = (lng: string) => heard.push(lng);
    i18n.on('languageChanged', on);
    try {
      applyMadhabNaming(i18n, 'maliki', 'en');
      expect(i18n.t('prayer.Fajr')).toBe('Subh');
      expect(heard).toEqual(['en']);
      // Re-applied on every hydration and language change: must not answer itself.
      applyMadhabNaming(i18n, 'maliki', 'en');
      expect(heard).toEqual(['en']);
      applyMadhabNaming(i18n, 'shafii', 'en');
      expect(i18n.t('prayer.Fajr')).toBe('Fajr');
      expect(heard).toEqual(['en', 'en']);
    } finally {
      i18n.off('languageChanged', on);
      applyMadhabNaming(i18n, null, 'en');
    }
  });
});

describe('a launch run stopped by Reduce Motion is ended after the render, not in it', () => {
  it('useLaunchWarp ends the run in an effect', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'boot', 'launchWarp.ts'), 'utf8');
    const hook = src.slice(src.indexOf('export function useLaunchWarp('), src.indexOf('/** Whether a launch run is drawing'));
    // Ending it wakes the card around the hero; in render that is React's
    // "Cannot update a component while rendering a different component".
    expect(hook).not.toMatch(/^\s*if \(enabled && reduceMotion && run\) endRun\(\);/m);
    expect(hook).toMatch(/useEffect\(\(\) => \{\s+if \(!stopped \|\| !run\) return;\s+endRun\(\);/);
  });
});
