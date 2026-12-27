/**
 * React Native 0.89's shared animation backend stays off on iPhone and Mac: on
 * iOS 26 it left the welcome's second page invisible (ios/PrayerApp/AnimationDriver.swift).
 */
import fs from 'fs';
import path from 'path';

const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('the former engine is chosen right after React Native has made its choices', () => {
  expect(read('ios/PrayerApp/AppDelegate.swift')).toMatch(
    /let factory = RCTReactNativeFactory\(delegate: delegate\)\s+AnimationDriver\.keepFormer\?\(\)/,
  );
  expect(read('ios/PrayerApp/AnimationDriver.mm')).toMatch(/useSharedAnimatedBackend\(\) override\s*\{\s*return false;/);
  expect(read('ios/PrayerApp.xcodeproj/project.pbxproj')).toMatch(/AnimationDriver\.mm in Sources/);
});
