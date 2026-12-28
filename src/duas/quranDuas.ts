/**
 * Duas in the words of the Qur'an (#179): the supplications of the prophets
 * and the believers, each cut from its ayah.
 *
 * The Arabic is the app's own muṣḥaf text (`assets/quran/surahs`), copied
 * and never typed; `__tests__/duaQuran.test.ts` holds every one to it, mark
 * for mark. Where a dua is more than one ayah, each but the last is closed
 * by its number. The English and the pronunciation are the app's own; in
 * another language the card shows the reader's own translation of the ayah.
 */
import type { Dua } from './duas';

export const QURAN_DUAS: ReadonlyArray<Dua> = [
  {
    id: 'quran_2_127',
    category: 'quran',
    titleEn: 'Accept this from us',
    arabic:
      'رَبَّنَا تَقَبَّلْ مِنَّآ ۖ إِنَّكَ أَنتَ ٱلسَّمِيعُ ٱلْعَلِيمُ',
    transliteration:
      'Rabbanā taqabbal minnā, innaka anta-s-samīʿu-l-ʿalīm',
    translation:
      'Our Lord, accept this from us. You are the All-Hearing, the All-Knowing.',
    source: 'Quran 2:127',
  },
  {
    id: 'quran_2_128',
    category: 'quran',
    titleEn: 'Make us submit to You',
    arabic:
      'رَبَّنَا وَٱجْعَلْنَا مُسْلِمَيْنِ لَكَ وَمِن ذُرِّيَّتِنَآ أُمَّةًۭ مُّسْلِمَةًۭ لَّكَ وَأَرِنَا مَنَاسِكَنَا وَتُبْ عَلَيْنَآ ۖ إِنَّكَ أَنتَ ٱلتَّوَّابُ ٱلرَّحِيمُ',
    transliteration:
      'Rabbanā wa-jʿalnā muslimayni laka wa min dhurriyyatinā ummatan muslimatan laka wa arinā manāsikanā wa tub ʿalaynā, innaka anta-t-tawwābu-r-raḥīm',
    translation:
      'Our Lord, make us both submit to You, and make of our offspring a community that submits to You. Show us our rites and accept our repentance. You are the Accepter of repentance, the Merciful.',
    source: 'Quran 2:128',
  },
  {
    id: 'quran_2_250',
    category: 'quran',
    titleEn: 'Patience and firm feet',
    arabic:
      'رَبَّنَآ أَفْرِغْ عَلَيْنَا صَبْرًۭا وَثَبِّتْ أَقْدَامَنَا وَٱنصُرْنَا عَلَى ٱلْقَوْمِ ٱلْكَٰفِرِينَ',
    transliteration:
      'Rabbanā afrigh ʿalaynā ṣabran wa thabbit aqdāmanā wa-nṣurnā ʿalā-l-qawmi-l-kāfirīn',
    translation:
      'Our Lord, pour patience upon us, make our feet firm and help us against the people who disbelieve.',
    source: 'Quran 2:250',
  },
  {
    id: 'quran_2_286',
    category: 'quran',
    titleEn: 'Do not burden us beyond our strength',
    arabic:
      'رَبَّنَا لَا تُؤَاخِذْنَآ إِن نَّسِينَآ أَوْ أَخْطَأْنَا ۚ رَبَّنَا وَلَا تَحْمِلْ عَلَيْنَآ إِصْرًۭا كَمَا حَمَلْتَهُۥ عَلَى ٱلَّذِينَ مِن قَبْلِنَا ۚ رَبَّنَا وَلَا تُحَمِّلْنَا مَا لَا طَاقَةَ لَنَا بِهِۦ ۖ وَٱعْفُ عَنَّا وَٱغْفِرْ لَنَا وَٱرْحَمْنَآ ۚ أَنتَ مَوْلَىٰنَا فَٱنصُرْنَا عَلَى ٱلْقَوْمِ ٱلْكَٰفِرِينَ',
    transliteration:
      'Rabbanā lā tuʾākhidhnā in nasīnā aw akhṭaʾnā, rabbanā wa lā taḥmil ʿalaynā iṣran ka-mā ḥamaltahu ʿalā-lladhīna min qablinā, rabbanā wa lā tuḥammilnā mā lā ṭāqata lanā bih, wa-ʿfu ʿannā wa-ghfir lanā wa-rḥamnā, anta mawlānā fa-nṣurnā ʿalā-l-qawmi-l-kāfirīn',
    translation:
      'Our Lord, do not take us to task if we forget or make a mistake. Our Lord, do not lay on us a burden like the one You laid on those before us. Our Lord, do not make us carry what we have no strength for. Pardon us, forgive us and have mercy on us. You are our Protector, so help us against the people who disbelieve.',
    source: 'Quran 2:286',
  },
  {
    id: 'quran_3_16',
    category: 'quran',
    titleEn: 'We believe, so forgive us',
    arabic:
      'رَبَّنَآ إِنَّنَآ ءَامَنَّا فَٱغْفِرْ لَنَا ذُنُوبَنَا وَقِنَا عَذَابَ ٱلنَّارِ',
    transliteration:
      'Rabbanā innanā āmannā fa-ghfir lanā dhunūbanā wa qinā ʿadhāba-n-nār',
    translation:
      'Our Lord, we believe, so forgive us our sins and shield us from the punishment of the Fire.',
    source: 'Quran 3:16',
  },
  {
    id: 'quran_3_38',
    category: 'quran',
    titleEn: 'Zakariyya\'s dua for good offspring',
    arabic:
      'رَبِّ هَبْ لِى مِن لَّدُنكَ ذُرِّيَّةًۭ طَيِّبَةً ۖ إِنَّكَ سَمِيعُ ٱلدُّعَآءِ',
    transliteration:
      'Rabbi hab lī min ladunka dhurriyyatan ṭayyibah, innaka samīʿu-d-duʿāʾ',
    translation:
      'My Lord, grant me from Yourself good offspring. You hear every dua.',
    source: 'Quran 3:38',
  },
  {
    id: 'quran_3_53',
    category: 'quran',
    titleEn: 'Write us among the witnesses',
    arabic:
      'رَبَّنَآ ءَامَنَّا بِمَآ أَنزَلْتَ وَٱتَّبَعْنَا ٱلرَّسُولَ فَٱكْتُبْنَا مَعَ ٱلشَّٰهِدِينَ',
    transliteration:
      'Rabbanā āmannā bi-mā anzalta wa-ttabaʿnā-r-rasūla fa-ktubnā maʿa-sh-shāhidīn',
    translation:
      'Our Lord, we believe in what You have sent down and we follow the messenger, so write us among those who bear witness.',
    source: 'Quran 3:53',
  },
  {
    id: 'quran_3_147',
    category: 'quran',
    titleEn: 'Forgive our sins and our excesses',
    arabic:
      'رَبَّنَا ٱغْفِرْ لَنَا ذُنُوبَنَا وَإِسْرَافَنَا فِىٓ أَمْرِنَا وَثَبِّتْ أَقْدَامَنَا وَٱنصُرْنَا عَلَى ٱلْقَوْمِ ٱلْكَٰفِرِينَ',
    transliteration:
      'Rabbana-ghfir lanā dhunūbanā wa isrāfanā fī amrinā wa thabbit aqdāmanā wa-nṣurnā ʿalā-l-qawmi-l-kāfirīn',
    translation:
      'Our Lord, forgive us our sins and our excesses in our affairs, make our feet firm and help us against the people who disbelieve.',
    source: 'Quran 3:147',
  },
  {
    id: 'quran_3_191_194',
    category: 'quran',
    titleEn: 'On reflecting on creation',
    arabic:
      'رَبَّنَا مَا خَلَقْتَ هَٰذَا بَٰطِلًۭا سُبْحَٰنَكَ فَقِنَا عَذَابَ ٱلنَّارِ ﴿١٩١﴾ رَبَّنَآ إِنَّكَ مَن تُدْخِلِ ٱلنَّارَ فَقَدْ أَخْزَيْتَهُۥ ۖ وَمَا لِلظَّٰلِمِينَ مِنْ أَنصَارٍۢ ﴿١٩٢﴾ رَّبَّنَآ إِنَّنَا سَمِعْنَا مُنَادِيًۭا يُنَادِى لِلْإِيمَٰنِ أَنْ ءَامِنُوا۟ بِرَبِّكُمْ فَـَٔامَنَّا ۚ رَبَّنَا فَٱغْفِرْ لَنَا ذُنُوبَنَا وَكَفِّرْ عَنَّا سَيِّـَٔاتِنَا وَتَوَفَّنَا مَعَ ٱلْأَبْرَارِ ﴿١٩٣﴾ رَبَّنَا وَءَاتِنَا مَا وَعَدتَّنَا عَلَىٰ رُسُلِكَ وَلَا تُخْزِنَا يَوْمَ ٱلْقِيَٰمَةِ ۗ إِنَّكَ لَا تُخْلِفُ ٱلْمِيعَادَ',
    transliteration:
      'Rabbanā mā khalaqta hādhā bāṭilan subḥānaka fa qinā ʿadhāba-n-nār. Rabbanā innaka man tudkhili-n-nāra fa qad akhzaytah, wa mā li-ẓ-ẓālimīna min anṣār. Rabbanā innanā samiʿnā munādiyan yunādī li-l-īmāni an āminū bi-rabbikum fa āmannā, rabbanā fa-ghfir lanā dhunūbanā wa kaffir ʿannā sayyiʾātinā wa tawaffanā maʿa-l-abrār. Rabbanā wa ātinā mā waʿadtanā ʿalā rusulika wa lā tukhzinā yawma-l-qiyāmah, innaka lā tukhlifu-l-mīʿād',
    translation:
      'Our Lord, You did not create this in vain. Glory be to You; shield us from the punishment of the Fire. Our Lord, whoever You make enter the Fire, You have disgraced him, and the wrongdoers have no helpers. Our Lord, we heard a caller calling to faith, "Believe in your Lord", and we believed. Our Lord, forgive us our sins, wipe away our bad deeds and take us with the righteous. Our Lord, give us what You promised us through Your messengers, and do not disgrace us on the Day of Resurrection. You do not break Your promise.',
    source: 'Quran 3:191–194',
  },
  {
    id: 'quran_7_47',
    category: 'quran',
    titleEn: 'Not with the wrongdoers',
    arabic:
      'رَبَّنَا لَا تَجْعَلْنَا مَعَ ٱلْقَوْمِ ٱلظَّٰلِمِينَ',
    transliteration:
      'Rabbanā lā tajʿalnā maʿa-l-qawmi-ẓ-ẓālimīn',
    translation:
      'Our Lord, do not place us with the people who do wrong.',
    source: 'Quran 7:47',
  },
  {
    id: 'quran_7_126',
    category: 'quran',
    titleEn: 'Patience, and to die as Muslims',
    arabic:
      'رَبَّنَآ أَفْرِغْ عَلَيْنَا صَبْرًۭا وَتَوَفَّنَا مُسْلِمِينَ',
    transliteration:
      'Rabbanā afrigh ʿalaynā ṣabran wa tawaffanā muslimīn',
    translation:
      'Our Lord, pour patience upon us and take us as people who have submitted to You.',
    source: 'Quran 7:126',
  },
  {
    id: 'quran_10_85_86',
    category: 'quran',
    titleEn: 'Save us from an oppressive people',
    arabic:
      'رَبَّنَا لَا تَجْعَلْنَا فِتْنَةًۭ لِّلْقَوْمِ ٱلظَّٰلِمِينَ ﴿٨٥﴾ وَنَجِّنَا بِرَحْمَتِكَ مِنَ ٱلْقَوْمِ ٱلْكَٰفِرِينَ',
    transliteration:
      'Rabbanā lā tajʿalnā fitnatan li-l-qawmi-ẓ-ẓālimīn. Wa najjinā bi-raḥmatika mina-l-qawmi-l-kāfirīn',
    translation:
      'Our Lord, do not make us a trial for the people who do wrong, and save us by Your mercy from the people who disbelieve.',
    source: 'Quran 10:85–86',
  },
  {
    id: 'quran_11_47',
    category: 'quran',
    titleEn: 'Nuh\'s dua — refuge from asking without knowledge',
    arabic:
      'رَبِّ إِنِّىٓ أَعُوذُ بِكَ أَنْ أَسْـَٔلَكَ مَا لَيْسَ لِى بِهِۦ عِلْمٌۭ ۖ وَإِلَّا تَغْفِرْ لِى وَتَرْحَمْنِىٓ أَكُن مِّنَ ٱلْخَٰسِرِينَ',
    transliteration:
      'Rabbi innī aʿūdhu bika an asʾalaka mā laysa lī bihi ʿilm, wa illā taghfir lī wa tarḥamnī akun mina-l-khāsirīn',
    translation:
      'My Lord, I seek refuge in You from asking You for what I have no knowledge of. If You do not forgive me and have mercy on me, I shall be among the losers.',
    source: 'Quran 11:47',
  },
  {
    id: 'quran_12_101',
    category: 'quran',
    titleEn: 'Yusuf\'s dua — take me as a Muslim',
    arabic:
      'رَبِّ قَدْ ءَاتَيْتَنِى مِنَ ٱلْمُلْكِ وَعَلَّمْتَنِى مِن تَأْوِيلِ ٱلْأَحَادِيثِ ۚ فَاطِرَ ٱلسَّمَٰوَٰتِ وَٱلْأَرْضِ أَنتَ وَلِىِّۦ فِى ٱلدُّنْيَا وَٱلْءَاخِرَةِ ۖ تَوَفَّنِى مُسْلِمًۭا وَأَلْحِقْنِى بِٱلصَّٰلِحِينَ',
    transliteration:
      'Rabbi qad ātaytanī mina-l-mulki wa ʿallamtanī min taʾwīli-l-aḥādīth, fāṭira-s-samāwāti wa-l-arḍi anta waliyyī fī-d-dunyā wa-l-ākhirah, tawaffanī musliman wa alḥiqnī bi-ṣ-ṣāliḥīn',
    translation:
      'My Lord, You have given me something of dominion and taught me something of the meaning of dreams. Originator of the heavens and the earth, You are my Protector in this world and the hereafter. Take me as one who has submitted to You, and join me with the righteous.',
    source: 'Quran 12:101',
  },
  {
    id: 'quran_14_40_41',
    category: 'quran',
    titleEn: 'Ibrahim\'s dua — the prayer, and my parents',
    arabic:
      'رَبِّ ٱجْعَلْنِى مُقِيمَ ٱلصَّلَوٰةِ وَمِن ذُرِّيَّتِى ۚ رَبَّنَا وَتَقَبَّلْ دُعَآءِ ﴿٤٠﴾ رَبَّنَا ٱغْفِرْ لِى وَلِوَٰلِدَىَّ وَلِلْمُؤْمِنِينَ يَوْمَ يَقُومُ ٱلْحِسَابُ',
    transliteration:
      'Rabbi-jʿalnī muqīma-ṣ-ṣalāti wa min dhurriyyatī, rabbanā wa taqabbal duʿāʾ. Rabbana-ghfir lī wa li-wālidayya wa li-l-muʾminīna yawma yaqūmu-l-ḥisāb',
    translation:
      'My Lord, make me one who keeps up the prayer, and my offspring too. Our Lord, accept my dua. Our Lord, forgive me, my parents and the believers on the day the reckoning takes place.',
    source: 'Quran 14:40–41',
  },
  {
    id: 'quran_17_80',
    category: 'quran',
    titleEn: 'A truthful entrance and a truthful exit',
    arabic:
      'رَّبِّ أَدْخِلْنِى مُدْخَلَ صِدْقٍۢ وَأَخْرِجْنِى مُخْرَجَ صِدْقٍۢ وَٱجْعَل لِّى مِن لَّدُنكَ سُلْطَٰنًۭا نَّصِيرًۭا',
    transliteration:
      'Rabbi adkhilnī mudkhala ṣidqin wa akhrijnī mukhraja ṣidqin wa-jʿal lī min ladunka sulṭānan naṣīrā',
    translation:
      'My Lord, let me enter truthfully and leave truthfully, and grant me from Yourself an authority that helps me.',
    source: 'Quran 17:80',
  },
  {
    id: 'quran_18_10',
    category: 'quran',
    titleEn: 'The people of the cave',
    arabic:
      'رَبَّنَآ ءَاتِنَا مِن لَّدُنكَ رَحْمَةًۭ وَهَيِّئْ لَنَا مِنْ أَمْرِنَا رَشَدًۭا',
    transliteration:
      'Rabbanā ātinā min ladunka raḥmatan wa hayyiʾ lanā min amrinā rashadā',
    translation:
      'Our Lord, give us mercy from Yourself and prepare for us right guidance in our affair.',
    source: 'Quran 18:10',
  },
  {
    id: 'quran_20_25_28',
    category: 'quran',
    titleEn: 'Musa\'s dua — open my chest',
    arabic:
      'رَبِّ ٱشْرَحْ لِى صَدْرِى ﴿٢٥﴾ وَيَسِّرْ لِىٓ أَمْرِى ﴿٢٦﴾ وَٱحْلُلْ عُقْدَةًۭ مِّن لِّسَانِى ﴿٢٧﴾ يَفْقَهُوا۟ قَوْلِى',
    transliteration:
      'Rabbi-shraḥ lī ṣadrī. Wa yassir lī amrī. Wa-ḥlul ʿuqdatan min lisānī. Yafqahū qawlī',
    translation:
      'My Lord, open my chest for me, make my task easy for me and untie the knot in my tongue, so that they understand what I say.',
    source: 'Quran 20:25–28',
  },
  {
    id: 'quran_21_83',
    category: 'quran',
    titleEn: 'Ayyub\'s dua in hardship',
    arabic:
      'أَنِّى مَسَّنِىَ ٱلضُّرُّ وَأَنتَ أَرْحَمُ ٱلرَّٰحِمِينَ',
    transliteration:
      'Annī massaniya-ḍ-ḍurru wa anta arḥamu-r-rāḥimīn',
    translation:
      'Harm has touched me, and You are the most merciful of the merciful.',
    source: 'Quran 21:83',
  },
  {
    id: 'quran_21_89',
    category: 'quran',
    titleEn: 'Zakariyya\'s dua — do not leave me alone',
    arabic:
      'رَبِّ لَا تَذَرْنِى فَرْدًۭا وَأَنتَ خَيْرُ ٱلْوَٰرِثِينَ',
    transliteration:
      'Rabbi lā tadharnī fardan wa anta khayru-l-wārithīn',
    translation:
      'My Lord, do not leave me alone, though You are the best of inheritors.',
    source: 'Quran 21:89',
  },
  {
    id: 'quran_23_29',
    category: 'quran',
    titleEn: 'A blessed place to land',
    arabic:
      'رَّبِّ أَنزِلْنِى مُنزَلًۭا مُّبَارَكًۭا وَأَنتَ خَيْرُ ٱلْمُنزِلِينَ',
    transliteration:
      'Rabbi anzilnī munzalan mubārakan wa anta khayru-l-munzilīn',
    translation:
      'My Lord, let me land at a blessed place. You are the best of those who bring to land.',
    source: 'Quran 23:29',
  },
  {
    id: 'quran_23_97_98',
    category: 'quran',
    titleEn: 'Refuge from the promptings of the devils',
    arabic:
      'رَّبِّ أَعُوذُ بِكَ مِنْ هَمَزَٰتِ ٱلشَّيَٰطِينِ ﴿٩٧﴾ وَأَعُوذُ بِكَ رَبِّ أَن يَحْضُرُونِ',
    transliteration:
      'Rabbi aʿūdhu bika min hamazāti-sh-shayāṭīn. Wa aʿūdhu bika rabbi an yaḥḍurūn',
    translation:
      'My Lord, I seek refuge in You from the promptings of the devils, and I seek refuge in You, my Lord, from their being near me.',
    source: 'Quran 23:97–98',
  },
  {
    id: 'quran_23_109',
    category: 'quran',
    titleEn: 'Forgive us and have mercy on us',
    arabic:
      'رَبَّنَآ ءَامَنَّا فَٱغْفِرْ لَنَا وَٱرْحَمْنَا وَأَنتَ خَيْرُ ٱلرَّٰحِمِينَ',
    transliteration:
      'Rabbanā āmannā fa-ghfir lanā wa-rḥamnā wa anta khayru-r-rāḥimīn',
    translation:
      'Our Lord, we believe, so forgive us and have mercy on us. You are the best of the merciful.',
    source: 'Quran 23:109',
  },
  {
    id: 'quran_23_118',
    category: 'quran',
    titleEn: 'Forgive and have mercy',
    arabic:
      'رَّبِّ ٱغْفِرْ وَٱرْحَمْ وَأَنتَ خَيْرُ ٱلرَّٰحِمِينَ',
    transliteration:
      'Rabbi-ghfir wa-rḥam wa anta khayru-r-rāḥimīn',
    translation:
      'My Lord, forgive and have mercy. You are the best of the merciful.',
    source: 'Quran 23:118',
  },
  {
    id: 'quran_25_65',
    category: 'quran',
    titleEn: 'Turn the punishment of Hell away from us',
    arabic:
      'رَبَّنَا ٱصْرِفْ عَنَّا عَذَابَ جَهَنَّمَ ۖ إِنَّ عَذَابَهَا كَانَ غَرَامًا',
    transliteration:
      'Rabbana-ṣrif ʿannā ʿadhāba jahannam, inna ʿadhābahā kāna gharāmā',
    translation:
      'Our Lord, turn the punishment of Hell away from us. Its punishment clings and does not leave.',
    source: 'Quran 25:65',
  },
  {
    id: 'quran_26_83_85',
    category: 'quran',
    titleEn: 'Ibrahim\'s dua — wisdom and the Garden',
    arabic:
      'رَبِّ هَبْ لِى حُكْمًۭا وَأَلْحِقْنِى بِٱلصَّٰلِحِينَ ﴿٨٣﴾ وَٱجْعَل لِّى لِسَانَ صِدْقٍۢ فِى ٱلْءَاخِرِينَ ﴿٨٤﴾ وَٱجْعَلْنِى مِن وَرَثَةِ جَنَّةِ ٱلنَّعِيمِ',
    transliteration:
      'Rabbi hab lī ḥukman wa alḥiqnī bi-ṣ-ṣāliḥīn. Wa-jʿal lī lisāna ṣidqin fī-l-ākhirīn. Wa-jʿalnī min warathati jannati-n-naʿīm',
    translation:
      'My Lord, grant me wisdom and join me with the righteous. Let me be spoken of truthfully by those who come later, and make me one of those who inherit the Garden of delight.',
    source: 'Quran 26:83–85',
  },
  {
    id: 'quran_27_19',
    category: 'quran',
    titleEn: 'Sulayman\'s dua — thankfulness',
    arabic:
      'رَبِّ أَوْزِعْنِىٓ أَنْ أَشْكُرَ نِعْمَتَكَ ٱلَّتِىٓ أَنْعَمْتَ عَلَىَّ وَعَلَىٰ وَٰلِدَىَّ وَأَنْ أَعْمَلَ صَٰلِحًۭا تَرْضَىٰهُ وَأَدْخِلْنِى بِرَحْمَتِكَ فِى عِبَادِكَ ٱلصَّٰلِحِينَ',
    transliteration:
      'Rabbi awziʿnī an ashkura niʿmataka-llatī anʿamta ʿalayya wa ʿalā wālidayya wa an aʿmala ṣāliḥan tarḍāhu wa adkhilnī bi-raḥmatika fī ʿibādika-ṣ-ṣāliḥīn',
    translation:
      'My Lord, move me to be thankful for the favour You have shown me and my parents, and to do good that pleases You, and let me enter by Your mercy among Your righteous servants.',
    source: 'Quran 27:19',
  },
  {
    id: 'quran_28_16',
    category: 'quran',
    titleEn: 'Musa\'s dua — I have wronged myself',
    arabic:
      'رَبِّ إِنِّى ظَلَمْتُ نَفْسِى فَٱغْفِرْ لِى',
    transliteration:
      'Rabbi innī ẓalamtu nafsī fa-ghfir lī',
    translation:
      'My Lord, I have wronged myself, so forgive me.',
    source: 'Quran 28:16',
  },
  {
    id: 'quran_28_21',
    category: 'quran',
    titleEn: 'Musa\'s dua — save me from the wrongdoers',
    arabic:
      'رَبِّ نَجِّنِى مِنَ ٱلْقَوْمِ ٱلظَّٰلِمِينَ',
    transliteration:
      'Rabbi najjinī mina-l-qawmi-ẓ-ẓālimīn',
    translation:
      'My Lord, save me from the people who do wrong.',
    source: 'Quran 28:21',
  },
  {
    id: 'quran_28_24',
    category: 'quran',
    titleEn: 'Musa\'s dua — in need of any good',
    arabic:
      'رَبِّ إِنِّى لِمَآ أَنزَلْتَ إِلَىَّ مِنْ خَيْرٍۢ فَقِيرٌۭ',
    transliteration:
      'Rabbi innī li-mā anzalta ilayya min khayrin faqīr',
    translation:
      'My Lord, I am in need of whatever good You send down to me.',
    source: 'Quran 28:24',
  },
  {
    id: 'quran_29_30',
    category: 'quran',
    titleEn: 'Lut\'s dua — help against the corrupt',
    arabic:
      'رَبِّ ٱنصُرْنِى عَلَى ٱلْقَوْمِ ٱلْمُفْسِدِينَ',
    transliteration:
      'Rabbi-nṣurnī ʿalā-l-qawmi-l-mufsidīn',
    translation:
      'My Lord, help me against the people who spread corruption.',
    source: 'Quran 29:30',
  },
  {
    id: 'quran_37_100',
    category: 'quran',
    titleEn: 'Ibrahim\'s dua for a righteous child',
    arabic:
      'رَبِّ هَبْ لِى مِنَ ٱلصَّٰلِحِينَ',
    transliteration:
      'Rabbi hab lī mina-ṣ-ṣāliḥīn',
    translation:
      'My Lord, grant me one of the righteous.',
    source: 'Quran 37:100',
  },
  {
    id: 'quran_40_7_9',
    category: 'quran',
    titleEn: 'The angels\' dua for the believers',
    arabic:
      'رَبَّنَا وَسِعْتَ كُلَّ شَىْءٍۢ رَّحْمَةًۭ وَعِلْمًۭا فَٱغْفِرْ لِلَّذِينَ تَابُوا۟ وَٱتَّبَعُوا۟ سَبِيلَكَ وَقِهِمْ عَذَابَ ٱلْجَحِيمِ ﴿٧﴾ رَبَّنَا وَأَدْخِلْهُمْ جَنَّٰتِ عَدْنٍ ٱلَّتِى وَعَدتَّهُمْ وَمَن صَلَحَ مِنْ ءَابَآئِهِمْ وَأَزْوَٰجِهِمْ وَذُرِّيَّٰتِهِمْ ۚ إِنَّكَ أَنتَ ٱلْعَزِيزُ ٱلْحَكِيمُ ﴿٨﴾ وَقِهِمُ ٱلسَّيِّـَٔاتِ ۚ وَمَن تَقِ ٱلسَّيِّـَٔاتِ يَوْمَئِذٍۢ فَقَدْ رَحِمْتَهُۥ ۚ وَذَٰلِكَ هُوَ ٱلْفَوْزُ ٱلْعَظِيمُ',
    transliteration:
      'Rabbanā wasiʿta kulla shayʾin raḥmatan wa ʿilman fa-ghfir li-lladhīna tābū wa-ttabaʿū sabīlaka wa qihim ʿadhāba-l-jaḥīm. Rabbanā wa adkhilhum jannāti ʿadnini-llatī waʿadtahum wa man ṣalaḥa min ābāʾihim wa azwājihim wa dhurriyyātihim, innaka anta-l-ʿazīzu-l-ḥakīm. Wa qihimu-s-sayyiʾāt, wa man taqi-s-sayyiʾāti yawmaʾidhin fa qad raḥimtah, wa dhālika huwa-l-fawzu-l-ʿaẓīm',
    translation:
      'Our Lord, You embrace all things in mercy and knowledge, so forgive those who repent and follow Your way, and shield them from the punishment of the Blaze. Our Lord, let them enter the everlasting Gardens You promised them, with the righteous among their parents, their spouses and their offspring. You are the Mighty, the Wise. Shield them from evil deeds. Whoever You shield from evil deeds that day, You have had mercy on him, and that is the great triumph.',
    source: 'Quran 40:7–9',
  },
  {
    id: 'quran_46_15',
    category: 'quran',
    titleEn: 'At forty — thankfulness and good offspring',
    arabic:
      'رَبِّ أَوْزِعْنِىٓ أَنْ أَشْكُرَ نِعْمَتَكَ ٱلَّتِىٓ أَنْعَمْتَ عَلَىَّ وَعَلَىٰ وَٰلِدَىَّ وَأَنْ أَعْمَلَ صَٰلِحًۭا تَرْضَىٰهُ وَأَصْلِحْ لِى فِى ذُرِّيَّتِىٓ ۖ إِنِّى تُبْتُ إِلَيْكَ وَإِنِّى مِنَ ٱلْمُسْلِمِينَ',
    transliteration:
      'Rabbi awziʿnī an ashkura niʿmataka-llatī anʿamta ʿalayya wa ʿalā wālidayya wa an aʿmala ṣāliḥan tarḍāhu wa aṣliḥ lī fī dhurriyyatī, innī tubtu ilayka wa innī mina-l-muslimīn',
    translation:
      'My Lord, move me to be thankful for the favour You have shown me and my parents, and to do good that pleases You, and make my offspring good for me. I turn to You in repentance, and I am one of those who submit.',
    source: 'Quran 46:15',
  },
  {
    id: 'quran_59_10',
    category: 'quran',
    titleEn: 'For those who came before us in faith',
    arabic:
      'رَبَّنَا ٱغْفِرْ لَنَا وَلِإِخْوَٰنِنَا ٱلَّذِينَ سَبَقُونَا بِٱلْإِيمَٰنِ وَلَا تَجْعَلْ فِى قُلُوبِنَا غِلًّۭا لِّلَّذِينَ ءَامَنُوا۟ رَبَّنَآ إِنَّكَ رَءُوفٌۭ رَّحِيمٌ',
    transliteration:
      'Rabbana-ghfir lanā wa li-ikhwāninā-lladhīna sabaqūnā bi-l-īmāni wa lā tajʿal fī qulūbinā ghillan li-lladhīna āmanū rabbanā innaka raʾūfun raḥīm',
    translation:
      'Our Lord, forgive us and our brothers who came before us in faith, and put no ill will in our hearts toward those who believe. Our Lord, You are Kind, Merciful.',
    source: 'Quran 59:10',
  },
  {
    id: 'quran_60_4_5',
    category: 'quran',
    titleEn: 'On You we rely',
    arabic:
      'رَّبَّنَا عَلَيْكَ تَوَكَّلْنَا وَإِلَيْكَ أَنَبْنَا وَإِلَيْكَ ٱلْمَصِيرُ ﴿٤﴾ رَبَّنَا لَا تَجْعَلْنَا فِتْنَةًۭ لِّلَّذِينَ كَفَرُوا۟ وَٱغْفِرْ لَنَا رَبَّنَآ ۖ إِنَّكَ أَنتَ ٱلْعَزِيزُ ٱلْحَكِيمُ',
    transliteration:
      'Rabbanā ʿalayka tawakkalnā wa ilayka anabnā wa ilayka-l-maṣīr. Rabbanā lā tajʿalnā fitnatan li-lladhīna kafarū wa-ghfir lanā rabbanā, innaka anta-l-ʿazīzu-l-ḥakīm',
    translation:
      'Our Lord, on You we rely, to You we turn and to You is the return. Our Lord, do not make us a trial for those who disbelieve, and forgive us, our Lord. You are the Mighty, the Wise.',
    source: 'Quran 60:4–5',
  },
  {
    id: 'quran_66_8',
    category: 'quran',
    titleEn: 'Complete our light for us',
    arabic:
      'رَبَّنَآ أَتْمِمْ لَنَا نُورَنَا وَٱغْفِرْ لَنَآ ۖ إِنَّكَ عَلَىٰ كُلِّ شَىْءٍۢ قَدِيرٌۭ',
    transliteration:
      'Rabbanā atmim lanā nūranā wa-ghfir lanā, innaka ʿalā kulli shayʾin qadīr',
    translation:
      'Our Lord, complete our light for us and forgive us. You are able to do all things.',
    source: 'Quran 66:8',
  },
  {
    id: 'quran_66_11',
    category: 'quran',
    titleEn: 'The dua of Pharaoh\'s wife — a house near You',
    arabic:
      'رَبِّ ٱبْنِ لِى عِندَكَ بَيْتًۭا فِى ٱلْجَنَّةِ وَنَجِّنِى مِن فِرْعَوْنَ وَعَمَلِهِۦ وَنَجِّنِى مِنَ ٱلْقَوْمِ ٱلظَّٰلِمِينَ',
    transliteration:
      'Rabbi-bni lī ʿindaka baytan fī-l-jannati wa najjinī min firʿawna wa ʿamalihi wa najjinī mina-l-qawmi-ẓ-ẓālimīn',
    translation:
      'My Lord, build for me a house near You in the Garden, save me from Pharaoh and what he does, and save me from the people who do wrong.',
    source: 'Quran 66:11',
  },
  {
    id: 'quran_71_28',
    category: 'quran',
    titleEn: 'Nuh\'s dua — forgiveness for the believers',
    arabic:
      'رَّبِّ ٱغْفِرْ لِى وَلِوَٰلِدَىَّ وَلِمَن دَخَلَ بَيْتِىَ مُؤْمِنًۭا وَلِلْمُؤْمِنِينَ وَٱلْمُؤْمِنَٰتِ وَلَا تَزِدِ ٱلظَّٰلِمِينَ إِلَّا تَبَارًۢا',
    transliteration:
      'Rabbi-ghfir lī wa li-wālidayya wa li-man dakhala baytiya muʾminan wa li-l-muʾminīna wa-l-muʾmināti wa lā tazidi-ẓ-ẓālimīna illā tabārā',
    translation:
      'My Lord, forgive me, my parents, whoever enters my house as a believer, and the believing men and women, and increase the wrongdoers in nothing but ruin.',
    source: 'Quran 71:28',
  },
];
