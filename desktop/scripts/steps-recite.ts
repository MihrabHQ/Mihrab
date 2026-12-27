// Listening (Recite) on Windows and Linux, as a person meets it: open
// al-Mulk, press "Listen while I recite", download the model the way a phone
// does, press it again, and recite — a fake microphone plays the recitation.
// Fails unless the reader follows and lights up words.
//
//   MIHRAB_CHROMIUM_ARGS="--use-fake-ui-for-media-stream --use-fake-device-for-media-stream \
//     --use-file-for-fake-audio-capture=/path/mulk-1-5.wav \
//     --disable-features=AudioServiceOutOfProcess,AudioServiceSandbox" \
//   node scripts/drive.ts scripts/steps-recite.ts --profile <onboarded profile>
export default async ({ page, shot, log }: any) => {
  const click = async (re: RegExp, wait = 1500) => {
    const el = page.getByText(re).last();
    if (!(await el.count())) return false;
    await el.click();
    await page.waitForTimeout(wait);
    return true;
  };
  const byLabel = async (label: string, wait = 1500) => {
    const el = page.getByLabel(label).last();
    if (!(await el.count())) return false;
    await el.click();
    await page.waitForTimeout(wait);
    return true;
  };
  await page.waitForTimeout(4000);
  await click(/^Close$/, 1000);
  await click(/^Quran$/, 2000);
  // The surah list draws only what is on screen: open al-Mulk from "Recommended now".
  // The row remembers whether it was open: open it if al-Mulk is not shown.
  if (!(await page.getByText(/^Al-Mulk$/).count())) await click(/^Recommended now/, 1200);
  if (!(await page.getByText(/^Al-Mulk$/).count())) await click(/^Recommended now/, 1200);
  if (!(await click(/^Al-Mulk$/, 4000))) {
    await shot('recite-00-no-mulk');
    throw new Error('al-Mulk not found');
  }
  await click(/^Not now$/, 1200);
  // The verse-by-verse reader: the muṣḥaf is not downloaded in a fresh profile.
  await shot('recite-01-surah');
  if (!(await byLabel('Listen while I recite', 2500))) throw new Error('no "Listen while I recite" button');
  await shot('recite-02-first');
  if (await click(/^Download$/, 1500)) {
    log('downloading the model…');
    for (let i = 0; i < 90; i++) {
      await page.waitForTimeout(2000);
      const text = await page.evaluate(() => document.body.innerText);
      if (/Listening to recitation is on this device/.test(text)) break;
      if (/Could not|could not reach|not the one/i.test(text)) throw new Error('the download failed');
    }
    await shot('recite-03-downloaded');
    await click(/^OK$/, 800);
    if (!(await byLabel('Listen while I recite', 2500))) throw new Error('no "Listen while I recite" button after the download');
  }
  // Without the muṣḥaf the reader's microphone finds the place first (start
  // anywhere), then follows: "Following" is the engine hearing words. The
  // fake microphone loops the file, so it may go back to finding later.
  let last = '';
  let followed = false;
  for (let i = 0; i < 30 && !followed; i++) {
    await page.waitForTimeout(2000);
    const text = await page.evaluate(() => document.body.innerText);
    const state = (text.match(/Getting ready to listen…|Following your recitation|Finding your place…|Listening could not start\.|Mihrab needs the microphone to listen\.|No sound is coming from the microphone\./) || [''])[0];
    if (state !== last) log('state:', state || '(none)');
    last = state;
    if (/could not start|needs the microphone|No sound/.test(state)) {
      await shot('recite-failed');
      throw new Error(state);
    }
    if (/Following your recitation/.test(state)) followed = true;
  }
  await shot('recite-04-following');
  if (!followed) throw new Error(`never followed (last: ${last || 'nothing'})`);
  log('RECITE DESKTOP OK');
};
