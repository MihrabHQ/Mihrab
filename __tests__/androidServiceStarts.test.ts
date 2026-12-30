/**
 * ForegroundServiceDidNotStartInTimeException (a crash report, 30 Dec 2026):
 * a service started in the foreground has 30 seconds to show its notification,
 * and one stopped before it has done so ends the app at once. So the system is
 * never asked to start one of ours itself, and none is stopped past a start
 * that is still on its way.
 */
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

const ROOT = join(__dirname, '..', 'android/app/src/main/java');
const files = (readdirSync(ROOT, { recursive: true }) as string[]).filter(f => /\.(kt|java)$/.test(f));
/** The code, without what is said about it. */
const code = (f: string) => readFileSync(join(ROOT, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const all = files.map(f => ({ f, src: code(f) }));

describe('services started in the foreground', () => {
  it('the system starts none of them: an alarm or a button sends a broadcast', () => {
    expect(all.filter(x => x.src.includes('getForegroundService(')).map(x => x.f)).toEqual([]);
  });

  it('none stops itself but by the newest start it was handed', () => {
    expect(all.filter(x => /stopSelf\(\)/.test(x.src)).map(x => x.f)).toEqual([]);
  });

  it('none is stopped from outside but where a start on its way is known of', () => {
    const at = all.filter(x => x.src.includes('stopService(')).map(x => x.f.split('/').pop()).sort();
    expect(at).toEqual(['AlertService.kt', 'MihrabLiveActivityService.kt']);
    for (const x of all.filter(y => y.src.includes('stopService('))) {
      expect(x.src).toMatch(/if \(asked != 0L && SystemClock\.elapsedRealtime\(\) - asked < \w+\) endOnceUp = true\s+else context\.stopService\(/);
    }
  });

  it("Play on the recitation's notification is one of those broadcasts", () => {
    expect(code('com/prayer_times/player/MihrabPlaybackService.kt')).toContain('ListenNotice(this)');
    expect(code('com/prayer_times/player/PlayButton.kt')).toMatch(/PendingIntent\.getBroadcast\(\s*context, 0,\s*Intent\(context, PlayButtonReceiver::class\.java\)/);
  });
});
