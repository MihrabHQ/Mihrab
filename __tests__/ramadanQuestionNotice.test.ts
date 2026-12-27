/**
 * Ramadan's question — "Has Ramadan been announced?", "Eid, or the 30th
 * day?" — is a notice over Today, like the clock-change one, not a row of
 * the page. No close: its button is the answer, and it goes when the
 * question has been answered or its moment has passed.
 */
import fs from 'fs';
import path from 'path';
import { permissionBannersShown } from '../src/screens/home/PermissionBanners';
import { sourceOf } from '../jest/sourceOf';

const read = (f: string) => fs.readFileSync(path.join(__dirname, '../src', f), 'utf8');
const home = sourceOf('src/screens/HomeScreen.tsx');
const banners = read('screens/home/PermissionBanners.tsx');

describe('the question as a notice', () => {
  it('is a notice of its own, and counts as one', () => {
    expect(permissionBannersShown({ ramadanNote: { text: 'Eid?', action: 'Answer', onAction: () => {}, question: true } })).toBe(true);
    expect(permissionBannersShown({})).toBe(false);
  });

  it('has no close while it is a question; what was announced can be put away', () => {
    expect(banners).toMatch(/key: ramadanNote\.question \? 'ramadanQuestion' : 'ramadanAnnounced',[\s\S]{0,140}closable: !ramadanNote\.question,/);
    expect(banners).toContain("!(ramadanNote.question === false && away('ramadanAnnounced'))");
  });

  it('comes after a lost location and before everything else', () => {
    const at = (k: string) => banners.indexOf(k);
    expect(at("key: 'location'")).toBeLessThan(at("'ramadanQuestion'"));
    expect(at("'ramadanQuestion'")).toBeLessThan(at("key: 'timezone'"));
  });

  it('Today asks it once, answers through its sheet, and hands it to both notice places', () => {
    expect(home.match(/useRamadanQuestion\(/g)).toHaveLength(1);
    expect(home).toContain("action: t('ramadan.rowAnswer', 'Answer'),");
    expect(home).toContain('<RamadanChoiceSheet {...ramadanQ.sheet} />');
    expect(home.match(/ramadanNote=\{ramadanNote\}/g)).toHaveLength(2);
    expect(home).toMatch(/zoneNote != null \|\|\s*ramadanNote != null \|\|\s*oddNightNote != null;/);
    // A tapped question notification still opens the sheet.
    expect(home).toMatch(/if \(ramadanAskRequested\(\) && takeRamadanAskRequest\(\)\) openRamadanQuestion\(\);/);
  });

  it('the odd-nights offer is a notice too, with no close, after the question', () => {
    expect(permissionBannersShown({ oddNightNote: { text: 'x', action: 'Answer', onAction: () => {} } })).toBe(true);
    expect(banners).toContain("notices.push({ key: 'oddNights', text: oddNightNote.text, action: oddNightNote.action, onAction: oddNightNote.onAction });");
    expect(banners.indexOf("'ramadanQuestion'")).toBeLessThan(banners.indexOf("key: 'oddNights'"));
    expect(banners.indexOf("key: 'oddNights'")).toBeLessThan(banners.indexOf("key: 'timezone'"));
    expect(home).toContain('<OddNightRows bare notice={onOddAsk}');
    expect(home.match(/oddNightNote=\{oddNightNote\}/g)).toHaveLength(2);
    const rows = read('screens/home/OddNightRows.tsx');
    expect(rows).toContain('{askDue && !notice ? (');
    expect(rows).toContain('notice(askDue ? () => setOpen(true) : null);');
  });

  it('is no longer a row of the page, a line of Minimal\'s footer, or in the page\'s budget', () => {
    expect(home).not.toMatch(/RamadanQuestionRow|onMinimalFooterPress/);
    expect(read('ramadan/oddNights.ts')).toContain('question: oddNightAskDue(r, oddAlertOn, []) ? 1 : 0,');
  });
});
