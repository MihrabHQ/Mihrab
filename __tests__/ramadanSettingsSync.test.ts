/**
 * The Ramadan switches travel with the settings when a device syncs, and an
 * older peer that has never heard of them leaves them as they are.
 */
import { mergeSettings } from '../src/sync/merge';

const opts = { localLocation: {}, withLocation: false };
const RAMADAN = {
  ramadanAskNotify: false,
  ramadanFastLogAlert: true,
  ramadanSuhoorAlert: true,
  ramadanSuhoorLeadMinutes: 45,
  ramadanOddNightAlert: true,
  ramadanFastCheckUntil: 'isha',
  fastMakeUpReminder: true,
};

describe('Ramadan settings in a sync', () => {
  it('come over from the other device', () => {
    const out = mergeSettings({ theme: 'dark' }, { theme: 'dark', ...RAMADAN }, opts);
    expect(out).toMatchObject(RAMADAN);
  });

  it('are kept when the other device is from before them', () => {
    const out = mergeSettings({ theme: 'dark', ...RAMADAN }, { theme: 'light' }, opts);
    expect(out).toMatchObject(RAMADAN);
  });

  it('take the other device\'s choice where both have one', () => {
    const out = mergeSettings(
      { ramadanOddNightAlert: false, ramadanSuhoorLeadMinutes: 30 },
      { ramadanOddNightAlert: true, ramadanSuhoorLeadMinutes: 60 },
      opts,
    );
    expect(out.ramadanOddNightAlert).toBe(true);
    expect(out.ramadanSuhoorLeadMinutes).toBe(60);
  });
});
