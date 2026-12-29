/**
 * The adhans in the iPhone's and the Mac's app, as a notification may play
 * them: Linear PCM (Apple lists it, µ-law, a-law and IMA4 for a notification's
 * sound; nothing else is promised) and under thirty seconds, past which iOS
 * plays its own sound instead. At 11,025 Hz: the recordings have nothing above
 * 5.5 kHz, so a higher rate is only a larger app — at 44,100 they were 43 MB.
 */
import fs from 'fs';
import path from 'path';
import { NOTIFICATION_SOUND_OPTIONS } from '../src/notifications/notificationSounds';

const DIR = path.join(__dirname, '../ios/PrayerApp');
const SILENCE = 'silence.caf';

function caf(file: string) {
  const b = fs.readFileSync(path.join(DIR, file));
  expect(b.toString('latin1', 0, 4)).toBe('caff');
  let at = 8;
  let kind = { rate: 0, id: '', channels: 0, bits: 0 };
  let bytes = 0;
  while (at < b.length) {
    const chunk = b.toString('latin1', at, at + 4);
    const size = Number(b.readBigInt64BE(at + 4));
    const body = at + 12;
    if (chunk === 'desc') {
      kind = {
        rate: b.readDoubleBE(body),
        id: b.toString('latin1', body + 8, body + 12),
        channels: b.readUInt32BE(body + 24),
        bits: b.readUInt32BE(body + 28),
      };
    }
    // Past a four-byte count of edits; a size of -1 runs to the end.
    if (chunk === 'data') bytes = (size < 0 ? b.length - body : size) - 4;
    if (size < 0) break;
    at = body + size;
  }
  return { kind, seconds: bytes / 2 / kind.rate };
}

const files = NOTIFICATION_SOUND_OPTIONS.map(o => o.iosSound).filter(
  (s): s is string => !!s && s.endsWith('.caf'),
);

it('is there for each adhan offered, and none besides', () => {
  expect(files.length).toBeGreaterThanOrEqual(17);
  // And the silence a Live Activity comes up with (PrayerLiveActivity.swift).
  expect(fs.readdirSync(DIR).filter(f => f.endsWith('.caf')).sort()).toEqual([...files, SILENCE].sort());
});

it('each of them is in the app, once', () => {
  const project = fs.readFileSync(path.join(DIR, '../PrayerApp.xcodeproj/project.pbxproj'), 'utf8');
  const resources = project.slice(project.indexOf('/* Begin PBXResourcesBuildPhase section */'), project.indexOf('/* End PBXResourcesBuildPhase section */'));
  for (const f of [...files, SILENCE]) expect(resources.split(`/* ${f} in Resources */`)).toHaveLength(2);
});

it('the silence is half a second of nothing', () => {
  const { kind, seconds } = caf(SILENCE);
  expect(kind).toEqual({ rate: 11025, id: 'lpcm', channels: 1, bits: 16 });
  expect(seconds).toBeCloseTo(0.5, 1);
});

it.each(files)('%s is Linear PCM at 11,025 Hz, under thirty seconds', file => {
  const { kind, seconds } = caf(file);
  expect(kind).toEqual({ rate: 11025, id: 'lpcm', channels: 1, bits: 16 });
  expect(seconds).toBeGreaterThan(20);
  expect(seconds).toBeLessThan(30);
});
