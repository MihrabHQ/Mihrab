/**
 * Settings is an index now, and this is what keeps it honest.
 *
 * Twelve cards in one scroll became seven destinations. The failure that
 * shape invites is a card still in the codebase but no longer reachable
 * from anywhere — nothing crashes, nothing fails to compile, the setting
 * simply cannot be found. So the sections are declared once, in
 * `subpages.tsx`, and both the index and the navigator read that list.
 */
import fs from 'fs';
import path from 'path';

const REPO = path.resolve(__dirname, '..');
const read = (p: string) => fs.readFileSync(path.join(REPO, p), 'utf-8');

const SUBPAGES = read('src/screens/settings/subpages.tsx');
const INDEX = read('src/screens/SettingsScreen.tsx');
const NAV = read('src/navigation/RootNavigator.tsx');
const TYPES = read('src/navigation/types.ts');

/** Every route named in the section list — sections and nested pages. */
const routes = [...SUBPAGES.matchAll(/route: '(Settings\w+)'/g)].map(m => m[1]);

/**
 * The nested ones: declared inside a `children:` block rather than at the
 * top level. They are NOT on the index — the only way in is the row their
 * parent draws, which `NestedPageRows` builds from this same list.
 */
const NESTED = read('src/screens/settings/NestedPageRows.tsx');
const nestedRoutes = [
  ...SUBPAGES.matchAll(/children: \[([\s\S]*?)\n {4}\],/g),
].flatMap(block =>
  [...block[1].matchAll(/route: '(Settings\w+)'/g)].map(m => m[1]),
);

/** Every settings card that still exists on disk. */
const cards = fs
  .readdirSync(path.join(REPO, 'src/screens/settings'))
  .filter(f => f.endsWith('Card.tsx'))
  .map(f => f.replace('.tsx', ''));

const pagesDir = 'src/screens/settings/pages';
const pageSources = fs
  .readdirSync(path.join(REPO, pagesDir))
  .filter(f => f.endsWith('.tsx'))
  .map(f => read(path.join(pagesDir, f)))
  // Settings → Devices is the pairing screen itself (nativeHeader).
  .concat(read('src/screens/SyncScreen.tsx'))
  .join('\n');

describe('the sections', () => {
  it('are declared once and read by both the index and the navigator', () => {
    expect(routes.length).toBeGreaterThanOrEqual(7);
    expect(INDEX).toMatch(/SETTINGS_SUBPAGES/);
    // The navigator registers the flattened list, so a nested page is on
    // the stack for the same reason its parent is.
    expect(NAV).toMatch(/SETTINGS_STACK_PAGES/);
    // The index must not hand-list them, or the two can drift.
    for (const route of routes) {
      expect(INDEX).not.toContain(`'${route}'`);
    }
  });

  it('each have a route on the root stack', () => {
    for (const route of routes) {
      expect(TYPES).toMatch(new RegExp(`\\b${route}:`));
    }
  });

  /**
   * The one that actually protects the user: a card nobody renders is a
   * setting nobody can reach, and it looks like nothing at all from the
   * outside.
   */
  it('between them render every settings card that exists', () => {
    const orphans = cards.filter(card => !pageSources.includes(`<${card}`));
    expect(orphans).toEqual([]);
  });
});

describe('the pages nested under a section', () => {
  it('exist, and stay off the index', () => {
    expect(nestedRoutes.length).toBeGreaterThanOrEqual(3);
    for (const route of nestedRoutes) {
      expect(TYPES).toMatch(new RegExp(`\\b${route}:`));
      // The index lists sections. A nested page reached from there as
      // well would be the same setting in two places.
      expect(INDEX).not.toContain(route);
    }
  });

  /**
   * The failure this shape invites, one level further down: a page
   * registered on the stack whose row nobody drew. Nothing crashes and
   * nothing fails to compile — the setting simply cannot be reached. So
   * the rows are generated from the same list the navigator reads.
   */
  it('are opened by rows generated from that same list', () => {
    expect(NESTED).toMatch(/nestedPagesOf\(parent\)/);
    expect(NESTED).toMatch(/navigation\.navigate\(/);
    expect(SUBPAGES).toMatch(/export function nestedPagesOf/);
    // And someone renders those rows for each parent that has children.
    const parents = [
      // No other `route:` may fall between the two, or a childless
      // section would claim the next section's children.
      ...SUBPAGES.matchAll(
        /route: '(Settings\w+)',(?:(?!route: ')[\s\S]){0,400}?children: \[/g,
      ),
    ].map(m => m[1]);
    expect(parents.length).toBeGreaterThan(0);
    // The rows live on the CARD a page draws, not the page: AboutCard and
    // QuranCard render theirs.
    const rendered =
      pageSources +
      read('src/screens/settings/AboutCard.tsx') +
      read('src/screens/settings/QuranCard.tsx');
    for (const parent of parents) {
      expect(rendered).toContain(`<NestedPageRows parent="${parent}"`);
    }
  });
});

describe('the index itself', () => {
  it('holds no picker state — the pages own their modals', () => {
    expect(INDEX).not.toMatch(/Modal/);
  });

  it('sits in the same frame as its sections, now that it is pushed rather than a tab', () => {
    expect(INDEX).toMatch(/<SettingsPage>/);
  });
});

describe('every subpage', () => {
  /**
   * The header used to be the native stack's, compacted with
   * `headerLargeTitle: false`. It is the PAGE's now: the native one is
   * hidden and SettingsPage draws the same pinned bar the Duas category
   * view draws — opaque `palette.bg`, a `TabBackButton`, bold title — so
   * the bar is the page's own colour rather than UIKit/Material chrome
   * that drifts from it under a themed palette. `headerBackTitle` stays
   * set: it is the value the drawn button is labelled from.
   */
  it('draws its own bar, with a back title that says where back is', () => {
    expect(NAV).toMatch(
      /headerShown: false,[\s\S]{0,200}headerBackTitle: t\(page\.backTitleKey\)/,
    );
    const settingsPage = read('src/screens/settings/SettingsPage.tsx');
    expect(settingsPage).toMatch(
      /cameFromSettings\s*\?\s*t\(page\?\.backTitleKey \?\? 'nav\.settings'\)\s*:\s*t\('common\.back'/,
    );
    expect(settingsPage).toMatch(/<TabBackButton[\s\S]{0,160}label=\{backLabel\}/);
    // "Settings" for a section; the section's own name for a page nested
    // under it — "‹ Settings" from two levels down points past where back
    // actually goes.
    expect(SUBPAGES).toMatch(/backTitleKey: 'nav\.settings'/);
    expect(SUBPAGES).toMatch(/backTitleKey: page\.titleKey/);
  });

  it('sits in the shared frame rather than rolling its own scroll view', () => {
    const files = fs
      .readdirSync(path.join(REPO, pagesDir))
      .filter(f => f.endsWith('.tsx'));
    // Less the sections that keep their own screen under the native
    // header — Devices is the pairing screen (see `nativeHeader`).
    const ownScreens = (SUBPAGES.match(/^\s+nativeHeader: true,$/gm) ?? []).length;
    expect(ownScreens).toBe(1);
    expect(files.length).toBe(routes.length - ownScreens);
    for (const f of files) {
      const src = read(path.join(pagesDir, f));
      expect(src).toMatch(/<SettingsPage/);
      expect(src).not.toMatch(/<ScrollView/);
    }
  });
});

/**
 * The reorganisation of 2026-12: what moved, pinned so it does not drift back.
 */
describe('where things are', () => {
  const page = (f: string) => read(`src/screens/settings/pages/${f}.tsx`);

  it('Notifications holds what announces: no Live Activity, no silence card, no Log group', () => {
    const n = page('NotificationSettingsScreen');
    for (const gone of ['<LiveActivityCard', '<PrayerSilenceCard', '<LogRemindersGroup']) expect(n).not.toContain(gone);
    for (const kept of ['<NotificationsCard', '<MalikiAlertsCard', '<RamadanAlertsGroup']) expect(n).toContain(kept);
  });

  it('the Live Activity is with the widgets, under a name that says so', () => {
    expect(page('WidgetsSettingsScreen')).toContain('<LiveActivityCard onOpenShowFromPicker={openShowFrom} />');
    expect(SUBPAGES).toContain("titleKey: liveActivityHere ? 'settings.sectionWidgetsLive' : 'settings.sectionWidgets'");
  });

  it('silencing the phone is a page under Notifications, on Android only', () => {
    expect(SUBPAGES).toMatch(/route: 'SettingsPrayerSilence',\s*platforms: \['android'\],/);
    expect(page('PrayerSilenceSettingsScreen')).toContain('<PrayerSilenceCard');
    // A nested page off its platform is neither registered nor given a row.
    expect(SUBPAGES).toMatch(/\(page\.children \?\? \[\]\)\.filter\(nestedHere\)/);
    expect(SUBPAGES).toMatch(/children \?\? \[\]\)\.filter\(nestedHere\);\s*\}/);
  });

  it('the Log has a section; the calendar and Ramadan dates a page under Prayer times', () => {
    expect(SUBPAGES).toContain("route: 'SettingsLog'");
    expect(page('LogSettingsScreen')).toContain('<LogRemindersGroup />');
    const cal = page('CalendarSettingsScreen');
    expect(cal).toContain('<HijriCalendarCard />');
    expect(cal).toContain('<RamadanDatesCard />');
    expect(page('PrayerTimesSettingsScreen')).not.toContain('<HijriCalendarCard');
  });

  it('the Quran page is five groups and four pages, not eleven groups', () => {
    const card = read('src/screens/settings/QuranCard.tsx');
    for (const moved of ['settings-keep-awake', 'settings-touch-lock', 'settings-volume-keys', 'settings-khatmah-pacing', 'settings-islamic-day', 'settings-bookmark-colour-reuse']) {
      expect(card).not.toContain(moved);
    }
    const reading = read('src/screens/settings/QuranWhileReadingCard.tsx');
    for (const id of ['settings-keep-awake', 'settings-touch-lock', 'settings-volume-keys']) expect(reading).toContain(id);
    const khatmah = read('src/screens/settings/QuranKhatmahCard.tsx');
    for (const id of ['settings-khatmah-pacing', 'settings-islamic-day', 'settings-bookmark-colour-reuse']) expect(khatmah).toContain(id);
  });

  it('the backup is with sync; About keeps it only where there is no such section', () => {
    expect(read('src/screens/SyncScreen.tsx').split('<BackupRow />').length - 1).toBe(2);
    const about = read('src/screens/settings/AboutCard.tsx');
    expect(about).toContain('{IS_WEB_APP || devicesSectionShown() ? null : (');
    expect(about).not.toContain("navigate('SettingsDevices')");
    // What is new, writing to us and privacy first; set up again and Reset are with the data, last.
    expect(about.indexOf("t('settings.sectionAbout')")).toBeLessThan(about.indexOf("t('settings.dataAndPrivacy')"));
    const data = about.slice(about.indexOf("t('settings.dataAndPrivacy')"), about.indexOf('styles.versionBlock'));
    expect(data).toContain("t('settings.replayOnboarding')");
    expect(data).toContain("t('settings.resetApp'");
  });
});
