/**
 * The Android Live Activity names the Hijri date of the day its next prayer
 * falls on — on a Ramadan evening, "Subh · 21 Ramadan", not the civil
 * day's "20 Ramadan" while Today already shows tomorrow (2026-12-02).
 */
import fs from 'fs';
import path from 'path';

const service = fs.readFileSync(
  path.join(__dirname, '..', 'android/app/src/main/java/com/prayer_times/MihrabLiveActivityService.kt'),
  'utf-8',
);

describe('the Android Live Activity across the evening', () => {
  it('rolls its Hijri date by the next prayer’s day, not the civil one', () => {
    expect(service).toContain('val nowDateKey = next.dateKey');
    expect(service).not.toMatch(/val nowDateKey = WallClock\.dateKey\(now\)/);
  });

  it('and, with the date set to change at Maghrib, by the day after while that Maghrib’s card is still the one counting', () => {
    // The adapter computes the header (`LiveActivityV1`, held by the
    // contract fixtures); the service re-derives it on every step and put
    // the civil day's date back until it was told the rule too.
    const adapter = fs.readFileSync(
      path.join(__dirname, '..', 'android/app/src/main/java/com/prayer_times/contract/LiveActivityV1.kt'),
      'utf-8',
    );
    expect(adapter).toContain('if (la.hijriFromMaghrib) out.put("hijriFromMaghrib", true)');
    expect(service).toMatch(
      /p\.optBoolean\("hijriFromMaghrib", false\) &&\s+events\.lastOrNull \{ it\.key == "Maghrib" && it\.epoch <= now \}\?\.dateKey == nowDateKey/,
    );
    expect(service).toContain('hijriAt = if (turned) i + 1 else i');
  });
});
