#!/usr/bin/env node
/**
 * Two copies of the desktop app syncing through one folder — the check that
 * folder sync works on Windows and Linux, run on whichever of them this is.
 *
 *   node scripts/sync-pair.ts            # after `npm run build`
 *
 * Two profiles (two "devices"), one shared folder. The folder dialog is
 * answered from the main process, since nobody is there to click it. Each
 * device chooses the folder and pairs with the other's code; device A logs
 * a prayer and syncs; device B syncs and must show it logged. Exits 1 if it
 * does not.
 */
import path from 'path';
import fs from 'fs';
import os from 'os';
import playwrightCore from 'playwright-core';
const { _electron: electron } = playwrightCore;

const root = process.env.SYNC_PAIR_DIR
  ? (fs.mkdirSync(process.env.SYNC_PAIR_DIR, { recursive: true }), process.env.SYNC_PAIR_DIR)
  : fs.mkdtempSync(path.join(os.tmpdir(), 'mihrab-sync-'));
const folder = path.join(root, 'shared');
fs.mkdirSync(folder);

// The sync identity is only kept in a real keyring; on Linux CI that is the
// one ci-keyring.sh starts. Playwright's Electron loader appends
// --password-store=basic to every app it launches, after our own arguments,
// so the choice goes through MIHRAB_CHROMIUM_ARGS, which main.js appends
// after the loader has run.
const chromiumArgs = [
  process.env.MIHRAB_CHROMIUM_ARGS,
  process.env.MIHRAB_PASSWORD_STORE && `--password-store=${process.env.MIHRAB_PASSWORD_STORE}`,
]
  .filter(Boolean)
  .join(' ');

async function open(name: string) {
  const profile = path.join(root, name);
  const app = await electron.launch({
    // Linux CI runs the unpackaged Electron, whose sandbox helper is not
    // set up; the packaged app's is (see the deb's postinst).
    // Two windows, one on top of the other: Chromium slows the timers of a
    // window it thinks is hidden, and A — under B from B's launch on —
    // typed into its place search and never saw the results, its debounce
    // waiting on a timer that hardly ran (B, on top, found them at once).
    args: [
      ...(process.platform === 'linux' ? ['--no-sandbox'] : []),
      '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows',
      '--disable-renderer-backgrounding',
      path.join(import.meta.dirname, '..'),
    ],
    env: { ...process.env, MIHRAB_USER_DATA: profile, NODE_ENV: '', MIHRAB_CHROMIUM_ARGS: chromiumArgs },
  });
  // What the secure store has to work with: the sync identity needs a
  // real keyring, and when it has none this is the line that says so.
  const keyring = await app.evaluate(async ({ app: electronApp, safeStorage }) => {
    await electronApp.whenReady();
    let roundTrip;
    try {
      roundTrip = safeStorage.decryptString(safeStorage.encryptString('x')) === 'x' ? 'ok' : 'mismatch';
    } catch (e: any) {
      roundTrip = String(e && e.message);
    }
    const backend = safeStorage.getSelectedStorageBackend ? safeStorage.getSelectedStorageBackend() : 'n/a';
    return { backend, available: safeStorage.isEncryptionAvailable(), roundTrip };
  });
  console.log(`[${name}] keyring`, JSON.stringify(keyring));
  // The folder dialog, answered.
  await app.evaluate(({ dialog }, dir) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [dir] });
  }, folder);
  const page = await app.firstWindow();
  // Early afternoon today, so there are prayers already in to log.
  const noon = new Date();
  noon.setHours(14, 0, 0, 0);
  await page.clock.install({ time: noon });
  await page.reload();
  page.on('pageerror', e => console.log(`[${name}:uncaught] ${e.message}`));
  await page.waitForLoadState('domcontentloaded');
  const say = (...a: string[]) => console.log(`[${name}]`, ...a);
  const click = async (re: string | RegExp, wait = 1500) => {
    // The window clicked in is the window in front (see `front`).
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.focus());
    const els = page.getByText(re);
    for (let i = (await els.count()) - 1; i >= 0; i--) {
      if (await els.nth(i).isVisible()) {
        await els.nth(i).click();
        await page.waitForTimeout(wait);
        return true;
      }
    }
    say('missing', String(re));
    return false;
  };
  return { app, page, say, click };
}

// The device being driven, in front, as a person would have it: the page's
// clock (page.clock) is moved on by the page's own frames, which a window
// under the other one may not get.
async function front(d: { app: { evaluate: (arg0: ({ BrowserWindow }: { BrowserWindow: any; }) => void) => any; }; }) {
  await d.app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows()[0];
    w.show();
    w.focus();
  });
}

async function onboard(d: any) {
  await front(d);
  await d.page.waitForTimeout(3000);
  await d.click(/^Continue$/);
  await d.click(/^Search or enter coordinates$/);
  await d.page.locator('input').first().fill('Stockholm');
  // The results come from OpenStreetMap over the network, and a CI runner
  // waits on it anywhere from a moment to many seconds: a fixed 2.5 s
  // looked before they had come, and the device never got past
  // onboarding (A's screenshot showed the result there by the end).
  const city = /^Stockholm, Stockholm Municipality$/;
  await d.page
    .getByText(city)
    .first()
    .waitFor({ state: 'visible', timeout: 45_000 })
    .catch(() => d.say('no search result after 45 s'));
  await d.click(city, 2500);
  for (let i = 0; i < 10; i++) {
    if (!(await d.click(/^(Continue|Next|Skip|Not now|Get started|Done|Maybe later|Start)$/))) break;
  }
  await d.page.waitForTimeout(2500);
}

// Settings → Devices, the pairing page (its own section since it moved
// out of About). Settings is behind Today's cog since the Hadith tab took
// its place in the bar: a button with a label and no text, so it is found
// by its test id, from Today.
async function openSync(d: any) {
  await front(d);
  const cog = () => d.page.getByTestId('today-settings').first();
  if (!(await cog().isVisible().catch(() => false))) {
    const tab = d.page.getByRole('tab', { name: /Today/ }).first();
    if (await tab.count()) await tab.click();
    await d.page.waitForTimeout(1500);
  }
  if (await cog().isVisible().catch(() => false)) {
    await cog().click();
    await d.page.waitForTimeout(1500);
  } else {
    d.say('missing the settings cog');
  }
  // The row is "Sync & backup" since Settings was reorganised (2.43.0);
  // "Devices" is the older name, and now a heading inside the page.
  await d.click(/^(Sync & backup|Devices)$/, 2500);
}

async function code(d: { app?: playwrightCore.ElectronApplication; page: any; say?: (...a: any[]) => void; click?: (re: any, wait?: number) => Promise<boolean>; }) {
  const text = await d.page.evaluate(() => document.body.innerText);
  const m = text.match(/MHRB-[A-Z0-9-]{6,}/);
  if (!m) throw new Error('no pairing code on the sync page');
  return m[0];
}

async function pairWith(d: any, other: any) {
  await front(d);
  const input = d.page.getByPlaceholder(/MHRB/).first();
  await input.fill(other);
  await d.click(/^Pair$/, 1500);
  await d.click(/^Pair$/, 2500); // the confirmation
}

// Put away anything over the page — an alert's OK, a sheet's Not now, or
// Esc — until "Sync now" can be clicked, without leaving the Sync page.
async function clear(d: any) {
  await front(d);
  for (let i = 0; i < 4; i++) {
    const target = d.page.getByText(/^Sync now$/).first();
    if (await target.count()) {
      try {
        await target.click({ trial: true, timeout: 1500 });
        return;
      } catch {}
    }
    if (!(await d.click(/^(OK|Not now|Close|Done|Maybe later)$/, 800))) {
      await d.page.keyboard.press('Escape');
      await d.page.waitForTimeout(800);
    }
  }
  if (!(await d.page.getByText(/^Sync now$/).count())) await openSync(d);
}

// Back out of Devices (Esc is the app's back), to Today.
async function home(d: any) {
  await front(d);
  for (let i = 0; i < 2; i++) {
    await d.page.keyboard.press('Escape');
    await d.page.waitForTimeout(800);
  }
  const tab = d.page.getByRole('tab', { name: /Today/ }).first();
  if (await tab.count()) await tab.click();
  else await d.click(/^Today$/);
  await d.page.waitForTimeout(2500);
}

const loggedChecks = (d: { app?: playwrightCore.ElectronApplication; page: any; say?: (...a: string[]) => void; click?: (re: string | RegExp, wait?: number) => Promise<boolean>; }) =>
  d.page.evaluate(() =>
    [...document.querySelectorAll('[role=checkbox]')]
      .map(e => e.getAttribute('aria-label') || '')
      .filter(l => /logged/i.test(l)),
  );

(async () => {
  const a: any = await open('A');
  const b = await open('B');
  try {
    await onboard(a);
    await onboard(b);
    await openSync(a);
    await openSync(b);
    await a.click(/^Choose a folder$/, 2000);
    await b.click(/^Choose a folder$/, 2000);
    const codeA = await code(a);
    const codeB = await code(b);
    a.say('code', codeA);
    b.say('code', codeB);
    await pairWith(a, codeB);
    await pairWith(b, codeA);
    a.say('folder after pairing', fs.readdirSync(folder).join(', '));

    // A logs the last prayer that has come in today, and syncs.
    await home(a);
    const mark = a.page.getByRole('checkbox', { name: /^Mark .* as prayed$/ }).last();
    if (!(await mark.count())) throw new Error('no prayer to log on A yet today');
    const which: any = await mark.getAttribute('aria-label');
    await mark.click();
    await a.page.waitForTimeout(1500);
    a.say('logged', which, JSON.stringify(await loggedChecks(a)));
    await openSync(a);
    await a.click(/^Sync now$/, 4000);
    a.say('sync now:', (await a.page.evaluate(() => document.body.innerText)).match(/Synced|Nothing new|didn’t finish[^\n]*/)?.[0]);
    a.say('folder after A synced', fs.readdirSync(folder).join(', '));

    // B syncs, and the log has to be there. Whatever B was left showing
    // after pairing (a sheet, an alert) is put away first.
    await b.page.screenshot({ path: path.join(root, 'B-before-sync.png') });
    b.say('before sync now:', (await b.page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ').slice(0, 300));
    await clear(b);
    await b.click(/^Sync now$/, 4000);
    await b.page.screenshot({ path: path.join(root, 'B-synced.png') });
    b.say('after sync now:', (await b.page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ').slice(0, 300));
    await b.click(/^OK$/, 800);
    await home(b);
    await b.page.screenshot({ path: path.join(root, 'B-today.png') });
    const onB: any = await loggedChecks(b);
    b.say('logged on B', JSON.stringify(onB));
    const ok = onB.some((l: string) => which && l.startsWith(which.replace(/^Mark (.*) as prayed$/, '$1')));
    console.log(ok ? 'SYNC OK' : 'SYNC FAILED');
    process.exitCode = ok ? 0 : 1;
  } finally {
    await a.page.screenshot({ path: path.join(root, 'A.png') }).catch(() => undefined);
    await b.page.screenshot({ path: path.join(root, 'B.png') }).catch(() => undefined);
    console.log('screens and folder in', root);
    await a.app.close();
    await b.app.close();
  }
})().catch(e => {
  console.error(e);
  process.exit(1);
});
