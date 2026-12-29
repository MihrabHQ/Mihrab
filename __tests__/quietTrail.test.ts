/** What is caught and passed over is in the note a crash leaves, and only there. */
import { crashFrom } from '../src/crash/crashRecorder';
import { _resetQuietForTests, noted, quiet, recentQuiet } from '../src/utils/quiet';

beforeEach(() => _resetQuietForTests());

it('answers as the bare catch it stands in for, and keeps the error', async () => {
  await expect(Promise.reject(new Error('no alarm')).catch(noted('notifications/x'))).resolves.toBeUndefined();
  await expect(Promise.reject(new Error('no day')).catch(noted('providers/y', null))).resolves.toBeNull();
  expect(recentQuiet().map(q => q.where)).toEqual(['notifications/x', 'providers/y']);
});

it('ends the crash’s trail with the last of them, without a coordinate in it', () => {
  for (let i = 0; i < 20; i++) quiet('prayer/refresh', new Error(`failed at 59.32931, 18.06861 (${i})`));
  const trail = crashFrom(new Error('boom')).trail;
  const quietLines = trail.filter(l => l.startsWith('quiet '));
  expect(quietLines).toHaveLength(12);
  expect(quietLines[11]).toContain('prayer/refresh');
  expect(quietLines[11]).toContain('(19)');
  expect(quietLines.join()).not.toMatch(/59\.32|18\.06/);
});
