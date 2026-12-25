// A trigger 20s out with an adhan sound: does main fire it, does the page
// hear it, and does the sound file load?
export default async ({ page, log }: any) => {
  await page.waitForTimeout(3000);
  const r = await page.evaluate(async () => {
    const d: any = (window as any).mihrabDesktop;
    (window as any).__events = [];
    d.notifications.onEvent((e: { type: any; sound: any; detail: { notification: { id: any; }; }; }) => (window as any).__events.push({ type: e.type, sound: e.sound, id: e.detail?.notification?.id }));
    const url = d.fs.fileUrl(`${d.fs.dirs.bundle}/sounds/adhan_makkah.mp3`);
    const res = await fetch(url);
    const id = await d.notifications.createTrigger(
      { id: 'test-adhan', title: 'Dhuhr', body: 'It is time for Dhuhr', android: { sound: 'adhan_makkah' }, ios: { sound: 'adhan_makkah.caf' } },
      { type: 0, timestamp: Date.now() + 20000 },
    );
    return { status: res.status, bytes: (await res.arrayBuffer()).byteLength, id };
  });
  log('sound fetch', r);
  await page.waitForTimeout(40000);
  log('events', JSON.stringify(await page.evaluate(() => (window as any).__events)));
  log('pending', JSON.stringify(await page.evaluate(() => (window as any).mihrabDesktop.notifications.triggers().then((t: any[]) => t.map((x) => x.notification.id)))));
};
