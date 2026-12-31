/** The testing channel for Obtainium: what a build is called, and what is said of it. */
import { builtFrom, changelogAdded, testingName, testingNotes } from '../scripts/github-testing.ts';
import { compareVersions } from '../src/polish/releaseNotes';

const SHA = 'a'.repeat(40);

test('the number is in the name, and the app still reads the version out of it', () => {
  expect(testingName('3.1.0', 381)).toBe('3.1.0-381');
  expect(compareVersions('3.1.0-381', '3.1.0')).toBe(0);
  expect(compareVersions('3.1.0-399', '3.2.0')).toBeLessThan(0);
});

test('About says the number once', () => {
  jest.isolateModules(() => {
    jest.doMock('../src/native/AppVersion', () => ({ AppVersionModule: { versionName: '3.1.0-381', buildNumber: '381' } }));
    expect((require('../src/appVersion') as typeof import('../src/appVersion')).getInstalledAppVersionLabel()).toBe('3.1.0 (381)');
  });
});

test('what is new is what the changelog gained', () => {
  const diff = ['--- a/CHANGELOG.md', '+++ b/CHANGELOG.md', '@@ -9,0 +10,3 @@', '+- **One.** Said', '+  over two lines.', '@@ -40 +43 @@', '-- old', '+- **Two.**'].join('\n');
  expect(changelogAdded(diff)).toBe('- **One.** Said\n  over two lines.\n- **Two.**');
  expect(changelogAdded('')).toBe('');
});

test('the notes name the commit, and the next build finds it there', () => {
  const notes = testingNotes({ version: '3.1.0', code: 381, sha: SHA, changes: '- **One.**' });
  expect(notes).toContain('- **One.**');
  expect(notes).toContain('3.1.0-381');
  expect(builtFrom(notes)).toBe(SHA);
  expect(testingNotes({ version: '3.1.0', code: 382, sha: SHA, changes: '' })).not.toContain('## New');
  expect(testingNotes({ version: '3.1.0', code: 382, sha: SHA, changes: '- x\n'.repeat(9000) }).length).toBeLessThan(13_000);
});
