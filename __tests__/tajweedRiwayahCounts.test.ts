/**
 * Issue #150: the Warsh muṣḥaf here is al-Azraq's way, which holds the madd
 * before a hamza six counts — in one word and across two — where Ḥafṣ holds
 * it four or five. The guide and the āyah sheet say so for a Warsh reader,
 * and say what they always said for everyone else.
 */
import fs from 'fs';
import path from 'path';
import { ruleCounts, ruleHelpKey, tajweedRule } from '../src/quran/tajweed/rules';

const mottasel = tajweedRule('madda_obligatory_mottasel')!;
const monfasel = tajweedRule('madda_obligatory_monfasel')!;
const natural = tajweedRule('madda_normal')!;
const badal = tajweedRule('madd_badal')!;

test('Warsh: six counts for both madds before a hamza', () => {
  expect(ruleCounts(mottasel, 'warsh')).toBe('6');
  expect(ruleCounts(monfasel, 'warsh')).toBe('6');
  expect(ruleHelpKey(mottasel, 'warsh')).toBe('tajweed.rule.madda_obligatory_mottasel.helpWarsh');
  expect(ruleHelpKey(monfasel, 'warsh')).toBe('tajweed.rule.madda_obligatory_monfasel.helpWarsh');
});

test('Ḥafṣ, and no riwayah at all, keep four or five', () => {
  for (const r of ['hafs', undefined]) {
    expect(ruleCounts(mottasel, r)).toBe('4 · 5');
    expect(ruleCounts(monfasel, r)).toBe('4 · 5');
    expect(ruleHelpKey(mottasel, r)).toBe('tajweed.rule.madda_obligatory_mottasel.help');
  }
});

test('rules Warsh reads as everyone does are untouched', () => {
  expect(ruleCounts(natural, 'warsh')).toBe('2');
  expect(ruleCounts(badal, 'warsh')).toBe('2 · 4 · 6');
  expect(ruleHelpKey(natural, 'warsh')).toBe('tajweed.rule.madda_normal.help');
});

test('every locale has the Warsh explanations, and they say six, not four or five', () => {
  const dir = path.join(__dirname, '../src/i18n/locales');
  const en = JSON.parse(fs.readFileSync(path.join(dir, 'en.json'), 'utf8')).tajweed.rule;
  expect(en.madda_obligatory_mottasel.helpWarsh).toMatch(/six counts/);
  expect(en.madda_obligatory_monfasel.helpWarsh).toMatch(/six counts/);
  for (const f of fs.readdirSync(dir).filter(n => n.endsWith('.json'))) {
    const rule = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).tajweed.rule;
    for (const id of ['madda_obligatory_mottasel', 'madda_obligatory_monfasel']) {
      expect(typeof rule[id].helpWarsh).toBe('string');
      expect(rule[id].helpWarsh).not.toBe(rule[id].help);
    }
  }
});
