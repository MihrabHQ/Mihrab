/**
 * The reward a hadith names for an act, shown when that act is logged
 * (`moments.ts`). The maintainer read and approved each one, Arabic and
 * English, on 2027-01-02.
 *
 * Every Arabic text is cut from the hadith as the app's own data has it
 * (HadeethEnc, or the book named): the letters are the hadith's, and `…`
 * stands where words between were left out. The hadith pass the rule of
 * docs/hadith-policy.md at the top of that page: in al-Bukhari or Muslim, or
 * sound to every grader the app cites. `node scripts/hadith/check-rewards.ts`
 * holds them to both.
 *
 * The meanings are `moments.reward.<id>` in the locale files: HadeethEnc's
 * published translation where it has one in that language, the app's own
 * where it has none.
 *
 * `hadith`: the row of the app's books that is this hadith, for its source to
 * open. Never looked up by the cited number: the books count otherwise
 * (`duas/duaSource.ts`).
 *
 * `four`: the hadith is about four rak'ahs. The app logs "before" and "after",
 * never how many, and two before Dhuhr is a sunnah too, so the card's heading
 * says what the reward is for instead of "Its reward".
 */
export const REWARDS = {
  river: {
    arabic:
      'أَرَأَيْتُمْ لَوْ أَنَّ نَهَرًا بِبَابِ أَحَدِكُمْ يَغْتَسِلُ فِيهِ كُلَّ يَوْمٍ خَمْسًا، مَا تَقُولُ ذَلِكَ يُبْقِي مِنْ دَرَنِهِ؟ قَالُوا: لَا يُبْقِي مِنْ دَرَنِهِ شَيْئًا، قَالَ: فَذَلِكَ مِثْلُ الصَّلَوَاتِ الخَمْسِ، يَمْحُو اللَّهُ بِهِ الخَطَايَا',
    source: 'Sahih al-Bukhari 528, Sahih Muslim 667',
    hadith: 'b:bukhari:496',
  },
  expiate: {
    arabic:
      'الصَّلَوَاتُ الْخَمْسُ، وَالْجُمُعَةُ إِلَى الْجُمُعَةِ، وَرَمَضَانُ إِلَى رَمَضَانَ، مُكَفِّرَاتٌ مَا بَيْنَهُنَّ إِذَا اجْتَنَبَ الْكَبَائِرَ',
    source: 'Sahih Muslim 233',
    hadith: 'b:muslim:343',
  },
  onTime: {
    arabic:
      'سَأَلْتُ النَّبِيَّ صَلَّى اللهُ عَلَيْهِ وَسَلَّمَ: أَيُّ العَمَلِ أَحَبُّ إِلَى اللَّهِ؟ قَالَ: الصَّلاَةُ عَلَى وَقْتِهَا',
    source: 'Sahih al-Bukhari 527, Sahih Muslim 85',
    hadith: 'b:bukhari:495',
  },
  prostrate: {
    arabic:
      'عَلَيْكَ بِكَثْرَةِ السُّجُودِ لِلَّهِ، فَإِنَّكَ لَا تَسْجُدُ لِلَّهِ سَجْدَةً، إِلَّا رَفَعَكَ اللهُ بِهَا دَرَجَةً، وَحَطَّ عَنْكَ بِهَا خَطِيئَةً',
    source: 'Sahih Muslim 488',
    hadith: 'b:muslim:752',
  },
  fard: {
    arabic:
      'وَمَا تَقَرَّبَ إِلَيَّ عَبْدِي بِشَيْءٍ أَحَبَّ إِلَيَّ مِمَّا افْتَرَضْتُ عَلَيْهِ',
    source: 'Sahih al-Bukhari 6502',
    hadith: 'b:bukhari:6020',
  },
  fajrProtected: {
    arabic:
      'مَنْ صلَّى الصبحَ فهو في ذِمَّةِ اللهِ',
    source: 'Sahih Muslim 657',
    hadith: 'b:muslim:1049',
  },
  twoCool: {
    arabic:
      'مَنْ صَلَّى الْبَرْدَيْنِ دَخَلَ الْجَنَّةَ',
    source: 'Sahih al-Bukhari 574, Sahih Muslim 635',
    hadith: 'b:bukhari:539',
  },
  noFire: {
    arabic:
      'لَنْ يَلِجَ النَّارَ أَحَدٌ صَلَّى قَبْلَ طُلُوعِ الشَّمْسِ وَقَبْلَ غُرُوبِهَا',
    source: 'Sahih Muslim 634',
    hadith: 'b:muslim:1002',
  },
  angels: {
    arabic:
      'يتعاقبون فيكم ملائكةٌ بالليل وملائكةٌ بالنهار، ويجتمعون في صلاة الفجر وصلاة العصر، ثم يعرج الذين باتوا فيكم، فيسألهم وهو أعلم بهم: كيف تركتم عبادي؟ فيقولون: تركناهم وهم يصلون، وأتيناهم وهم يصلون',
    source: 'Sahih al-Bukhari 555, Sahih Muslim 632',
    hadith: 'b:bukhari:521',
  },
  friday: {
    arabic:
      'مَنْ تَوَضَّأَ فَأَحْسَنَ الْوُضُوءَ ثُمَّ أَتَى الْجُمُعَةَ فَاسْتَمَعَ وَأَنْصَتَ غُفِرَ لَهُ مَا بَيْنَهُ وَبَيْنَ الْجُمُعَةِ وَزِيَادَةُ ثَلَاثَةِ أَيَّامٍ',
    source: 'Sahih Muslim 857',
    hadith: 'b:muslim:1418',
  },
  asrTwice: {
    arabic:
      'إِنَّ هَذِهِ الصَّلَاةَ عُرِضَتْ عَلَى مَنْ كَانَ قَبْلَكُمْ فَضَيَّعُوهَا فَمَنْ حَافَظَ عَلَيْهَا كَانَ لَهُ أَجْرُهُ مَرَّتَيْنِ',
    source: 'Sahih Muslim 830',
    hadith: 'b:muslim:1371',
  },
  degrees27: {
    arabic:
      'صلاةُ الجَمَاعَة أَفضَلُ من صَلاَة الفَذِّ بِسَبعٍ وعِشرِين دَرَجَة',
    source: 'Sahih al-Bukhari 645, Sahih Muslim 650',
    hadith: 'b:muslim:1037',
  },
  mosque: {
    arabic:
      'مَنْ غَدَا إِلَى الْمَسْجِدِ أَوْ رَاحَ أَعَدَّ اللهُ لَهُ فِي الْجَنَّةِ نُزُلًا، كُلَّمَا غَدَا أَوْ رَاحَ',
    source: 'Sahih al-Bukhari 662, Sahih Muslim 669',
    hadith: 'b:muslim:1072',
  },
  steps: {
    arabic:
      'مَنْ تَطَهَّرَ فِي بَيْتِهِ ثُمَّ مَشَى إِلَى بَيْتٍ مِنْ بُيُوتِ اللَّهِ لِيَقْضِيَ فَرِيضَةً مِنْ فَرَائِضِ اللَّهِ كَانَتْ خَطْوَتَاهُ إِحْدَاهُمَا تَحُطُّ خَطِيئَةً وَالْأُخْرَى تَرْفَعُ دَرَجَةً',
    source: 'Sahih Muslim 666',
    hadith: 'b:muslim:1069',
  },
  halfNight: {
    arabic:
      'من صلى العشاء في جماعة فكأنما قام نصف الليل',
    source: 'Sahih Muslim 656',
    hadith: 'b:muslim:1048',
  },
  wholeNight: {
    arabic:
      'وَمَنْ صَلَّى الْعِشَاءَ وَالْفَجْرَ فِي جَمَاعَةٍ كَانَ كَقِيَامِ لَيْلَةٍ',
    source: 'Sunan Abi Dawud 555',
    hadith: 'b:abudawud:467',
  },
  crawl: {
    arabic:
      'وَلَوْ يَعْلَمُونَ مَا فِيهِمَا لَأَتَوْهُمَا وَلَوْ حَبْوًا',
    source: 'Sahih al-Bukhari 657, Sahih Muslim 651',
    hadith: 'b:bukhari:616',
  },
  twelve: {
    arabic:
      'ما من عبد مسلم يصلي لله كل يوم ثنتي عشرة ركعةً تطوعًا غير فريضة إلا بنى الله له بيتًا في الجنة',
    source: 'Sahih Muslim 728',
    hadith: 'b:muslim:1198',
  },
  twelveWhich: {
    arabic:
      'مَنْ صَلَّى فِي يَوْمٍ وَلَيْلَةٍ ثِنْتَيْ عَشْرَةَ رَكْعَةً بُنِيَ لَهُ بَيْتٌ فِي الْجَنَّةِ أَرْبَعًا قَبْلَ الظُّهْرِ وَرَكْعَتَيْنِ بَعْدَهَا وَرَكْعَتَيْنِ بَعْدَ الْمَغْرِبِ وَرَكْعَتَيْنِ بَعْدَ الْعِشَاءِ وَرَكْعَتَيْنِ قَبْلَ صَلَاةِ الْفَجْرِ',
    source: 'Jami at-Tirmidhi 415',
    hadith: 'b:tirmidhi:379',
  },
  nawafil: {
    arabic:
      'وَمَا يَزَالُ عَبْدِي يَتَقَرَّبُ إِلَيَّ بِالنَّوَافِلِ حَتَّى أُحِبَّهُ',
    source: 'Sahih al-Bukhari 6502',
    hadith: 'b:bukhari:6020',
  },
  account: {
    arabic:
      'أَوَّلُ مَا يُحَاسَبُ بِهِ الْعَبْدُ يَوْمَ الْقِيَامَةِ صَلَاتُهُ فَإِنْ أَكْمَلَهَا كُتِبَتْ لَهُ نَافِلَةً فَإِنْ لَمْ يَكُنْ أَكْمَلَهَا قَالَ اللَّهُ سُبْحَانَهُ لِمَلَائِكَتِهِ انْظُرُوا هَلْ تَجِدُونَ لِعَبْدِي مِنْ تَطَوُّعٍ فَأَكْمِلُوا بِهَا مَا ضَيَّعَ مِنْ فَرِيضَتِهِ',
    source: 'Sunan Ibn Majah 1426',
    hadith: 'b:ibnmajah:1415',
  },
  fajrSunnah: {
    arabic:
      'رَكْعَتَا الْفَجْرِ خَيْرٌ مِنَ الدُّنْيَا وَمَا فِيهَا',
    source: 'Sahih Muslim 725',
    hadith: 'b:muslim:1192',
  },
  dhuhrSunnah: {
    arabic:
      'مَنْ حَافَظَ عَلَى أَرْبَعِ رَكَعَاتٍ قَبْلَ الظُّهْرِ وَأَرْبَعٍ بَعْدَهَا حَرَّمَهُ اللَّهُ عَلَى النَّارِ',
    source: 'Sunan Abi Dawud 1269, Jami at-Tirmidhi 428',
    hadith: 'b:tirmidhi:392',
    four: true,
  },
  dhuhrGates: {
    arabic:
      'إِنَّهَا سَاعَةٌ تُفْتَحُ فِيهَا أَبْوَابُ السَّمَاءِ وَأُحِبُّ أَنْ يَصْعَدَ لِي فِيهَا عَمَلٌ صَالِحٌ',
    source: 'Jami at-Tirmidhi 478',
    hadith: 'b:tirmidhi:439',
    four: true,
  },
  duhaJoints: {
    arabic:
      'يُصْبِحُ عَلَى كُلِّ سُلَامَى مِنْ أَحَدِكُمْ صَدَقَةٌ … وَيُجْزِئُ مِنْ ذَلِكَ رَكْعَتَانِ يَرْكَعُهُمَا مِنْ الضُّحَى',
    source: 'Sahih Muslim 720',
    hadith: 'b:muslim:1180',
  },
  duhaAwwabin: {
    arabic:
      'صلاة الأَوَّابِين حين تَرْمَضُ الفِصَال',
    source: 'Sahih Muslim 748',
    hadith: 'b:muslim:1236',
  },
  threeCounsel: {
    arabic:
      'أَوْصَانِي خَلِيلِي صَلَّى اللهُ عَلَيْهِ وَسَلَّمَ بِثَلاَثٍ: صِيَامِ ثَلاَثَةِ أَيَّامٍ مِنْ كُلِّ شَهْرٍ، وَرَكْعَتَيِ الضُّحَى، وَأَنْ أُوتِرَ قَبْلَ أَنْ أَنَامَ',
    source: 'Sahih al-Bukhari 1981, Sahih Muslim 721',
    hadith: 'b:bukhari:1844',
  },
  witrLoved: {
    arabic:
      'وهو وِترٌ يحبُّ الوِتر',
    source: 'Sahih al-Bukhari 6410, Sahih Muslim 2677',
    hadith: 'b:bukhari:5930',
  },
  nightBest: {
    arabic:
      'وأفضل الصلاة، بعد الفَريضة، صلاة الليل',
    source: 'Sahih Muslim 1163',
    hadith: 'b:muslim:1981',
  },
  nightNear: {
    arabic:
      'أَقْرَبُ مَا يَكُونُ الرَّبُّ مِنَ العَبْدِ فِي جَوْفِ اللَّيْلِ الآخِرِ، فَإِنْ اسْتَطَعْتَ أَنْ تَكُونَ مِمَّنْ يَذْكُرُ اللَّهَ فِي تِلْكَ السَّاعَةِ فَكُنْ',
    source: 'Jami at-Tirmidhi 3579',
    hadith: 'b:tirmidhi:3502',
  },
  nightDescends: {
    arabic:
      'يَنْزِلُ رَبُّنَا تَبَارَكَ وَتَعَالَى كُلَّ لَيْلَةٍ إِلَى السَّمَاءِ الدُّنْيَا حِينَ يَبْقَى ثُلُثُ اللَّيْلِ الْآخِرُ، يَقُولُ: مَنْ يَدْعُونِي فَأَسْتَجِيبَ لَهُ؟ مَنْ يَسْأَلُنِي فَأُعْطِيَهُ؟ مَنْ يَسْتَغْفِرُنِي فَأَغْفِرَ لَهُ',
    source: 'Sahih al-Bukhari 1145, Sahih Muslim 758',
    hadith: 'b:bukhari:1076',
  },
  nightHour: {
    arabic:
      'إن في الليل لساعة، لا يُوَافِقُهَا رجُلٌ مُسلم يَسأل الله تعالى خيرًا من أمْرِ الدنيا والآخرة، إلا أعْطَاه إِياه، وذلك كُلَّ ليلة',
    source: 'Sahih Muslim 757',
    hadith: 'b:muslim:1258',
  },
  tenVerses: {
    arabic:
      'من قام بعشر آيات لم يكتب من الغافلين، ومن قام بمائة آية كتب من القانتين',
    source: 'Sunan Abi Dawud 1398',
    hadith: 'b:abudawud:1189',
  },
  fastMine: {
    arabic:
      'قَالَ اللَّهُ: كُلُّ عَمَلِ ابْنِ آدَمَ لَهُ، إِلَّا الصِّيَامَ، فَإِنَّهُ لِي وَأَنَا أَجْزِي بِهِ',
    source: 'Sahih al-Bukhari 1904, Sahih Muslim 1151',
    hadith: 'b:bukhari:1770',
  },
  fastJoys: {
    arabic:
      'لِلصَّائِمِ فَرْحَتَانِ يَفْرَحُهُمَا: إِذَا أَفْطَرَ فَرِحَ، وَإِذَا لَقِيَ رَبَّهُ فَرِحَ بِصَوْمِهِ',
    source: 'Sahih al-Bukhari 1904, Sahih Muslim 1151',
    hadith: 'b:bukhari:1770',
  },
  rayyan: {
    arabic:
      'إِنَّ فِي الْجَنَّةِ بَابًا يُقَالُ لَهُ الرَّيَّانُ، يَدْخُلُ مِنْهُ الصَّائِمُونَ يَوْمَ الْقِيَامَةِ، لَا يَدْخُلُ مِنْهُ أَحَدٌ غَيْرُهُمْ',
    source: 'Sahih al-Bukhari 1896, Sahih Muslim 1152',
    hadith: 'b:bukhari:1762',
  },
  fastDay: {
    arabic:
      'مَنْ صَامَ يَوْمًا فِي سَبِيلِ اللهِ بَاعَدَ اللهُ وَجْهَهُ عَنِ النَّارِ سَبْعِينَ خَرِيفًا',
    source: 'Sahih al-Bukhari 2840, Sahih Muslim 1153',
    hadith: 'b:muslim:1948',
  },
  ramadan: {
    arabic:
      'مَنْ صَامَ رَمَضَانَ إِيمَانًا وَاحْتِسَابًا غُفِرَ لَهُ مَا تَقَدَّمَ مِنْ ذَنْبِهِ',
    source: 'Sahih al-Bukhari 38, Sahih Muslim 760',
    hadith: 'b:bukhari:36',
  },
  mondayThursday: {
    arabic:
      'تُعْرَضُ الأعمالُ يومَ الاثنين والخميس، فَأُحِبُّ أَنْ يُعْرَضَ عَملي وأنا صائم',
    source: 'Jami at-Tirmidhi 747',
    hadith: 'b:tirmidhi:677',
  },
  threeDays: {
    arabic:
      'صَوْمُ ثَلاَثَةِ أَيَّامٍ صَوْمُ الدَّهْرِ كُلِّهِ',
    source: 'Sahih al-Bukhari 1979, Sahih Muslim 1159',
    hadith: 'b:bukhari:1842',
  },
  arafah: {
    arabic:
      'صِيَامُ يَوْمِ عَرَفَةَ، أَحْتَسِبُ عَلَى اللهِ أَنْ يُكَفِّرَ السَّنَةَ الَّتِي قَبْلَهُ، وَالسَّنَةَ الَّتِي بَعْدَهُ',
    source: 'Sahih Muslim 1162',
    hadith: 'b:muslim:1975',
  },
  ashura: {
    arabic:
      'صِيَامُ يَوْمِ عَاشُورَاءَ، أَحْتَسِبُ عَلَى اللهِ أَنْ يُكَفِّرَ السَّنَةَ الَّتِي قَبْلَهُ',
    source: 'Sahih Muslim 1162',
    hadith: 'b:muslim:1975',
  },
  shawwal: {
    arabic:
      'من صام رمضان ثم أتبعه ستًّا من شوال كان كصيام الدهر',
    source: 'Sahih Muslim 1164',
    hadith: 'b:muslim:1983',
  },
  muharram: {
    arabic:
      'أفضل الصِّيام، بعد رمضان، شَهر الله المُحَّرم',
    source: 'Sahih Muslim 1163',
    hadith: 'b:muslim:1981',
  },
  forgot: {
    arabic:
      'مَنْ نَسِيَ صَلَاةً فَلْيُصَلِّ إِذَا ذَكَرَهَا، لَا كَفَّارَةَ لَهَا إِلَّا ذَلِكَ',
    source: 'Sahih al-Bukhari 597, Sahih Muslim 684',
    hadith: 'b:bukhari:561',
  },
} as const satisfies Record<string, { arabic: string; source: string; hadith: string; four?: true }>;

export type RewardId = keyof typeof REWARDS;
