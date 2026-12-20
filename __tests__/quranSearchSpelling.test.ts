/**
 * QR-22 search: a query typed in ordinary spelling finds the ayah, though
 * the corpus is in mushaf spelling. Every ayah text below is copied from
 * assets/quran/surahs at the ayah noted.
 */
import fs from 'fs';
import path from 'path';
import { toOrdinarySpelling } from '../src/quran/ordinarySpelling';
import { normalizeArabic } from '../src/quran/search';

const finds = (ayah: string, typed: string) => normalizeArabic(ayah).includes(normalizeArabic(typed));

describe('mushaf spelling meets typed spelling (QR-22)', () => {
  it.each([
    ['ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَٰلَمِينَ', 'رب العالمين'], // 1:2
    ['وَيُقِيمُونَ ٱلصَّلَوٰةَ', 'يقيمون الصلاة'], // 2:3
    ['وَبِٱلْءَاخِرَةِ هُمْ يُوقِنُونَ', 'وبالآخرة هم يوقنون'], // 2:4
    ['وَٱلَّذِينَ ءَامَنُوا۟ وَمَا يَخْدَعُونَ إِلَّآ', 'والذين آمنوا وما يخدعون إلا'], // 2:9
    ['يَٰٓأَيُّهَا ٱلنَّاسُ ٱعْبُدُوا۟ رَبَّكُمُ', 'يا أيها الناس اعبدوا ربكم'], // 2:21
    ['يَٰبَنِىٓ إِسْرَٰٓءِيلَ ٱذْكُرُوا۟', 'يا بني إسرائيل اذكروا'], // 2:40
    ['وَإِذِ ٱبْتَلَىٰٓ إِبْرَٰهِۦمَ رَبُّهُۥ', 'وإذ ابتلى إبراهيم ربه'], // 2:124
    ['وَٱخْتِلَٰفِ ٱلَّيْلِ وَٱلنَّهَارِ', 'واختلاف الليل والنهار'], // 2:164
    ['يَسْـَٔلُونَكَ عَنِ ٱلْأَهِلَّةِ', 'يسألونك عن الأهلة'], // 2:189
    ['ٱلتَّوْرَىٰةَ وَٱلْإِنجِيلَ', 'التوراة والإنجيل'], // 3:3
    ['قُلْ أَرَءَيْتُمْ إِنْ أَخَذَ ٱللَّهُ', 'قل أرأيتم إن أخذ الله'], // 6:46
  ])('%s ← %s', (ayah, typed) => {
    expect(finds(ayah, typed)).toBe(true);
  });

  it('a query across a pause mark matches', () => {
    // 2:2 — ۛ between ريب and فيه once left two spaces in the folded text
    expect(finds('ذَٰلِكَ ٱلْكِتَٰبُ لَا رَيْبَ ۛ فِيهِ ۛ هُدًۭى', 'لا ريب فيه')).toBe(true);
  });

  it('keeps the dagger alef where ordinary spelling keeps it', () => {
    expect(toOrdinarySpelling('ذَٰلِكَ ٱلْكِتَٰبُ')).toBe('ذَٰلِكَ الْكِتَابُ');
    expect(toOrdinarySpelling('هَٰذَا وَٱلرَّحْمَٰنِ')).toBe('هَٰذَا وَالرَّحْمَٰنِ');
  });

  it('a stretch copied from an ayah without the mushaf marks still finds it', () => {
    expect(finds('مَن يَقُولُ ءَامَنَّا بِٱللَّهِ', 'مَن يَقُولُ ءَامَنَّا')).toBe(true); // 2:8
    expect(finds('مِّنْ ءَالِ فِرْعَوْنَ يَسُومُونَكُمْ', 'مِّنْ ءَالِ فِرْعَوْنَ')).toBe(true); // 2:49
  });

  it('every three words copied from an ayah find that ayah', () => {
    const misses: string[] = [];
    for (let s = 1; s <= 114; s++) {
      const file = path.join(__dirname, '..', 'assets', 'quran', 'surahs', `${String(s).padStart(3, '0')}.json`);
      const ayat: string[] = JSON.parse(fs.readFileSync(file, 'utf8')).arabic;
      ayat.forEach((ayah, i) => {
        const folded = normalizeArabic(ayah);
        const words = ayah.split(' ');
        for (let w = 0; w + 2 < words.length; w++) {
          const copied = words.slice(w, w + 3).join(' ');
          if (!folded.includes(normalizeArabic(copied))) misses.push(`${s}:${i + 1} ${copied}`);
        }
      });
    }
    expect(misses).toEqual([]);
  });

  it('leaves text without mushaf marks alone', () => {
    const typed = 'آمنوا بالله ورسوله';
    expect(toOrdinarySpelling(typed)).toBe(typed);
  });
});
