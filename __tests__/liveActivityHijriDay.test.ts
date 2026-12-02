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
});
