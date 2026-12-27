/**
 * The one-time word that Mihrab is on Instagram: who gets a sheet, who gets
 * a line in the alerts offer instead, who waits, and that nobody is told
 * twice.
 */
jest.mock('react-native-mmkv', () => require('../jest/noFastStore'));
import fs from 'fs';
import path from 'path';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { OFFER_KEY, markWalkthroughFinished } from '../src/home/HomeFeaturesOffer';
import { SKY_OFFER_KEY } from '../src/home/SkyThemeOffer';
import {
  INSTAGRAM_NEW_SINCE_KEY,
  INSTAGRAM_TOLD_KEY,
  NEW_USER_WAIT_MS,
  instagramAudience,
  instagramOfferDue,
  instagramRidesWithAlertsOffer,
} from '../src/home/instagramTurn';
import { MIHRAB_INSTAGRAM, MIHRAB_INSTAGRAM_APP, MIHRAB_INSTAGRAM_HANDLE } from '../src/config/links';
import { sourceOf } from '../jest/sourceOf';

const NOW = 2_000_000_000_000;
/** Somebody from before, who has answered both earlier offers. */
const RETURNING = {
  told: false,
  newSince: null,
  featuresOfferAnswered: true,
  skyOfferSettled: true,
  heldBack: false,
  now: NOW,
};

describe('instagramOfferDue', () => {
  it('asks somebody who has already answered the other offers, with a sheet of its own', () => {
    expect(instagramOfferDue(RETURNING)).toBe('ask');
    expect(instagramAudience(RETURNING.newSince)).toBe('returning');
  });

  it('never tells anybody twice', () => {
    expect(instagramOfferDue({ ...RETURNING, told: true })).toBe('never');
    expect(instagramOfferDue({ ...RETURNING, told: true, newSince: String(NOW - 10 * NEW_USER_WAIT_MS) })).toBe('never');
  });

  it('waits its turn behind the alerts offer and the Sky offer: one sheet a launch, this one last', () => {
    expect(instagramOfferDue({ ...RETURNING, featuresOfferAnswered: false })).toBe('later');
    expect(instagramOfferDue({ ...RETURNING, skyOfferSettled: false })).toBe('later');
    expect(instagramOfferDue({ ...RETURNING, heldBack: true })).toBe('later');
  });

  it('leaves a new install alone for a week, then invites it', () => {
    const fresh = { ...RETURNING, newSince: String(NOW) };
    expect(instagramAudience(fresh.newSince)).toBe('new');
    expect(instagramOfferDue(fresh)).toBe('later');
    expect(instagramOfferDue({ ...fresh, now: NOW + NEW_USER_WAIT_MS - 1 })).toBe('later');
    expect(instagramOfferDue({ ...fresh, now: NOW + NEW_USER_WAIT_MS })).toBe('ask');
  });

  it('reads a damaged marker as somebody from before, not as somebody to hold for ever', () => {
    expect(instagramAudience('not a number')).toBe('returning');
    expect(instagramOfferDue({ ...RETURNING, newSince: 'not a number' })).toBe('ask');
  });
});

describe('the line in the alerts offer', () => {
  it('is for somebody from before who has not been told', () => {
    expect(instagramRidesWithAlertsOffer(false, null)).toBe(true);
  });
  it('is not for somebody already told, and not for a new install', () => {
    expect(instagramRidesWithAlertsOffer(true, null)).toBe(false);
    expect(instagramRidesWithAlertsOffer(false, String(NOW))).toBe(false);
  });
});

describe('the walkthrough marks a new install', () => {
  beforeEach(() => AsyncStorage.clear());
  it('writes when it finished, and does not mark the news as told', async () => {
    markWalkthroughFinished(1_000);
    await new Promise(r => setImmediate(r));
    expect(await AsyncStorage.getItem(INSTAGRAM_NEW_SINCE_KEY)).toBe('1000');
    expect(await AsyncStorage.getItem(INSTAGRAM_TOLD_KEY)).toBeNull();
  });
});

describe('wiring', () => {
  const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

  it('keys are its own', () => {
    expect(new Set([INSTAGRAM_TOLD_KEY, INSTAGRAM_NEW_SINCE_KEY, OFFER_KEY, SKY_OFFER_KEY]).size).toBe(4);
    expect(INSTAGRAM_TOLD_KEY).toMatch(/^mihrab\./);
  });

  it('the address is the account, and only a link', () => {
    expect(MIHRAB_INSTAGRAM).toBe('https://www.instagram.com/mihrabhq');
    expect(MIHRAB_INSTAGRAM_APP).toBe('instagram://user?username=mihrabhq');
    expect(MIHRAB_INSTAGRAM_HANDLE).toBe('@mihrabhq');
    const named = ['src/home/InstagramOffer.tsx', 'src/home/HomeFeaturesOffer.tsx', 'src/screens/settings/AboutCard.tsx', 'src/screens/settings/pages/HelpMihrabSettingsScreen.tsx'];
    for (const f of named) {
      const src = read(f);
      // Every door goes through the one opener, so each tries the app first.
      expect(src).toContain('void openInstagram();');
      expect(src).not.toMatch(/openURL\([^)]*INSTAGRAM/);
      expect(src).not.toMatch(/fetch\([^)]*INSTAGRAM/);
    }
  });

  it('is mounted on the home screen behind the same gate as the other offers', () => {
    const src = sourceOf('src/screens/HomeScreen.tsx');
    expect(src).toMatch(/<InstagramOffer\s+ready=\{\s*hydrated &&\s*settings\.onboardingComplete &&\s*changelogSince === null &&\s*!changelogShown\s*\}/);
  });

  it('the sheet has the two wordings, and closing it either way is the answer', () => {
    const src = read('src/home/InstagramOffer.tsx');
    expect(src).toContain("t(fresh ? 'instagramOffer.titleNew' : 'instagramOffer.titleNews')");
    expect(src).toContain("t(fresh ? 'instagramOffer.bodyNew' : 'instagramOffer.bodyNews')");
    expect(src).toMatch(/const close = \(\) => \{\s*setAudience\(null\);\s*AsyncStorage\.setItem\(INSTAGRAM_TOLD_KEY, '1'\)/);
    expect(src).toMatch(/const open = \(\) => \{\s*close\(\);\s*void openInstagram\(\);/);
  });

  it('the alerts offer carries the line only when it is due, and then counts as telling', () => {
    const src = read('src/home/HomeFeaturesOffer.tsx');
    expect(src).toContain('instagramRidesWithAlertsOffer(');
    expect(src).toContain("if (instagram) AsyncStorage.setItem(INSTAGRAM_TOLD_KEY, '1')");
    expect(src).toContain('{instagram ? (');
  });

  it('is at the foot of About and in Help Mihrab', () => {
    expect(read('src/screens/settings/AboutCard.tsx')).toContain('testID="about-instagram"');
    expect(read('src/screens/settings/pages/HelpMihrabSettingsScreen.tsx')).toContain('testID="help-mihrab-instagram"');
  });
});
