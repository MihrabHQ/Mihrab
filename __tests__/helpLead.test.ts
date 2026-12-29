/**
 * A long explanation shows its first sentence and an ⓘ with the rest; it was
 * cut after two lines, in the middle of a word on most rows.
 */
import fs from 'fs';
import path from 'path';
import { leadOf } from '../src/components/ui/InfoSheet';

it('is the first sentence, whole, in any script', () => {
  expect(leadOf('The page stays lit while you read. Your phone’s own setting is left alone.')).toBe('The page stays lit while you read.');
  expect(leadOf('阅读时屏幕保持常亮，不会自动变暗或者锁定下来。手机自己的设置不变。')).toBe('阅读时屏幕保持常亮，不会自动变暗或者锁定下来。');
  expect(leadOf('पढ़ते समय स्क्रीन जलती रहती है। फ़ोन की सेटिंग वही रहती है।')).toBe('पढ़ते समय स्क्रीन जलती रहती है।');
  expect(leadOf('پڑھتے وقت سکرین روشن رہتی ہے۔ فون کی ترتیب وہی رہتی ہے۔')).toBe('پڑھتے وقت سکرین روشن رہتی ہے۔');
});

it('is not ended by a number, a short word or a text of one sentence', () => {
  expect(leadOf('It needs Android 8.0 or later to work at all. Older phones do without.')).toBe('It needs Android 8.0 or later to work at all.');
  expect(leadOf('Off. The page never locks by itself while it is open. More here.')).toBe('Off. The page never locks by itself while it is open.');
  expect(leadOf('One sentence and nothing after it')).toBe('One sentence and nothing after it');
});

it('is short enough for the row in every language: no lead is a paragraph', () => {
  const dir = path.join(__dirname, '..', 'src/i18n/locales');
  const long: string[] = [];
  for (const f of fs.readdirSync(dir)) {
    const s = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).settings as Record<string, unknown>;
    for (const [k, v] of Object.entries(s)) {
      if (!k.endsWith('Help') || typeof v !== 'string' || v.length <= 100) continue;
      if (leadOf(v).length > 220) long.push(`${f} ${k} ${leadOf(v).length}`);
    }
  }
  expect(long).toEqual([]);
});
