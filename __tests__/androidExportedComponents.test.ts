/**
 * Android: what another app can reach (security review, Dec 2026).
 *
 * An exported component is a door any app on the phone can knock on. Each
 * one is listed here with why it is open, so a new one fails this test until
 * somebody has asked what a stranger's intent could make it do. The headset's
 * play button was such a door for two days: exported, it let any app start
 * the recitation, round the media session's own check of who is asking.
 */
import fs from 'fs';
import path from 'path';

const manifest = fs
  .readFileSync(path.join(__dirname, '..', 'android/app/src/main/AndroidManifest.xml'), 'utf8')
  .replace(/<!--[\s\S]*?-->/g, '');

function components(tag: string): { name: string; exported: boolean; body: string }[] {
  return [...manifest.matchAll(new RegExp(`<${tag}(?![\\w-])([^>]*?)(/>|>([\\s\\S]*?)</${tag}>)`, 'g'))].map(m => ({
    name: /android:name="([^"]+)"/.exec(m[1])?.[1] ?? '',
    exported: /android:exported="true"/.test(m[1]),
    body: m[3] ?? '',
  }));
}

describe('exported components', () => {
  it('are these, each for a reason', () => {
    const open = ['receiver', 'service', 'activity', 'provider']
      .flatMap(tag => components(tag).filter(c => c.exported).map(c => `${tag} ${c.name}`))
      .sort();
    expect(open).toEqual(
      [
        // The launcher and mihrab:// links (LinkGuard vets what a link may do).
        'activity .AppActivity',
        // The launcher asks it to set a widget up.
        'activity .PrayerWidgetConfigureActivity',
        // The launcher and the system update the widgets.
        'receiver .LogTallWidgetReceiver',
        'receiver .LogWidgetReceiver',
        'receiver .NextPrayerWidgetReceiver',
        'receiver .PrayerWidgetHijriProvider',
        'receiver .PrayerWidgetProvider',
        'receiver .PrayerWidgetReadingProvider',
        'receiver .PrayerWidgetTasbihProvider',
        'receiver .PrayerWidgetTilawahProvider',
        'receiver .StreakWidgetReceiver',
        'receiver .TimesTallWidgetReceiver',
        'receiver .TimesWidgetReceiver',
        // The car is another app; SessionCallback.known says who gets anything.
        'service .player.MihrabPlaybackService',
      ].sort(),
    );
  });

  it('do not include the headset button, which the system reaches without it', () => {
    const button = components('receiver').find(c => c.name === '.player.MediaButtonReceiver');
    expect(button).toBeDefined();
    expect(button!.exported).toBe(false);
    // Media3 finds it by this filter, in the app's own package.
    expect(button!.body).toContain('android.intent.action.MEDIA_BUTTON');
  });

  it('every component says whether it is exported', () => {
    for (const tag of ['receiver', 'service', 'activity', 'provider']) {
      for (const m of manifest.matchAll(new RegExp(`<${tag}(?![\\w])([^>]*?)(/>|>)`, 'g'))) {
        expect(m[1]).toMatch(/android:exported="(true|false)"/);
      }
    }
  });
});
