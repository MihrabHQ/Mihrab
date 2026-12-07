/**
 * The app never listens to itself, and the screen stays awake while it
 * listens (recite/sessionGuards.ts; uses-plan §4.5.3, §4.5.6).
 */
import { readFileSync } from 'fs';
import path from 'path';
import { installSessionGuards } from '../src/quran/recite/sessionGuards';
import type { SessionSnapshot } from '../src/quran/recite/session';

function world(kind: 'ayahs' | 'memorise' = 'ayahs') {
  let snap = { phase: 'idle', where: null } as unknown as SessionSnapshot;
  const sessionListeners = new Set<() => void>();
  const playbackListeners = new Set<() => void>();
  let playing = false;
  const log: string[] = [];
  let holds = 0;
  const where = kind === 'ayahs' ? { kind: 'ayahs', surah: 67, from: 1, hidden: false } : { kind: 'memorise', from: 1, to: 2, step: 'read' };
  const session = {
    subscribe: (l: () => void) => { sessionListeners.add(l); return () => { sessionListeners.delete(l); }; },
    getSnapshot: () => snap,
    stopRecite: (why: 'stop') => { log.push(`stopRecite:${why}`); setPhase('ended'); },
  };
  function setPhase(phase: string) {
    snap = { ...snap, phase, where: phase === 'idle' ? null : where } as unknown as SessionSnapshot;
    sessionListeners.forEach(l => l());
  }
  const setPlaying = (on: boolean) => { playing = on; playbackListeners.forEach(l => l()); };
  const off = installSessionGuards(session, {
    playing: () => playing,
    stopPlayback: async () => { log.push('stopPlayback'); setPlaying(false); },
    subscribePlayback: l => { playbackListeners.add(l); return () => { playbackListeners.delete(l); }; },
    acquireKeepAwake: () => { holds += 1; return () => { holds -= 1; }; },
  });
  return { setPhase, setPlaying, log, holds: () => holds, off };
}

test('starting to listen stops a recitation that is playing, and is not ended by it', async () => {
  const w = world();
  w.setPlaying(true);
  w.setPhase('preparing');
  expect(w.log).toEqual(['stopPlayback']);
  await Promise.resolve();
  w.setPhase('listening');
  expect(w.log).toEqual(['stopPlayback']);
});

test('a recitation started while listening, or while paused under the sheet, ends the session', () => {
  for (const phase of ['listening', 'finding', 'paused']) {
    const w = world();
    w.setPhase(phase);
    w.setPlaying(true);
    expect(w.log).toEqual(['stopRecite:stop']);
  }
});

test('Memorise plays and listens in turns and is left to it', () => {
  const w = world('memorise');
  w.setPlaying(true);
  w.setPhase('preparing');
  w.setPhase('listening');
  w.setPlaying(false);
  w.setPlaying(true);
  expect(w.log).toEqual([]);
});

test('playback with nothing listening is nobody’s business', () => {
  const w = world();
  w.setPlaying(true);
  w.setPlaying(false);
  expect(w.log).toEqual([]);
});

test('the screen is held awake from the first moment to the end, once', () => {
  const w = world();
  expect(w.holds()).toBe(0);
  w.setPhase('preparing');
  w.setPhase('finding');
  w.setPhase('listening');
  w.setPhase('paused');
  expect(w.holds()).toBe(1);
  w.setPhase('ended');
  expect(w.holds()).toBe(0);
  w.setPhase('idle');
  w.setPhase('listening');
  w.off();
  expect(w.holds()).toBe(0);
});

describe('where and how the microphone is opened', () => {
  const read = (p: string) => readFileSync(path.join(__dirname, '..', p), 'utf8');

  test('not on the Mac: nothing there has been measured (plan §8)', () => {
    expect(read('src/native/mihrabRecite.ts')).toContain("Platform.OS === 'ios' && !isMacCatalyst");
  });

  test('iOS records only, with no Bluetooth option, and puts the audio session back', () => {
    const swift = read('ios/PrayerApp/MihrabRecite.swift');
    expect(swift).toContain('setCategory(.record, mode: .measurement, options: [])');
    expect(swift).not.toMatch(/playAndRecord|allowBluetooth/);
    expect(swift).toMatch(/setCategory\(\s*AVAudioSession\.Category\(rawValue: category\)/);
  });

  test('a module registered at +load stores no resilient types (launch crash)', () => {
    // RCT_EXPORT_MODULE registers the class in +load, so its metadata is built
    // non-lazily; a stored `Date?` (or a tuple of AVAudioSession types) made
    // that a resilient layout and aborted every launch.
    const swift = read('ios/PrayerApp/MihrabRecite.swift');
    expect(swift).not.toMatch(/private var \w+:\s*Date\??/);
    expect(swift).not.toMatch(/private var \w+:\s*\(AVAudioSession/);
  });

  test('the debug feed exists only in debug builds and never opens the microphone', () => {
    const swift = read('ios/PrayerApp/MihrabRecite.swift');
    const outside = swift.replace(/#if DEBUG[\s\S]*?#endif/g, '').replace(/\/\/.*$/gm, '');
    expect(outside).not.toMatch(/feed/i);
    const start = swift.indexOf('if let f = MihrabRecite.debugFeed()');
    expect(start).toBeGreaterThan(0);
    expect(start).toBeLessThan(swift.indexOf('AVAudioEngine()'));
  });
});
