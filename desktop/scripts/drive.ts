#!/usr/bin/env node
/**
 * Drive the desktop app from a script — for checking a build without a
 * person at the keyboard.
 *
 *   node scripts/drive.ts <steps.ts> [--profile <dir>] [--keep]
 *
 * <steps.ts> exports, by default, `async ({ page, shot, app, log }) => { … }`. Each
 * `shot(name)` saves build/shots/<name>.png. The page's console is echoed.
 * A fresh profile is used unless --profile names one (reuse it to continue
 * from where a previous run left the app).
 */
import path from 'path';
import fs from 'fs';
import os from 'os';
import { pathToFileURL } from 'url';
import playwrightCore from 'playwright-core';
const { _electron: electron } = playwrightCore;

async function main() {
  const args = process.argv.slice(2);
  const stepsFile = args.find(a => !a.startsWith('--'));
  if (!stepsFile) throw new Error('usage: drive.ts <steps.ts> [--profile dir]');
  const pi = args.indexOf('--profile');
  const profile = pi >= 0 ? path.resolve(args[pi + 1]) : fs.mkdtempSync(path.join(os.tmpdir(), 'mihrab-'));
  const shots = path.join(import.meta.dirname, '..', 'build', 'shots');
  fs.mkdirSync(shots, { recursive: true });

  // MIHRAB_CHROMIUM_ARGS (passed on in the environment): Chromium switches
  // for the run, e.g. a fake microphone playing a file (steps-recite.ts);
  // electron/main.js appends them.
  const app = await electron.launch({
    args: [path.join(import.meta.dirname, '..')],
    env: { ...process.env, MIHRAB_USER_DATA: profile, NODE_ENV: '' },
  });
  const page = await app.firstWindow();
  page.on('console', m => {
    const t = m.text();
    if (/direction|shadow\*|pointerEvents is deprecated|useNativeDriver|React does not recognize/.test(t)) return;
    console.log(`[page:${m.type()}] ${t.slice(0, 400)}`);
  });
  page.on('pageerror', e => console.log(`[page:uncaught] ${e.message}`));
  await page.waitForLoadState('domcontentloaded');
  const shot = async (name: any) => {
    const file = path.join(shots, `${name}.png`);
    await page.screenshot({ path: file });
    console.log(`[shot] ${file}`);
  };
  const log = (...a: any[]) => console.log('[drive]', ...a);
  try {
    const steps = (await import(pathToFileURL(path.resolve(stepsFile)).href)).default;
    await steps({ page, shot, app, log, profile });
  } finally {
    if (!args.includes('--keep')) await app.close();
  }
  console.log(`[drive] profile: ${profile}`);
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
