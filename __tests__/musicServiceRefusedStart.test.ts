/**
 * The recitation service does not take the app down when Android refuses
 * it the foreground.
 *
 * Play Console, November 2026: the most reported crash of 2.33–2.39 was
 * `ForegroundServiceStartNotAllowedException` thrown out of
 * `MusicService.onStartCommand` — always in the background. The service is
 * START_STICKY, so after the system kills the process it starts the
 * service again with nobody using the app; react-native-track-player then
 * calls `startForeground()` for its "avoid the ANR" notification, which
 * Android 12 and later refuses to a background start, and the exception
 * went uncaught.
 *
 * The fix is in the library's patch, which is Kotlin a jest run cannot
 * execute. What can be held here is that the patch still carries it: a
 * regenerated patch that lost these lines would bring the crash back with
 * nothing failing.
 */
import { readFileSync } from 'fs';
import path from 'path';

const patch = readFileSync(
  path.join(__dirname, '..', 'patches', 'react-native-track-player+4.1.2.patch'),
  'utf8',
);
/** The lines the patch adds, without their leading "+". */
const added = patch
  .split('\n')
  .filter(l => l.startsWith('+') && !l.startsWith('+++'))
  .map(l => l.slice(1))
  .join('\n');

describe('the recitation service, started where it may not go foreground', () => {
  it('catches the refusal instead of crashing', () => {
    expect(added).toMatch(
      /return try \{\s*startForeground\(EMPTY_NOTIFICATION_ID, notification\)[\s\S]*?\} catch \(error: Exception\) \{[\s\S]*?false\s*\}/,
    );
    // The bare call the library shipped is what the patch removes.
    expect(patch).toMatch(/^-\s+startForeground\(EMPTY_NOTIFICATION_ID, notification\)$/m);
  });

  it('stops, and is not restarted, when it was refused and has nothing to play', () => {
    expect(added).toMatch(
      /if \(!startAndStopEmptyNotificationToAvoidANR\(\) && !::player\.isInitialized\) \{\s*stopSelf\(startId\)\s*return START_NOT_STICKY\s*\}/,
    );
  });

  it('still answers START_STICKY to an ordinary start', () => {
    // Unchanged context of the hunk: playback keeps its restart behaviour.
    expect(patch).toMatch(/^ {9}return START_STICKY$/m);
  });

  it('holds only source files: no build output slipped into the patch', () => {
    const files = patch.split('\n').filter(l => l.startsWith('diff --git'));
    expect(files).toHaveLength(4);
    expect(files.join('\n')).not.toMatch(/android\/build\//);
  });
});
