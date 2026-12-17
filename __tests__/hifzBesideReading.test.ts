/**
 * On Home, "Revise today" stands beside "Continue reading" when the
 * khatmah's slot is empty (no plan, no starred bookmark), and is the full
 * row under the pair when the slot is taken. It was always a row of its
 * own, so a reader with no bookmark on Home had two rows for two doors.
 */
import fs from 'fs';
import path from 'path';

const doors = fs.readFileSync(path.join(__dirname, '../src/quran/ResumeDoors.tsx'), 'utf8');

describe('hifz beside Continue reading', () => {
  it('only on Home, with the slot empty, a reading to continue and revision due', () => {
    expect(doors).toContain("const hifzBeside = layout === 'columns' && !first && reading != null && hifz > 0 && !!onOpenHifz;");
    expect(doors).toContain("const column = (layout === 'columns' && first && reading != null) || hifzBeside;");
  });

  it('is then the second column, after Continue reading, and not also a row under it', () => {
    const reading = doors.indexOf('<ReadingDoor\n          marker={reading}');
    const beside = doors.indexOf('<HifzDoor due={hifz} column dense={dense} divided={divide()} onPress={onOpenHifz} />');
    expect(reading).toBeGreaterThan(0);
    expect(beside).toBeGreaterThan(reading);
    expect(doors).toContain('hifz && onOpenHifz && !hifzBeside ? <HifzDoor due={hifz} divided onPress={onOpenHifz} /> : null;');
  });

  it('with a plan or a starred bookmark in the slot, it is the full row under the pair, as before', () => {
    // `first` is the plan or the starred bookmark; `hifzBeside` needs neither.
    expect(doors).toContain('const first = khatmah != null || starred != null;');
    expect(doors).toMatch(/<View key=\{dense \? 'dense' : 'full'\} style=\{styles\.columns\}>\s*\{doors\}\s*<\/View>\s*\{hifzDoor\}/);
  });
});
