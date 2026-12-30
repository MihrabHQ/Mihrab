/**
 * The Live Activity on the Mac: from macOS 27.3, in the app, in its settings
 * and in what the Mac build makes of the extension.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { macShowsLiveActivities } from '../src/liveActivity/liveActivityHere';
import { hasMacActivities, LIVE_ACTIVITY_MAC_MIN } from '../scripts/release/catalyst';

const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');

describe('the Live Activity on the Mac', () => {
  it.each([
    ['27.3', true],
    ['27.3.1', true],
    ['28.0', true],
    ['27.2', false],
    ['26.5', false],
    ['18.5', false],
    ['14', false],
  ])('macOS %s: %s', (version, shows) => {
    expect(macShowsLiveActivities(version)).toBe(shows);
    expect(hasMacActivities(version)).toBe(shows);
  });

  it('nothing it draws or calls is offered to an older Mac', () => {
    expect(LIVE_ACTIVITY_MAC_MIN).toBe('27.3');
    for (const file of [
      'ios/PrayerApp/PrayerLiveActivity.swift',
      'ios/MihrabLiveActivity/PrayerLiveActivityAttributes.swift',
      'ios/MihrabLiveActivity/PrayerLiveActivityWidget.swift',
    ]) {
      const swift = read(file);
      expect(swift).toMatch(/macCatalyst 27\.3/);
      // An iOS version with no Mac one beside it means the Mac of that number.
      expect(swift).not.toMatch(/available\(iOS [\d.]+, \*\)/);
    }
  });

  it('has the app settle the card once its prayer has come, by one link both sides know', () => {
    const link = 'mihrab://card-passed';
    const widget = read('ios/MihrabLiveActivity/PrayerLiveActivityWidget.swift');
    const app = read('ios/PrayerApp/AppDelegate.swift');
    expect(widget).toContain(`[URL(string: "${link}")!]`);
    expect(app).toContain(`static let passed = URL(string: "${link}")!`);
    // One in use keeps its window; one opened for this alone starts no React Native and quits.
    expect(widget).toContain('how.setValue(!isRunning, forKey: "hides")');
    expect(widget).toContain('how.setValue(false, forKey: "activates")');
    expect(app).toContain('if app.window == nil, MacCard.isHidden {');
    expect(app).toContain('if isHidden { exit(0) } else { begin() }');
  });

  it('is sandboxed there, and asks for nothing else', () => {
    const keys = [...read('ios/MihrabLiveActivity/Catalyst.entitlements').matchAll(/<key>(.*?)<\/key>/g)].map(m => m[1]);
    expect(keys).toEqual(['com.apple.security.app-sandbox']);
  });

  it('is in the Mac app, and compiles to nothing with an SDK that has none', () => {
    const project = read('ios/PrayerApp.xcodeproj/project.pbxproj');
    expect(project).toMatch(/MihrabLiveActivity\.appex \*\/; platformFilters = \(ios, maccatalyst, \)/);
    for (const sdk of ['26', '27.0', '27.1', '27.2']) {
      expect(project.split(`"SWIFT_ACTIVE_COMPILATION_CONDITIONS[sdk=macosx${sdk}*]" = "$(inherited) NO_MAC_ACTIVITIES"`)).toHaveLength(3);
    }
  });
});
