/**
 * Word study, told it exists (docs/quran-word-study-plan.md §5.8): the
 * Settings › Quran switch beside "Under each word", shown with the verse
 * view on, queuing the set's download when it is not here; and the release
 * notes saying it in one sentence. The features offer has its own test
 * (quranFeaturesOffer.test.tsx).
 */
import * as fs from 'fs';
import * as path from 'path';
import { sourceOf } from '../jest/sourceOf';

const root = path.join(__dirname, '..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');

describe('Settings › Quran', () => {
  const card = read('src/screens/settings/QuranCard.tsx');
  const at = card.indexOf('testID="settings-word-by-word"');

  it('has the Word by word switch, only with the verse view on and never in the browser', () => {
    expect(at).toBeGreaterThan(0);
    const gate = card.lastIndexOf('settings.quranVerseByVerseEnabled && !IS_WEB_APP', at);
    expect(gate).toBeGreaterThan(0);
    // …and only on Ḥafṣ: under another riwayah there is no switch (§5).
    expect(card.slice(gate, at)).toContain("&& riwayah === 'hafs' ? (");
    expect(card.match(/quranVerseByVerseEnabled && !IS_WEB_APP && riwayah === 'hafs'/g)).toHaveLength(2);
    // The switch is the first thing under its gate, and "Under each word" follows it.
    expect(card.slice(gate, at)).not.toMatch(/\) : null\}/);
    expect(card.indexOf("'wordStudy.underEachWord'", at)).toBeGreaterThan(at);
  });

  it('queues the set’s download when it is turned on without it', () => {
    const handler = card.slice(at, card.indexOf('/>', at));
    expect(handler).toMatch(/setQuranPrefs\(\{ wordByWord: next \}\)/);
    expect(handler).toMatch(/hasWordStudyFiles\(\)/);
    expect(handler).toMatch(/queueQuranDownload\(\{ kind: 'wordStudy' \}\)/);
  });
});

describe('a chevron that leads on points the way the layout reads', () => {
  it('on the card’s root line and on the search’s root row', () => {
    expect(read('src/quran/wordStudy/WordCard.tsx')).toMatch(/<ChevronIcon size/);
    expect(sourceOf('src/screens/QuranScreen.tsx')).toMatch(/<ChevronIcon size/);
    // Which turns with the page (theme/icons.tsx); `drawnIcons.test.tsx` holds it.
  });
});

describe('the release notes', () => {
  it.each(['en', 'ar', 'sv'])('%s says it in a sentence', lang => {
    const notes = read(`release-notes/${lang}/305.txt`);
    const line = notes.split('\n').find(l => /Quranic Arabic Corpus/.test(l));
    expect(line).toBeDefined();
  });
});
