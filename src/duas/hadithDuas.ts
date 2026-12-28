/**
 * Duas quoted from the hadith collections (#179).
 *
 * Every Arabic text here is quoted from a hadith of the collections the
 * app carries, under the rule for duas (docs/hadith-policy.md, §5): it is in
 * al-Bukhārī or Muslim, or one of the graders the app cites calls it ṣaḥīḥ or
 * ḥasan. Where another of them calls it weak, the card's `source` says who.
 * Only the punctuation, the ٱ of the joined alif and the vowel that joins two
 * words are added, as in the cards that were here before; the letters are the
 * hadith's. `node scripts/hadith/check-duas.ts` holds each one to the collection
 * its `source` names, and to the rule.
 *
 * The English and the pronunciation are the app's own.
 */
import type { Dua } from './duas';

export const HADITH_DUAS: ReadonlyArray<Dua> = [
  {
    id: 'prayer_after_wudu',
    category: 'prayer',
    titleEn: 'After wudu',
    arabic:
      'أَشْهَدُ أَنْ لَا إِلَٰهَ إِلَّا ٱللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، وَأَشْهَدُ أَنَّ مُحَمَّدًا عَبْدُهُ وَرَسُولُهُ',
    transliteration:
      'Ashhadu an lā ilāha illa-llāhu waḥdahu lā sharīka lah, wa ashhadu anna Muḥammadan ʿabduhu wa rasūluh',
    translation:
      'I bear witness that there is no god but Allah alone, with no partner, and I bear witness that Muhammad is His servant and His messenger.',
    source: 'Sahih Muslim 234',
  },
  {
    id: 'prayer_after_wudu_full',
    category: 'prayer',
    titleEn: 'After wudu — make me one of those who repent',
    arabic:
      'أَشْهَدُ أَنْ لَا إِلَٰهَ إِلَّا ٱللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، وَأَشْهَدُ أَنَّ مُحَمَّدًا عَبْدُهُ وَرَسُولُهُ، ٱللَّهُمَّ ٱجْعَلْنِي مِنَ ٱلتَّوَّابِينَ، وَٱجْعَلْنِي مِنَ ٱلْمُتَطَهِّرِينَ',
    transliteration:
      'Ashhadu an lā ilāha illa-llāhu waḥdahu lā sharīka lah, wa ashhadu anna Muḥammadan ʿabduhu wa rasūluh, Allāhumma-jʿalnī mina-t-tawwābīn, wa-jʿalnī mina-l-mutaṭahhirīn',
    translation:
      'I bear witness that there is no god but Allah alone, with no partner, and I bear witness that Muhammad is His servant and His messenger. O Allah, make me one of those who turn back in repentance, and make me one of those who keep themselves pure.',
    source: 'Jami at-Tirmidhi 55 — Graded ṣaḥīḥ by al-Albani and Ahmad Shakir, weak by Zubair Ali Zai.',
  },
  {
    id: 'prayer_adhan_testimony',
    category: 'prayer',
    titleEn: 'On hearing the adhan\'s testimony',
    arabic:
      'أَشْهَدُ أَنْ لَا إِلَٰهَ إِلَّا ٱللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ وَأَنَّ مُحَمَّدًا عَبْدُهُ وَرَسُولُهُ، رَضِيتُ بِٱللَّهِ رَبًّا وَبِمُحَمَّدٍ رَسُولًا وَبِٱلْإِسْلَامِ دِينًا',
    transliteration:
      'Ashhadu an lā ilāha illa-llāhu waḥdahu lā sharīka lahu wa anna Muḥammadan ʿabduhu wa rasūluh, raḍītu billāhi rabban wa bi-Muḥammadin rasūlan wa bi-l-islāmi dīnā',
    translation:
      'I bear witness that there is no god but Allah alone, with no partner, and that Muhammad is His servant and His messenger. I am pleased with Allah as Lord, with Muhammad as messenger and with Islam as religion.',
    source: 'Sahih Muslim 386',
  },
  {
    id: 'prayer_adhan_maghrib',
    category: 'prayer',
    titleEn: 'At the adhan of Maghrib',
    arabic:
      'ٱللَّهُمَّ إِنَّ هَذَا إِقْبَالُ لَيْلِكَ وَإِدْبَارُ نَهَارِكَ وَأَصْوَاتُ دُعَاتِكَ، فَٱغْفِرْ لِي',
    transliteration:
      'Allāhumma inna hādhā iqbālu laylika wa idbāru nahārika wa aṣwātu duʿātik, fa-ghfir lī',
    translation:
      'O Allah, this is the coming of Your night, the going of Your day and the voices of those who call to You: so forgive me.',
    source: 'Sunan Abi Dawud 530 — Graded ḥasan by Zubair Ali Zai, weak by al-Albani and Muhyi al-Din Abd al-Hamid.',
  },
  {
    id: 'prayer_open_distance',
    category: 'prayer',
    titleEn: 'Opening the prayer — set me far from my sins',
    arabic:
      'ٱللَّهُمَّ بَاعِدْ بَيْنِي وَبَيْنَ خَطَايَايَ، كَمَا بَاعَدْتَ بَيْنَ ٱلْمَشْرِقِ وَٱلْمَغْرِبِ، ٱللَّهُمَّ نَقِّنِي مِنَ ٱلْخَطَايَا، كَمَا يُنَقَّى ٱلثَّوْبُ ٱلْأَبْيَضُ مِنَ ٱلدَّنَسِ، ٱللَّهُمَّ ٱغْسِلْ خَطَايَايَ بِٱلْمَاءِ وَٱلثَّلْجِ وَٱلْبَرَدِ',
    transliteration:
      'Allāhumma bāʿid baynī wa bayna khaṭāyāy, ka-mā bāʿadta bayna-l-mashriqi wa-l-maghrib, Allāhumma naqqinī mina-l-khaṭāyā, ka-mā yunaqqā-th-thawbu-l-abyaḍu mina-d-danas, Allāhumma-ghsil khaṭāyāya bi-l-māʾi wa-th-thalji wa-l-barad',
    translation:
      'O Allah, set me as far from my sins as You have set the east from the west. O Allah, clean me of sins as a white garment is cleaned of dirt. O Allah, wash away my sins with water, snow and hail.',
    source: 'Sahih al-Bukhari 744',
  },
  {
    id: 'prayer_open_glory',
    category: 'prayer',
    titleEn: 'Opening the prayer — glory and praise',
    arabic:
      'سُبْحَانَكَ ٱللَّهُمَّ وَبِحَمْدِكَ، تَبَارَكَ ٱسْمُكَ، وَتَعَالَى جَدُّكَ، وَلَا إِلَٰهَ غَيْرُكَ',
    transliteration:
      'Subḥānaka-llāhumma wa bi-ḥamdik, tabāraka-smuk, wa taʿālā jadduk, wa lā ilāha ghayruk',
    translation:
      'Glory be to You, O Allah, and praise. Blessed is Your name, exalted is Your majesty, and there is no god but You.',
    source: 'Sahih Muslim 399',
  },
  {
    id: 'prayer_open_face',
    category: 'prayer',
    titleEn: 'Opening the prayer — I have turned my face',
    arabic:
      'وَجَّهْتُ وَجْهِيَ لِلَّذِي فَطَرَ ٱلسَّمَاوَاتِ وَٱلْأَرْضَ حَنِيفًا وَمَا أَنَا مِنَ ٱلْمُشْرِكِينَ، إِنَّ صَلَاتِي وَنُسُكِي وَمَحْيَايَ وَمَمَاتِي لِلَّهِ رَبِّ ٱلْعَالَمِينَ لَا شَرِيكَ لَهُ وَبِذَلِكَ أُمِرْتُ وَأَنَا مِنَ ٱلْمُسْلِمِينَ، ٱللَّهُمَّ أَنْتَ ٱلْمَلِكُ، لَا إِلَٰهَ إِلَّا أَنْتَ، أَنْتَ رَبِّي وَأَنَا عَبْدُكَ، ظَلَمْتُ نَفْسِي وَٱعْتَرَفْتُ بِذَنْبِي، فَٱغْفِرْ لِي ذُنُوبِي جَمِيعًا، إِنَّهُ لَا يَغْفِرُ ٱلذُّنُوبَ إِلَّا أَنْتَ، وَٱهْدِنِي لِأَحْسَنِ ٱلْأَخْلَاقِ، لَا يَهْدِي لِأَحْسَنِهَا إِلَّا أَنْتَ، وَٱصْرِفْ عَنِّي سَيِّئَهَا، لَا يَصْرِفُ عَنِّي سَيِّئَهَا إِلَّا أَنْتَ، لَبَّيْكَ وَسَعْدَيْكَ، وَٱلْخَيْرُ كُلُّهُ فِي يَدَيْكَ، وَٱلشَّرُّ لَيْسَ إِلَيْكَ، أَنَا بِكَ وَإِلَيْكَ، تَبَارَكْتَ وَتَعَالَيْتَ، أَسْتَغْفِرُكَ وَأَتُوبُ إِلَيْكَ',
    transliteration:
      'Wajjahtu wajhiya li-lladhī faṭara-s-samāwāti wa-l-arḍa ḥanīfan wa mā anā mina-l-mushrikīn, inna ṣalātī wa nusukī wa maḥyāya wa mamātī lillāhi rabbi-l-ʿālamīna lā sharīka lahu wa bi-dhālika umirtu wa anā mina-l-muslimīn, Allāhumma anta-l-malik, lā ilāha illā ant, anta rabbī wa anā ʿabduk, ẓalamtu nafsī wa-ʿtaraftu bi-dhanbī, fa-ghfir lī dhunūbī jamīʿā, innahu lā yaghfiru-dh-dhunūba illā ant, wa-hdinī li-aḥsani-l-akhlāq, lā yahdī li-aḥsanihā illā ant, wa-ṣrif ʿannī sayyiʾahā, lā yaṣrifu ʿannī sayyiʾahā illā ant, labbayka wa saʿdayk, wa-l-khayru kulluhu fī yadayk, wa-sh-sharru laysa ilayk, anā bika wa ilayk, tabārakta wa taʿālayt, astaghfiruka wa atūbu ilayk',
    translation:
      'I have turned my face to the One who brought forth the heavens and the earth, inclining to the truth, and I am not of those who associate partners with Him. My prayer, my sacrifice, my life and my death are for Allah, Lord of the worlds, who has no partner; so I have been commanded, and I am of those who submit. O Allah, You are the King, there is no god but You. You are my Lord and I am Your servant. I have wronged myself and I own my sin, so forgive me all my sins; none forgives sins but You. Guide me to the best of character; none guides to the best of it but You. Turn its evil away from me; none turns it away but You. Here I am, at Your service. All good is in Your hands, and evil is not ascribed to You. I am through You and to You. Blessed are You and exalted. I ask Your forgiveness and I turn to You in repentance.',
    source: 'Sahih Muslim 771',
  },
  {
    id: 'prayer_open_greater',
    category: 'prayer',
    titleEn: 'Opening the prayer — Allah is greatest, greatly',
    arabic:
      'ٱللَّهُ أَكْبَرُ كَبِيرًا، وَٱلْحَمْدُ لِلَّهِ كَثِيرًا، وَسُبْحَانَ ٱللَّهِ بُكْرَةً وَأَصِيلًا',
    transliteration:
      'Allāhu akbaru kabīrā, wa-l-ḥamdu lillāhi kathīrā, wa subḥāna-llāhi bukratan wa aṣīlā',
    translation:
      'Allah is greatest, greatly; much praise is to Allah; and glory be to Allah, morning and evening.',
    source: 'Sahih Muslim 601',
  },
  {
    id: 'prayer_open_character',
    category: 'prayer',
    titleEn: 'Opening the prayer — guide me to the best character',
    arabic:
      'ٱللَّهُمَّ ٱهْدِنِي لِأَحْسَنِ ٱلْأَعْمَالِ وَأَحْسَنِ ٱلْأَخْلَاقِ، لَا يَهْدِي لِأَحْسَنِهَا إِلَّا أَنْتَ، وَقِنِي سَيِّئَ ٱلْأَعْمَالِ وَسَيِّئَ ٱلْأَخْلَاقِ، لَا يَقِي سَيِّئَهَا إِلَّا أَنْتَ',
    transliteration:
      'Allāhumma-hdinī li-aḥsani-l-aʿmāli wa aḥsani-l-akhlāq, lā yahdī li-aḥsanihā illā ant, wa qinī sayyiʾa-l-aʿmāli wa sayyiʾa-l-akhlāq, lā yaqī sayyiʾahā illā ant',
    translation:
      'O Allah, guide me to the best of deeds and the best of character; none guides to the best of them but You. And shield me from evil deeds and evil character; none shields from the evil of them but You.',
    source: 'Sunan an-Nasai 896',
  },
  {
    id: 'prayer_open_refuge',
    category: 'prayer',
    titleEn: 'Before reciting — refuge from Shaytan',
    arabic:
      'أَعُوذُ بِٱللَّهِ ٱلسَّمِيعِ ٱلْعَلِيمِ مِنَ ٱلشَّيْطَانِ ٱلرَّجِيمِ، مِنْ هَمْزِهِ وَنَفْخِهِ وَنَفْثِهِ',
    transliteration:
      'Aʿūdhu billāhi-s-samīʿi-l-ʿalīmi mina-sh-shayṭāni-r-rajīm, min hamzihi wa nafkhihi wa nafthih',
    translation:
      'I seek refuge in Allah, the All-Hearing, the All-Knowing, from Shaytan the outcast: from his goading, his puffing up and his whispering.',
    source: 'Sunan Abi Dawud 775',
  },
  {
    id: 'prayer_night_jibril',
    category: 'prayer',
    titleEn: 'Opening the night prayer — Lord of Jibril',
    arabic:
      'ٱللَّهُمَّ رَبَّ جَبْرَائِيلَ وَمِيكَائِيلَ وَإِسْرَافِيلَ، فَاطِرَ ٱلسَّمَاوَاتِ وَٱلْأَرْضِ، عَالِمَ ٱلْغَيْبِ وَٱلشَّهَادَةِ، أَنْتَ تَحْكُمُ بَيْنَ عِبَادِكَ فِيمَا كَانُوا فِيهِ يَخْتَلِفُونَ، ٱهْدِنِي لِمَا ٱخْتُلِفَ فِيهِ مِنَ ٱلْحَقِّ بِإِذْنِكَ، إِنَّكَ تَهْدِي مَنْ تَشَاءُ إِلَى صِرَاطٍ مُسْتَقِيمٍ',
    transliteration:
      'Allāhumma rabba Jabrāʾīla wa Mīkāʾīla wa Isrāfīl, fāṭira-s-samāwāti wa-l-arḍ, ʿālima-l-ghaybi wa-sh-shahādah, anta taḥkumu bayna ʿibādika fīmā kānū fīhi yakhtalifūn, ihdinī li-mā-khtulifa fīhi mina-l-ḥaqqi bi-idhnik, innaka tahdī man tashāʾu ilā ṣirāṭin mustaqīm',
    translation:
      'O Allah, Lord of Jibril, Mikail and Israfil, Originator of the heavens and the earth, Knower of the unseen and the seen: You judge between Your servants in what they differ over. Guide me, by Your leave, to the truth in what is differed over. You guide whom You will to a straight path.',
    source: 'Sahih Muslim 770',
  },
  {
    id: 'prayer_night_light',
    category: 'prayer',
    titleEn: 'On rising for the night prayer',
    arabic:
      'ٱللَّهُمَّ لَكَ ٱلْحَمْدُ أَنْتَ قَيِّمُ ٱلسَّمَوَاتِ وَٱلْأَرْضِ وَمَنْ فِيهِنَّ، وَلَكَ ٱلْحَمْدُ لَكَ مُلْكُ ٱلسَّمَوَاتِ وَٱلْأَرْضِ وَمَنْ فِيهِنَّ، وَلَكَ ٱلْحَمْدُ أَنْتَ نُورُ ٱلسَّمَوَاتِ وَٱلْأَرْضِ وَمَنْ فِيهِنَّ، وَلَكَ ٱلْحَمْدُ أَنْتَ مَلِكُ ٱلسَّمَوَاتِ وَٱلْأَرْضِ، وَلَكَ ٱلْحَمْدُ أَنْتَ ٱلْحَقُّ، وَوَعْدُكَ ٱلْحَقُّ، وَلِقَاؤُكَ حَقٌّ، وَقَوْلُكَ حَقٌّ، وَٱلْجَنَّةُ حَقٌّ، وَٱلنَّارُ حَقٌّ، وَٱلنَّبِيُّونَ حَقٌّ، وَمُحَمَّدٌ ﷺ حَقٌّ، وَٱلسَّاعَةُ حَقٌّ، ٱللَّهُمَّ لَكَ أَسْلَمْتُ وَبِكَ آمَنْتُ، وَعَلَيْكَ تَوَكَّلْتُ، وَإِلَيْكَ أَنَبْتُ، وَبِكَ خَاصَمْتُ، وَإِلَيْكَ حَاكَمْتُ، فَٱغْفِرْ لِي مَا قَدَّمْتُ وَمَا أَخَّرْتُ، وَمَا أَسْرَرْتُ وَمَا أَعْلَنْتُ، أَنْتَ ٱلْمُقَدِّمُ وَأَنْتَ ٱلْمُؤَخِّرُ، لَا إِلَٰهَ إِلَّا أَنْتَ',
    transliteration:
      'Allāhumma laka-l-ḥamdu anta qayyimu-s-samāwāti wa-l-arḍi wa man fīhinn, wa laka-l-ḥamdu laka mulku-s-samāwāti wa-l-arḍi wa man fīhinn, wa laka-l-ḥamdu anta nūru-s-samāwāti wa-l-arḍi wa man fīhinn, wa laka-l-ḥamdu anta maliku-s-samāwāti wa-l-arḍ, wa laka-l-ḥamdu anta-l-ḥaqq, wa waʿduka-l-ḥaqq, wa liqāʾuka ḥaqq, wa qawluka ḥaqq, wa-l-jannatu ḥaqq, wa-n-nāru ḥaqq, wa-n-nabiyyūna ḥaqq, wa Muḥammadun ﷺ ḥaqq, wa-s-sāʿatu ḥaqq, Allāhumma laka aslamtu wa bika āmant, wa ʿalayka tawakkalt, wa ilayka anabt, wa bika khāṣamt, wa ilayka ḥākamt, fa-ghfir lī mā qaddamtu wa mā akhkhart, wa mā asrartu wa mā aʿlant, anta-l-muqaddimu wa anta-l-muʾakhkhir, lā ilāha illā ant',
    translation:
      'O Allah, praise is Yours: You sustain the heavens and the earth and all who are in them. Praise is Yours: Yours is the dominion of the heavens and the earth and all who are in them. Praise is Yours: You are the light of the heavens and the earth and all who are in them. Praise is Yours: You are the King of the heavens and the earth. Praise is Yours: You are the Truth, Your promise is the truth, the meeting with You is true, Your word is true, the Garden is true, the Fire is true, the prophets are true, Muhammad ﷺ is true, and the Hour is true. O Allah, to You I have submitted, in You I believe, on You I rely, to You I turn; by You I contend and to You I bring my case. So forgive me what I have sent ahead and what I have left behind, what I have hidden and what I have shown. You bring forward and You hold back; there is no god but You.',
    source: 'Sahih al-Bukhari 1120',
  },
  {
    id: 'prayer_night_begin',
    category: 'prayer',
    titleEn: 'Beginning the night prayer — guide me and provide for me',
    arabic:
      'ٱللَّهُمَّ ٱغْفِرْ لِي وَٱهْدِنِي وَٱرْزُقْنِي وَعَافِنِي، أَعُوذُ بِٱللَّهِ مِنْ ضِيقِ ٱلْمَقَامِ يَوْمَ ٱلْقِيَامَةِ',
    transliteration:
      'Allāhumma-ghfir lī wa-hdinī wa-rzuqnī wa ʿāfinī, aʿūdhu billāhi min ḍīqi-l-maqāmi yawma-l-qiyāmah',
    translation:
      'O Allah, forgive me, guide me, provide for me and keep me well. I seek refuge in Allah from the narrow place on the Day of Resurrection.',
    source: 'Sunan an-Nasai 1617',
  },
  {
    id: 'prayer_ruku_azim',
    category: 'prayer',
    titleEn: 'Bowing — glory be to my Lord the Great',
    arabic:
      'سُبْحَانَ رَبِّيَ ٱلْعَظِيمِ',
    transliteration:
      'Subḥāna rabbiya-l-ʿaẓīm',
    translation:
      'Glory be to my Lord, the Great.',
    source: 'Sahih Muslim 772',
  },
  {
    id: 'prayer_ruku_forgive',
    category: 'prayer',
    titleEn: 'Bowing and prostrating — glory, praise, forgive me',
    arabic:
      'سُبْحَانَكَ ٱللَّهُمَّ رَبَّنَا وَبِحَمْدِكَ، ٱللَّهُمَّ ٱغْفِرْ لِي',
    transliteration:
      'Subḥānaka-llāhumma rabbanā wa bi-ḥamdik, Allāhumma-ghfir lī',
    translation:
      'Glory be to You, O Allah our Lord, and praise. O Allah, forgive me.',
    source: 'Sahih al-Bukhari 794',
  },
  {
    id: 'prayer_ruku_holy',
    category: 'prayer',
    titleEn: 'Bowing and prostrating — Lord of the angels',
    arabic:
      'سُبُّوحٌ قُدُّوسٌ رَبُّ ٱلْمَلَائِكَةِ وَٱلرُّوحِ',
    transliteration:
      'Subbūḥun quddūsun rabbu-l-malāʾikati wa-r-rūḥ',
    translation:
      'Glorified, Holy, Lord of the angels and the Spirit.',
    source: 'Sahih Muslim 487',
  },
  {
    id: 'prayer_sujud_praise',
    category: 'prayer',
    titleEn: 'Bowing or prostrating — glory and praise',
    arabic:
      'سُبْحَانَكَ وَبِحَمْدِكَ، لَا إِلَٰهَ إِلَّا أَنْتَ',
    transliteration:
      'Subḥānaka wa bi-ḥamdik, lā ilāha illā ant',
    translation:
      'Glory be to You, and praise; there is no god but You.',
    source: 'Sahih Muslim 485',
  },
  {
    id: 'prayer_ruku_bowed',
    category: 'prayer',
    titleEn: 'Bowing — to You I have bowed',
    arabic:
      'ٱللَّهُمَّ لَكَ رَكَعْتُ وَبِكَ آمَنْتُ وَلَكَ أَسْلَمْتُ، خَشَعَ لَكَ سَمْعِي وَبَصَرِي وَمُخِّي وَعَظْمِي وَعَصَبِي',
    transliteration:
      'Allāhumma laka rakaʿtu wa bika āmantu wa laka aslamt, khashaʿa laka samʿī wa baṣarī wa mukhkhī wa ʿaẓmī wa ʿaṣabī',
    translation:
      'O Allah, to You I have bowed, in You I believe and to You I have submitted. My hearing, my sight, my marrow, my bones and my sinews are humbled before You.',
    source: 'Sahih Muslim 771',
  },
  {
    id: 'prayer_rise_praise',
    category: 'prayer',
    titleEn: 'Rising from bowing — much, good, blessed praise',
    arabic:
      'رَبَّنَا وَلَكَ ٱلْحَمْدُ، حَمْدًا كَثِيرًا طَيِّبًا مُبَارَكًا فِيهِ',
    transliteration:
      'Rabbanā wa laka-l-ḥamd, ḥamdan kathīran ṭayyiban mubārakan fīh',
    translation:
      'Our Lord, and praise is Yours: much praise, good and blessed.',
    source: 'Sahih al-Bukhari 799',
  },
  {
    id: 'prayer_rise_fill',
    category: 'prayer',
    titleEn: 'Rising from bowing — praise that fills the heavens',
    arabic:
      'رَبَّنَا لَكَ ٱلْحَمْدُ، مِلْءُ ٱلسَّمَاوَاتِ وَٱلْأَرْضِ وَمِلْءُ مَا شِئْتَ مِنْ شَيْءٍ بَعْدُ، أَهْلَ ٱلثَّنَاءِ وَٱلْمَجْدِ، أَحَقُّ مَا قَالَ ٱلْعَبْدُ، وَكُلُّنَا لَكَ عَبْدٌ، ٱللَّهُمَّ لَا مَانِعَ لِمَا أَعْطَيْتَ، وَلَا مُعْطِيَ لِمَا مَنَعْتَ، وَلَا يَنْفَعُ ذَا ٱلْجَدِّ مِنْكَ ٱلْجَدُّ',
    transliteration:
      'Rabbanā laka-l-ḥamd, milʾu-s-samāwāti wa-l-arḍi wa milʾu mā shiʾta min shayʾin baʿd, ahla-th-thanāʾi wa-l-majd, aḥaqqu mā qāla-l-ʿabd, wa kullunā laka ʿabd, Allāhumma lā māniʿa li-mā aʿṭayt, wa lā muʿṭiya li-mā manaʿt, wa lā yanfaʿu dhā-l-jaddi minka-l-jadd',
    translation:
      'Our Lord, praise is Yours, filling the heavens and the earth and filling whatever else You will. You are worthy of praise and glory. It is the truest thing a servant can say, and we are all Your servants: O Allah, none can withhold what You give, none can give what You withhold, and the wealth of the wealthy is of no avail to him against You.',
    source: 'Sahih Muslim 477',
  },
  {
    id: 'prayer_rise_purify',
    category: 'prayer',
    titleEn: 'Rising from bowing — purify me',
    arabic:
      'ٱللَّهُمَّ لَكَ ٱلْحَمْدُ مِلْءُ ٱلسَّمَاءِ، وَمِلْءُ ٱلْأَرْضِ، وَمِلْءُ مَا شِئْتَ مِنْ شَيْءٍ بَعْدُ، ٱللَّهُمَّ طَهِّرْنِي بِٱلثَّلْجِ وَٱلْبَرَدِ وَٱلْمَاءِ ٱلْبَارِدِ، ٱللَّهُمَّ طَهِّرْنِي مِنَ ٱلذُّنُوبِ وَٱلْخَطَايَا، كَمَا يُنَقَّى ٱلثَّوْبُ ٱلْأَبْيَضُ مِنَ ٱلْوَسَخِ',
    transliteration:
      'Allāhumma laka-l-ḥamdu milʾu-s-samāʾ, wa milʾu-l-arḍ, wa milʾu mā shiʾta min shayʾin baʿd, Allāhumma ṭahhirnī bi-th-thalji wa-l-baradi wa-l-māʾi-l-bārid, Allāhumma ṭahhirnī mina-dh-dhunūbi wa-l-khaṭāyā, ka-mā yunaqqā-th-thawbu-l-abyaḍu mina-l-wasakh',
    translation:
      'O Allah, to You belongs praise that fills the heaven, fills the earth and fills whatever else You will. O Allah, purify me with snow, hail and cold water. O Allah, purify me of sins and wrongs as a white garment is cleaned of dirt.',
    source: 'Sahih Muslim 476',
  },
  {
    id: 'prayer_sujud_ala',
    category: 'prayer',
    titleEn: 'Prostrating — glory be to my Lord the Most High',
    arabic:
      'سُبْحَانَ رَبِّيَ ٱلْأَعْلَى',
    transliteration:
      'Subḥāna rabbiya-l-aʿlā',
    translation:
      'Glory be to my Lord, the Most High.',
    source: 'Sahih Muslim 772',
  },
  {
    id: 'prayer_sujud_prostrated',
    category: 'prayer',
    titleEn: 'Prostrating — to You I have prostrated',
    arabic:
      'ٱللَّهُمَّ لَكَ سَجَدْتُ وَبِكَ آمَنْتُ وَلَكَ أَسْلَمْتُ، سَجَدَ وَجْهِي لِلَّذِي خَلَقَهُ وَصَوَّرَهُ وَشَقَّ سَمْعَهُ وَبَصَرَهُ، تَبَارَكَ ٱللَّهُ أَحْسَنُ ٱلْخَالِقِينَ',
    transliteration:
      'Allāhumma laka sajadtu wa bika āmantu wa laka aslamt, sajada wajhī li-lladhī khalaqahu wa ṣawwarahu wa shaqqa samʿahu wa baṣarah, tabāraka-llāhu aḥsanu-l-khāliqīn',
    translation:
      'O Allah, to You I have prostrated, in You I believe and to You I have submitted. My face has prostrated to the One who created it, shaped it and opened its hearing and its sight. Blessed is Allah, the best of creators.',
    source: 'Sahih Muslim 771',
  },
  {
    id: 'prayer_sujud_all_sins',
    category: 'prayer',
    titleEn: 'Prostrating — forgive me all my sins',
    arabic:
      'ٱللَّهُمَّ ٱغْفِرْ لِي ذَنْبِي كُلَّهُ، دِقَّهُ وَجِلَّهُ، وَأَوَّلَهُ وَآخِرَهُ، وَعَلَانِيَتَهُ وَسِرَّهُ',
    transliteration:
      'Allāhumma-ghfir lī dhanbī kullah, diqqahu wa jillah, wa awwalahu wa ākhirah, wa ʿalāniyatahu wa sirrah',
    translation:
      'O Allah, forgive me all my sins: the small and the great, the first and the last, the open and the hidden.',
    source: 'Sahih Muslim 483',
  },
  {
    id: 'prayer_sujud_hidden_open',
    category: 'prayer',
    titleEn: 'Prostrating — what I hid and what I showed',
    arabic:
      'رَبِّ ٱغْفِرْ لِي مَا أَسْرَرْتُ وَمَا أَعْلَنْتُ',
    transliteration:
      'Rabbi-ghfir lī mā asrartu wa mā aʿlant',
    translation:
      'My Lord, forgive me what I have done in secret and what I have done openly.',
    source: 'Sunan an-Nasai 1125',
  },
  {
    id: 'prayer_sujud_refuge',
    category: 'prayer',
    titleEn: 'Prostrating — refuge in Your pleasure',
    arabic:
      'ٱللَّهُمَّ أَعُوذُ بِرِضَاكَ مِنْ سَخَطِكَ، وَبِمُعَافَاتِكَ مِنْ عُقُوبَتِكَ، وَأَعُوذُ بِكَ مِنْكَ، لَا أُحْصِي ثَنَاءً عَلَيْكَ، أَنْتَ كَمَا أَثْنَيْتَ عَلَى نَفْسِكَ',
    transliteration:
      'Allāhumma aʿūdhu bi-riḍāka min sakhaṭik, wa bi-muʿāfātika min ʿuqūbatik, wa aʿūdhu bika mink, lā uḥṣī thanāʾan ʿalayk, anta ka-mā athnayta ʿalā nafsik',
    translation:
      'O Allah, I seek refuge in Your pleasure from Your anger, and in Your pardon from Your punishment, and I seek refuge in You from You. I cannot count the praise due to You; You are as You have praised Yourself.',
    source: 'Sahih Muslim 486',
  },
  {
    id: 'prayer_sujud_dominion',
    category: 'prayer',
    titleEn: 'Bowing and prostrating in the night prayer',
    arabic:
      'سُبْحَانَ ذِي ٱلْجَبَرُوتِ وَٱلْمَلَكُوتِ وَٱلْكِبْرِيَاءِ وَٱلْعَظَمَةِ',
    transliteration:
      'Subḥāna dhī-l-jabarūti wa-l-malakūti wa-l-kibriyāʾi wa-l-ʿaẓamah',
    translation:
      'Glory be to the Owner of might, dominion, majesty and greatness.',
    source: 'Sunan Abi Dawud 873',
  },
  {
    id: 'prayer_sujud_recitation',
    category: 'prayer',
    titleEn: 'The prostration of recitation',
    arabic:
      'سَجَدَ وَجْهِي لِلَّذِي خَلَقَهُ، وَشَقَّ سَمْعَهُ وَبَصَرَهُ بِحَوْلِهِ وَقُوَّتِهِ',
    transliteration:
      'Sajada wajhī li-lladhī khalaqah, wa shaqqa samʿahu wa baṣarahu bi-ḥawlihi wa quwwatih',
    translation:
      'My face has prostrated to the One who created it and opened its hearing and its sight by His might and His power.',
    source: 'Jami at-Tirmidhi 580 — Graded ṣaḥīḥ by al-Albani and Ahmad Shakir, weak by Zubair Ali Zai.',
  },
  {
    id: 'prayer_sujud_recitation_reward',
    category: 'prayer',
    titleEn: 'The prostration of recitation — write me a reward',
    arabic:
      'ٱللَّهُمَّ ٱكْتُبْ لِي بِهَا عِنْدَكَ أَجْرًا، وَضَعْ عَنِّي بِهَا وِزْرًا، وَٱجْعَلْهَا لِي عِنْدَكَ ذُخْرًا، وَتَقَبَّلْهَا مِنِّي، كَمَا تَقَبَّلْتَهَا مِنْ عَبْدِكَ دَاوُدَ',
    transliteration:
      'Allāhumma-ktub lī bi-hā ʿindaka ajrā, wa ḍaʿ ʿannī bi-hā wizrā, wa-jʿalhā lī ʿindaka dhukhrā, wa taqabbalhā minnī, ka-mā taqabbaltahā min ʿabdika Dāwud',
    translation:
      'O Allah, write down for me a reward with You for it, take a burden off me by it, make it a treasure for me with You, and accept it from me as You accepted it from Your servant Dawud.',
    source: 'Jami at-Tirmidhi 579',
  },
  {
    id: 'prayer_between',
    category: 'prayer',
    titleEn: 'Between the two prostrations',
    arabic:
      'رَبِّ ٱغْفِرْ لِي، رَبِّ ٱغْفِرْ لِي',
    transliteration:
      'Rabbi-ghfir lī, rabbi-ghfir lī',
    translation:
      'My Lord, forgive me. My Lord, forgive me.',
    source: 'Sunan Ibn Majah 897',
  },
  {
    id: 'prayer_between_mercy',
    category: 'prayer',
    titleEn: 'Between the two prostrations — have mercy on me',
    arabic:
      'ٱللَّهُمَّ ٱغْفِرْ لِي وَٱرْحَمْنِي وَعَافِنِي وَٱهْدِنِي وَٱرْزُقْنِي',
    transliteration:
      'Allāhumma-ghfir lī wa-rḥamnī wa ʿāfinī wa-hdinī wa-rzuqnī',
    translation:
      'O Allah, forgive me, have mercy on me, keep me well, guide me and provide for me.',
    source: 'Sunan Abi Dawud 850 — Graded ḥasan by al-Albani and two others, weak by Zubair Ali Zai.',
  },
  {
    id: 'prayer_tashahhud',
    category: 'prayer',
    titleEn: 'The tashahhud',
    arabic:
      'ٱلتَّحِيَّاتُ لِلَّهِ، وَٱلصَّلَوَاتُ وَٱلطَّيِّبَاتُ، ٱلسَّلَامُ عَلَيْكَ أَيُّهَا ٱلنَّبِيُّ وَرَحْمَةُ ٱللَّهِ وَبَرَكَاتُهُ، ٱلسَّلَامُ عَلَيْنَا وَعَلَى عِبَادِ ٱللَّهِ ٱلصَّالِحِينَ، أَشْهَدُ أَنْ لَا إِلَٰهَ إِلَّا ٱللَّهُ، وَأَشْهَدُ أَنَّ مُحَمَّدًا عَبْدُهُ وَرَسُولُهُ',
    transliteration:
      'At-taḥiyyātu lillāh, wa-ṣ-ṣalawātu wa-ṭ-ṭayyibāt, as-salāmu ʿalayka ayyuhā-n-nabiyyu wa raḥmatu-llāhi wa barakātuh, as-salāmu ʿalaynā wa ʿalā ʿibādi-llāhi-ṣ-ṣāliḥīn, ashhadu an lā ilāha illa-llāh, wa ashhadu anna Muḥammadan ʿabduhu wa rasūluh',
    translation:
      'Greetings are for Allah, and prayers and all that is good. Peace be upon you, O Prophet, and the mercy of Allah and His blessings. Peace be upon us and upon the righteous servants of Allah. I bear witness that there is no god but Allah, and I bear witness that Muhammad is His servant and His messenger.',
    source: 'Sahih al-Bukhari 1202',
  },
  {
    id: 'prayer_salawat',
    category: 'prayer',
    titleEn: 'Blessings upon the Prophet ﷺ',
    arabic:
      'ٱللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ وَعَلَى آلِ مُحَمَّدٍ، كَمَا صَلَّيْتَ عَلَى إِبْرَاهِيمَ وَعَلَى آلِ إِبْرَاهِيمَ، إِنَّكَ حَمِيدٌ مَجِيدٌ، ٱللَّهُمَّ بَارِكْ عَلَى مُحَمَّدٍ وَعَلَى آلِ مُحَمَّدٍ، كَمَا بَارَكْتَ عَلَى إِبْرَاهِيمَ وَعَلَى آلِ إِبْرَاهِيمَ، إِنَّكَ حَمِيدٌ مَجِيدٌ',
    transliteration:
      'Allāhumma ṣalli ʿalā Muḥammadin wa ʿalā āli Muḥammad, ka-mā ṣallayta ʿalā Ibrāhīma wa ʿalā āli Ibrāhīm, innaka ḥamīdun majīd, Allāhumma bārik ʿalā Muḥammadin wa ʿalā āli Muḥammad, ka-mā bārakta ʿalā Ibrāhīma wa ʿalā āli Ibrāhīm, innaka ḥamīdun majīd',
    translation:
      'O Allah, send Your blessings upon Muhammad and the family of Muhammad, as You sent Your blessings upon Ibrahim and the family of Ibrahim; You are worthy of praise, full of glory. O Allah, bless Muhammad and the family of Muhammad, as You blessed Ibrahim and the family of Ibrahim; You are worthy of praise, full of glory.',
    source: 'Sahih al-Bukhari 3370',
  },
  {
    id: 'prayer_salawat_wives',
    category: 'prayer',
    titleEn: 'Blessings upon the Prophet ﷺ, his wives and his descendants',
    arabic:
      'ٱللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ وَأَزْوَاجِهِ وَذُرِّيَّتِهِ، كَمَا صَلَّيْتَ عَلَى آلِ إِبْرَاهِيمَ، وَبَارِكْ عَلَى مُحَمَّدٍ وَأَزْوَاجِهِ وَذُرِّيَّتِهِ، كَمَا بَارَكْتَ عَلَى آلِ إِبْرَاهِيمَ، إِنَّكَ حَمِيدٌ مَجِيدٌ',
    transliteration:
      'Allāhumma ṣalli ʿalā Muḥammadin wa azwājihi wa dhurriyyatih, ka-mā ṣallayta ʿalā āli Ibrāhīm, wa bārik ʿalā Muḥammadin wa azwājihi wa dhurriyyatih, ka-mā bārakta ʿalā āli Ibrāhīm, innaka ḥamīdun majīd',
    translation:
      'O Allah, send blessings upon Muhammad, his wives and his descendants, as You sent blessings upon the family of Ibrahim; and bless Muhammad, his wives and his descendants, as You blessed the family of Ibrahim. You are worthy of all praise, full of glory.',
    source: 'Sahih al-Bukhari 3369',
  },
  {
    id: 'prayer_end_four',
    category: 'prayer',
    titleEn: 'Before the salam — refuge from four things',
    arabic:
      'ٱللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنْ عَذَابِ جَهَنَّمَ، وَمِنْ عَذَابِ ٱلْقَبْرِ، وَمِنْ فِتْنَةِ ٱلْمَحْيَا وَٱلْمَمَاتِ، وَمِنْ شَرِّ فِتْنَةِ ٱلْمَسِيحِ ٱلدَّجَّالِ',
    transliteration:
      'Allāhumma innī aʿūdhu bika min ʿadhābi jahannam, wa min ʿadhābi-l-qabr, wa min fitnati-l-maḥyā wa-l-mamāt, wa min sharri fitnati-l-masīḥi-d-dajjāl',
    translation:
      'O Allah, I seek refuge in You from the punishment of Hell, from the punishment of the grave, from the trial of life and death, and from the evil of the trial of the False Messiah.',
    source: 'Sahih Muslim 588',
  },
  {
    id: 'prayer_end_sin_debt',
    category: 'prayer',
    titleEn: 'Before the salam — refuge from sin and debt',
    arabic:
      'ٱللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنْ عَذَابِ ٱلْقَبْرِ، وَأَعُوذُ بِكَ مِنْ فِتْنَةِ ٱلْمَسِيحِ ٱلدَّجَّالِ، وَأَعُوذُ بِكَ مِنْ فِتْنَةِ ٱلْمَحْيَا وَفِتْنَةِ ٱلْمَمَاتِ، ٱللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ ٱلْمَأْثَمِ وَٱلْمَغْرَمِ',
    transliteration:
      'Allāhumma innī aʿūdhu bika min ʿadhābi-l-qabr, wa aʿūdhu bika min fitnati-l-masīḥi-d-dajjāl, wa aʿūdhu bika min fitnati-l-maḥyā wa fitnati-l-mamāt, Allāhumma innī aʿūdhu bika mina-l-maʾthami wa-l-maghram',
    translation:
      'O Allah, I seek refuge in You from the punishment of the grave, I seek refuge in You from the trial of the False Messiah, and I seek refuge in You from the trial of life and the trial of death. O Allah, I seek refuge in You from sin and from debt.',
    source: 'Sahih al-Bukhari 832',
  },
  {
    id: 'prayer_end_wronged',
    category: 'prayer',
    titleEn: 'Before the salam — I have wronged myself',
    arabic:
      'ٱللَّهُمَّ إِنِّي ظَلَمْتُ نَفْسِي ظُلْمًا كَثِيرًا وَلَا يَغْفِرُ ٱلذُّنُوبَ إِلَّا أَنْتَ، فَٱغْفِرْ لِي مَغْفِرَةً مِنْ عِنْدِكَ وَٱرْحَمْنِي، إِنَّكَ أَنْتَ ٱلْغَفُورُ ٱلرَّحِيمُ',
    transliteration:
      'Allāhumma innī ẓalamtu nafsī ẓulman kathīran wa lā yaghfiru-dh-dhunūba illā ant, fa-ghfir lī maghfiratan min ʿindika wa-rḥamnī, innaka anta-l-ghafūru-r-raḥīm',
    translation:
      'O Allah, I have greatly wronged myself, and none forgives sins but You. So grant me forgiveness from You and have mercy on me. You are the Forgiving, the Merciful.',
    source: 'Sahih al-Bukhari 834 — The Prophet ﷺ taught it to Abu Bakr.',
  },
  {
    id: 'prayer_end_before_after',
    category: 'prayer',
    titleEn: 'Before the salam — what I sent ahead and left behind',
    arabic:
      'ٱللَّهُمَّ ٱغْفِرْ لِي مَا قَدَّمْتُ وَمَا أَخَّرْتُ، وَمَا أَسْرَرْتُ وَمَا أَعْلَنْتُ، وَمَا أَسْرَفْتُ وَمَا أَنْتَ أَعْلَمُ بِهِ مِنِّي، أَنْتَ ٱلْمُقَدِّمُ وَأَنْتَ ٱلْمُؤَخِّرُ، لَا إِلَٰهَ إِلَّا أَنْتَ',
    transliteration:
      'Allāhumma-ghfir lī mā qaddamtu wa mā akhkhart, wa mā asrartu wa mā aʿlant, wa mā asraftu wa mā anta aʿlamu bihi minnī, anta-l-muqaddimu wa anta-l-muʾakhkhir, lā ilāha illā ant',
    translation:
      'O Allah, forgive me what I have sent ahead and what I have left behind, what I have hidden and what I have shown, what I have done in excess and what You know better than I. You bring forward and You hold back; there is no god but You.',
    source: 'Sahih Muslim 771',
  },
  {
    id: 'prayer_end_unseen',
    category: 'prayer',
    titleEn: 'In the prayer — by Your knowledge of the unseen',
    arabic:
      'ٱللَّهُمَّ بِعِلْمِكَ ٱلْغَيْبَ وَقُدْرَتِكَ عَلَى ٱلْخَلْقِ، أَحْيِنِي مَا عَلِمْتَ ٱلْحَيَاةَ خَيْرًا لِي، وَتَوَفَّنِي إِذَا عَلِمْتَ ٱلْوَفَاةَ خَيْرًا لِي، وَأَسْأَلُكَ خَشْيَتَكَ فِي ٱلْغَيْبِ وَٱلشَّهَادَةِ وَكَلِمَةَ ٱلْإِخْلَاصِ فِي ٱلرِّضَا وَٱلْغَضَبِ، وَأَسْأَلُكَ نَعِيمًا لَا يَنْفَدُ وَقُرَّةَ عَيْنٍ لَا تَنْقَطِعُ، وَأَسْأَلُكَ ٱلرِّضَاءَ بِٱلْقَضَاءِ وَبَرْدَ ٱلْعَيْشِ بَعْدَ ٱلْمَوْتِ وَلَذَّةَ ٱلنَّظَرِ إِلَى وَجْهِكَ وَٱلشَّوْقَ إِلَى لِقَائِكَ، وَأَعُوذُ بِكَ مِنْ ضَرَّاءَ مُضِرَّةٍ وَفِتْنَةٍ مُضِلَّةٍ، ٱللَّهُمَّ زَيِّنَّا بِزِينَةِ ٱلْإِيمَانِ، وَٱجْعَلْنَا هُدَاةً مُهْتَدِينَ',
    transliteration:
      'Allāhumma bi-ʿilmika-l-ghayba wa qudratika ʿalā-l-khalq, aḥyinī mā ʿalimta-l-ḥayāta khayran lī, wa tawaffanī idhā ʿalimta-l-wafāta khayran lī, wa asʾaluka khashyataka fī-l-ghaybi wa-sh-shahādati wa kalimata-l-ikhlāṣi fī-r-riḍā wa-l-ghaḍab, wa asʾaluka naʿīman lā yanfadu wa qurrata ʿaynin lā tanqaṭiʿ, wa asʾaluka-r-riḍāʾa bi-l-qaḍāʾi wa barda-l-ʿayshi baʿda-l-mawti wa ladhdhata-n-naẓari ilā wajhika wa-sh-shawqa ilā liqāʾik, wa aʿūdhu bika min ḍarrāʾa muḍirratin wa fitnatin muḍillah, Allāhumma zayyinnā bi-zīnati-l-īmān, wa-jʿalnā hudātan muhtadīn',
    translation:
      'O Allah, by Your knowledge of the unseen and Your power over creation, keep me alive as long as You know life to be good for me, and take me when You know death to be good for me. I ask You for fear of You in secret and in the open, for a sincere word in contentment and in anger, for a delight that does not run out and a joy that does not end. I ask You for contentment with what is decreed, for ease of life after death, for the sweetness of looking upon Your face and the longing to meet You. I seek refuge in You from a harm that ruins and a trial that leads astray. O Allah, adorn us with the beauty of faith and make us guides who are rightly guided.',
    source: 'Sunan an-Nasai 1306',
  },
  {
    id: 'prayer_end_firmness',
    category: 'prayer',
    titleEn: 'In the prayer — firmness and a sound heart',
    arabic:
      'ٱللَّهُمَّ إِنِّي أَسْأَلُكَ ٱلثَّبَاتَ فِي ٱلْأَمْرِ، وَٱلْعَزِيمَةَ عَلَى ٱلرُّشْدِ، وَأَسْأَلُكَ شُكْرَ نِعْمَتِكَ وَحُسْنَ عِبَادَتِكَ، وَأَسْأَلُكَ قَلْبًا سَلِيمًا وَلِسَانًا صَادِقًا، وَأَسْأَلُكَ مِنْ خَيْرِ مَا تَعْلَمُ، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا تَعْلَمُ، وَأَسْتَغْفِرُكَ لِمَا تَعْلَمُ',
    transliteration:
      'Allāhumma innī asʾaluka-th-thabāta fī-l-amr, wa-l-ʿazīmata ʿalā-r-rushd, wa asʾaluka shukra niʿmatika wa ḥusna ʿibādatik, wa asʾaluka qalban salīman wa lisānan ṣādiqā, wa asʾaluka min khayri mā taʿlam, wa aʿūdhu bika min sharri mā taʿlam, wa astaghfiruka li-mā taʿlam',
    translation:
      'O Allah, I ask You for firmness in the matter and resolve upon right conduct. I ask You to make me thankful for Your favour and to let me worship You well. I ask You for a sound heart and a truthful tongue. I ask You for the good of what You know, I seek refuge in You from the evil of what You know, and I ask Your forgiveness for what You know.',
    source: 'Sunan an-Nasai 1304 — Graded ḥasan by Zubair Ali Zai, weak by al-Albani and Abd al-Fattah Abu Ghuddah.',
  },
  {
    id: 'prayer_end_one',
    category: 'prayer',
    titleEn: 'Before the salam — the One, the Eternal',
    arabic:
      'ٱللَّهُمَّ إِنِّي أَسْأَلُكَ يَا ٱللَّهُ بِأَنَّكَ ٱلْوَاحِدُ ٱلْأَحَدُ ٱلصَّمَدُ ٱلَّذِي لَمْ يَلِدْ وَلَمْ يُولَدْ وَلَمْ يَكُنْ لَهُ كُفُوًا أَحَدٌ أَنْ تَغْفِرَ لِي ذُنُوبِي، إِنَّكَ أَنْتَ ٱلْغَفُورُ ٱلرَّحِيمُ',
    transliteration:
      'Allāhumma innī asʾaluka yā Allāhu bi-annaka-l-wāḥidu-l-aḥadu-ṣ-ṣamadu-lladhī lam yalid wa lam yūlad wa lam yakun lahu kufuwan aḥadun an taghfira lī dhunūbī, innaka anta-l-ghafūru-r-raḥīm',
    translation:
      'O Allah, I ask You, O Allah, for You are the One, the Only, the Eternal, who did not beget and was not begotten and to whom none is equal, to forgive me my sins. You are the Forgiving, the Merciful.',
    source: 'Sunan an-Nasai 1301',
  },
  {
    id: 'prayer_end_garden',
    category: 'prayer',
    titleEn: 'Before the salam — the Garden, and refuge from the Fire',
    arabic:
      'ٱللَّهُمَّ إِنِّي أَسْأَلُكَ ٱلْجَنَّةَ، وَأَعُوذُ بِكَ مِنَ ٱلنَّارِ',
    transliteration:
      'Allāhumma innī asʾaluka-l-jannah, wa aʿūdhu bika mina-n-nār',
    translation:
      'O Allah, I ask You for the Garden, and I seek refuge in You from the Fire.',
    source: 'Sunan Abi Dawud 792 — Graded ṣaḥīḥ by al-Albani and two others, weak by Zubair Ali Zai.',
  },
  {
    id: 'prayer_qunut',
    category: 'prayer',
    titleEn: 'Qunut in the witr',
    arabic:
      'ٱللَّهُمَّ ٱهْدِنِي فِيمَنْ هَدَيْتَ، وَعَافِنِي فِيمَنْ عَافَيْتَ، وَتَوَلَّنِي فِيمَنْ تَوَلَّيْتَ، وَبَارِكْ لِي فِيمَا أَعْطَيْتَ، وَقِنِي شَرَّ مَا قَضَيْتَ، إِنَّكَ تَقْضِي وَلَا يُقْضَى عَلَيْكَ، وَإِنَّهُ لَا يَذِلُّ مَنْ وَالَيْتَ، وَلَا يَعِزُّ مَنْ عَادَيْتَ، تَبَارَكْتَ رَبَّنَا وَتَعَالَيْتَ',
    transliteration:
      'Allāhumma-hdinī fīman hadayt, wa ʿāfinī fīman ʿāfayt, wa tawallanī fīman tawallayt, wa bārik lī fīmā aʿṭayt, wa qinī sharra mā qaḍayt, innaka taqḍī wa lā yuqḍā ʿalayk, wa innahu lā yadhillu man wālayt, wa lā yaʿizzu man ʿādayt, tabārakta rabbanā wa taʿālayt',
    translation:
      'O Allah, guide me among those You have guided, grant me well-being among those You have granted it, take me into Your care among those You care for, bless me in what You have given, and shield me from the evil of what You have decreed. You decree, and none decrees over You. No one You befriend is humbled, and no one You oppose is honoured. Blessed are You, our Lord, and exalted.',
    source: 'Sunan Abi Dawud 1425',
  },
  {
    id: 'prayer_after_witr',
    category: 'prayer',
    titleEn: 'After the witr',
    arabic:
      'سُبْحَانَ ٱلْمَلِكِ ٱلْقُدُّوسِ',
    transliteration:
      'Subḥāna-l-maliki-l-quddūs',
    translation:
      'Glory be to the King, the Most Holy.',
    source: 'Sunan an-Nasai 1729',
    repeat: 3,
  },
  {
    id: 'afterPrayer_none_withholds',
    category: 'afterPrayer',
    titleEn: 'None can withhold what You give',
    arabic:
      'لَا إِلَٰهَ إِلَّا ٱللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ ٱلْمُلْكُ وَلَهُ ٱلْحَمْدُ، وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، ٱللَّهُمَّ لَا مَانِعَ لِمَا أَعْطَيْتَ، وَلَا مُعْطِيَ لِمَا مَنَعْتَ، وَلَا يَنْفَعُ ذَا ٱلْجَدِّ مِنْكَ ٱلْجَدُّ',
    transliteration:
      'Lā ilāha illa-llāhu waḥdahu lā sharīka lah, lahu-l-mulku wa lahu-l-ḥamd, wa huwa ʿalā kulli shayʾin qadīr, Allāhumma lā māniʿa li-mā aʿṭayt, wa lā muʿṭiya li-mā manaʿt, wa lā yanfaʿu dhā-l-jaddi minka-l-jadd',
    translation:
      'There is no god but Allah alone, with no partner. His is the dominion and His is the praise, and He is able to do all things. O Allah, none can withhold what You give, none can give what You withhold, and the wealth of the wealthy is of no avail to him against You.',
    source: 'Sahih al-Bukhari 844',
  },
  {
    id: 'afterPrayer_sincere',
    category: 'afterPrayer',
    titleEn: 'Sincere to Him in religion',
    arabic:
      'لَا إِلَٰهَ إِلَّا ٱللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ ٱلْمُلْكُ وَلَهُ ٱلْحَمْدُ، وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِٱللَّهِ، لَا إِلَٰهَ إِلَّا ٱللَّهُ، وَلَا نَعْبُدُ إِلَّا إِيَّاهُ، لَهُ ٱلنِّعْمَةُ وَلَهُ ٱلْفَضْلُ وَلَهُ ٱلثَّنَاءُ ٱلْحَسَنُ، لَا إِلَٰهَ إِلَّا ٱللَّهُ، مُخْلِصِينَ لَهُ ٱلدِّينَ وَلَوْ كَرِهَ ٱلْكَافِرُونَ',
    transliteration:
      'Lā ilāha illa-llāhu waḥdahu lā sharīka lah, lahu-l-mulku wa lahu-l-ḥamd, wa huwa ʿalā kulli shayʾin qadīr, lā ḥawla wa lā quwwata illā billāh, lā ilāha illa-llāh, wa lā naʿbudu illā iyyāh, lahu-n-niʿmatu wa lahu-l-faḍlu wa lahu-th-thanāʾu-l-ḥasan, lā ilāha illa-llāh, mukhliṣīna lahu-d-dīna wa law kariha-l-kāfirūn',
    translation:
      'There is no god but Allah alone, with no partner. His is the dominion and His is the praise, and He is able to do all things. There is no might and no power except through Allah. There is no god but Allah, and we worship none but Him. His is the favour, His is the bounty and His is the best praise. There is no god but Allah; we are sincere to Him in religion, even if the disbelievers dislike it.',
    source: 'Sahih Muslim 594',
  },
  {
    id: 'afterPrayer_help_me',
    category: 'afterPrayer',
    titleEn: 'Help me to remember You',
    arabic:
      'ٱللَّهُمَّ أَعِنِّي عَلَى ذِكْرِكَ وَشُكْرِكَ وَحُسْنِ عِبَادَتِكَ',
    transliteration:
      'Allāhumma aʿinnī ʿalā dhikrika wa shukrika wa ḥusni ʿibādatik',
    translation:
      'O Allah, help me to remember You, to thank You and to worship You well.',
    source: 'Sunan Abi Dawud 1522 — The Prophet ﷺ advised Muʿādh not to leave it after any prayer.',
  },
  {
    id: 'afterPrayer_day_raised',
    category: 'afterPrayer',
    titleEn: 'Shield me from Your punishment',
    arabic:
      'رَبِّ قِنِي عَذَابَكَ يَوْمَ تَبْعَثُ أَوْ تَجْمَعُ عِبَادَكَ',
    transliteration:
      'Rabbi qinī ʿadhābaka yawma tabʿathu aw tajmaʿu ʿibādak',
    translation:
      'My Lord, shield me from Your punishment on the day You raise, or gather, Your servants.',
    source: 'Sahih Muslim 709',
  },
  {
    id: 'afterPrayer_miserliness',
    category: 'afterPrayer',
    titleEn: 'Refuge from miserliness and cowardice',
    arabic:
      'ٱللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ ٱلْبُخْلِ، وَأَعُوذُ بِكَ مِنَ ٱلْجُبْنِ، وَأَعُوذُ بِكَ أَنْ أُرَدَّ إِلَى أَرْذَلِ ٱلْعُمُرِ، وَأَعُوذُ بِكَ مِنْ فِتْنَةِ ٱلدُّنْيَا، وَأَعُوذُ بِكَ مِنْ عَذَابِ ٱلْقَبْرِ',
    transliteration:
      'Allāhumma innī aʿūdhu bika mina-l-bukhl, wa aʿūdhu bika mina-l-jubn, wa aʿūdhu bika an uradda ilā ardhali-l-ʿumur, wa aʿūdhu bika min fitnati-d-dunyā, wa aʿūdhu bika min ʿadhābi-l-qabr',
    translation:
      'O Allah, I seek refuge in You from miserliness, I seek refuge in You from cowardice, I seek refuge in You from being returned to the most helpless age, I seek refuge in You from the trial of this world, and I seek refuge in You from the punishment of the grave.',
    source: 'Sunan an-Nasai 5447',
  },
  {
    id: 'afterPrayer_fire_seven',
    category: 'afterPrayer',
    titleEn: 'After Fajr and Maghrib — save me from the Fire',
    arabic:
      'ٱللَّهُمَّ أَجِرْنِي مِنَ ٱلنَّارِ',
    transliteration:
      'Allāhumma ajirnī mina-n-nār',
    translation:
      'O Allah, save me from the Fire.',
    source: 'Sunan Abi Dawud 5079 — Graded ḥasan by Zubair Ali Zai, weak by al-Albani and two others.',
    repeat: 7,
  },
  {
    id: 'afterPrayer_set_right',
    category: 'afterPrayer',
    titleEn: 'Set right my religion and my life',
    arabic:
      'ٱللَّهُمَّ أَصْلِحْ لِي دِينِي ٱلَّذِي جَعَلْتَهُ لِي عِصْمَةً، وَأَصْلِحْ لِي دُنْيَايَ ٱلَّتِي جَعَلْتَ فِيهَا مَعَاشِي، ٱللَّهُمَّ إِنِّي أَعُوذُ بِرِضَاكَ مِنْ سَخَطِكَ، وَأَعُوذُ بِعَفْوِكَ مِنْ نِقْمَتِكَ، وَأَعُوذُ بِكَ مِنْكَ، لَا مَانِعَ لِمَا أَعْطَيْتَ، وَلَا مُعْطِيَ لِمَا مَنَعْتَ، وَلَا يَنْفَعُ ذَا ٱلْجَدِّ مِنْكَ ٱلْجَدُّ',
    transliteration:
      'Allāhumma aṣliḥ lī dīnī-lladhī jaʿaltahu lī ʿiṣmah, wa aṣliḥ lī dunyāya-llatī jaʿalta fīhā maʿāshī, Allāhumma innī aʿūdhu bi-riḍāka min sakhaṭik, wa aʿūdhu bi-ʿafwika min niqmatik, wa aʿūdhu bika mink, lā māniʿa li-mā aʿṭayt, wa lā muʿṭiya li-mā manaʿt, wa lā yanfaʿu dhā-l-jaddi minka-l-jadd',
    translation:
      'O Allah, set right for me my religion, which You have made a protection for me, and set right for me my worldly life, in which You have placed my living. O Allah, I seek refuge in Your pleasure from Your anger, I seek refuge in Your pardon from Your vengeance, and I seek refuge in You from You. None can withhold what You give and none can give what You withhold, and no one\'s fortune avails him against You.',
    source: 'Sunan an-Nasai 1346 — Graded ḥasan by Zubair Ali Zai, weak by al-Albani and Abd al-Fattah Abu Ghuddah.',
  },
  {
    id: 'mosque_entering_refuge',
    category: 'mosque',
    titleEn: 'Entering the mosque — refuge in Allah the Great',
    arabic:
      'أَعُوذُ بِٱللَّهِ ٱلْعَظِيمِ وَبِوَجْهِهِ ٱلْكَرِيمِ وَسُلْطَانِهِ ٱلْقَدِيمِ مِنَ ٱلشَّيْطَانِ ٱلرَّجِيمِ',
    transliteration:
      'Aʿūdhu billāhi-l-ʿaẓīmi wa bi-wajhihi-l-karīmi wa sulṭānihi-l-qadīmi mina-sh-shayṭāni-r-rajīm',
    translation:
      'I seek refuge in Allah the Great, in His noble face and His eternal authority, from Satan the outcast.',
    source: 'Sunan Abi Dawud 466',
  },
  {
    id: 'mosque_walking_light',
    category: 'mosque',
    titleEn: 'On the way to the prayer — a dua for light',
    arabic:
      'ٱللَّهُمَّ ٱجْعَلْ فِي قَلْبِي نُورًا وَفِي لِسَانِي نُورًا، وَٱجْعَلْ فِي سَمْعِي نُورًا، وَٱجْعَلْ فِي بَصَرِي نُورًا، وَٱجْعَلْ مِنْ خَلْفِي نُورًا وَمِنْ أَمَامِي نُورًا، وَٱجْعَلْ مِنْ فَوْقِي نُورًا، وَمِنْ تَحْتِي نُورًا، ٱللَّهُمَّ أَعْطِنِي نُورًا',
    transliteration:
      'Allāhumma-jʿal fī qalbī nūran wa fī lisānī nūrā, wa-jʿal fī samʿī nūrā, wa-jʿal fī baṣarī nūrā, wa-jʿal min khalfī nūran wa min amāmī nūrā, wa-jʿal min fawqī nūrā, wa min taḥtī nūrā, Allāhumma aʿṭinī nūrā',
    translation:
      'O Allah, put light in my heart and light on my tongue; put light in my hearing and light in my sight; put light behind me and light before me; put light above me and light below me. O Allah, give me light.',
    source: 'Sahih Muslim 763',
  },
  {
    id: 'mosque_entering_bismillah',
    category: 'mosque',
    titleEn: 'Entering the mosque — forgive me and open Your mercy',
    arabic:
      'بِسْمِ ٱللَّهِ، وَٱلسَّلَامُ عَلَى رَسُولِ ٱللَّهِ، ٱللَّهُمَّ ٱغْفِرْ لِي ذُنُوبِي وَٱفْتَحْ لِي أَبْوَابَ رَحْمَتِكَ',
    transliteration:
      'Bismi-llāh, wa-s-salāmu ʿalā rasūli-llāh, Allāhumma-ghfir lī dhunūbī wa-ftaḥ lī abwāba raḥmatik',
    translation:
      'In the name of Allah, and peace be upon the Messenger of Allah. O Allah, forgive me my sins and open for me the gates of Your mercy.',
    source: 'Sunan Ibn Majah 771 — Graded ṣaḥīḥ by al-Albani and two others, weak by Zubair Ali Zai.',
  },
  {
    id: 'mosque_leaving_protect',
    category: 'mosque',
    titleEn: 'Leaving the mosque — protect me from Shaytan',
    arabic:
      'ٱللَّهُمَّ ٱعْصِمْنِي مِنَ ٱلشَّيْطَانِ ٱلرَّجِيمِ',
    transliteration:
      'Allāhumma-ʿṣimnī mina-sh-shayṭāni-r-rajīm',
    translation:
      'O Allah, protect me from Shaytan the outcast.',
    source: 'Sunan Ibn Majah 773',
  },
  {
    id: 'mosque_imams',
    category: 'mosque',
    titleEn: 'For the imams and the muezzins',
    arabic:
      'ٱللَّهُمَّ أَرْشِدِ ٱلْأَئِمَّةَ، وَٱغْفِرْ لِلْمُؤَذِّنِينَ',
    transliteration:
      'Allāhumma arshidi-l-aʾimmah, wa-ghfir li-l-muʾadhdhinīn',
    translation:
      'O Allah, guide the imams and forgive the muezzins.',
    source: 'Sunan Abi Dawud 517',
  },
  {
    id: 'fasting_breaking',
    category: 'fasting',
    titleEn: 'On breaking the fast',
    arabic:
      'ذَهَبَ ٱلظَّمَأُ، وَٱبْتَلَّتِ ٱلْعُرُوقُ، وَثَبَتَ ٱلْأَجْرُ إِنْ شَاءَ ٱللَّهُ',
    transliteration:
      'Dhahaba-ẓ-ẓamaʾ, wa-btallati-l-ʿurūq, wa thabata-l-ajru in shāʾa-llāh',
    translation:
      'The thirst is gone, the veins are moist, and the reward is assured, if Allah wills.',
    source: 'Sunan Abi Dawud 2357',
  },
  {
    id: 'fasting_mercy',
    category: 'fasting',
    titleEn: 'On breaking the fast — by Your mercy',
    arabic:
      'ٱللَّهُمَّ إِنِّي أَسْأَلُكَ بِرَحْمَتِكَ ٱلَّتِي وَسِعَتْ كُلَّ شَيْءٍ أَنْ تَغْفِرَ لِي',
    transliteration:
      'Allāhumma innī asʾaluka bi-raḥmatika-llatī wasiʿat kulla shayʾin an taghfira lī',
    translation:
      'O Allah, I ask You, by Your mercy that embraces all things, to forgive me.',
    source: 'Sunan Ibn Majah 1753 — Said by Abdullah ibn Amr when he broke his fast. Graded ḥasan by Shuaib al-Arnaut and Zubair Ali Zai, weak by al-Albani and Muhammad Fuad Abd al-Baqi.',
  },
  {
    id: 'fasting_host',
    category: 'fasting',
    titleEn: 'For those who give you iftar',
    arabic:
      'أَفْطَرَ عِنْدَكُمُ ٱلصَّائِمُونَ، وَأَكَلَ طَعَامَكُمُ ٱلْأَبْرَارُ، وَصَلَّتْ عَلَيْكُمُ ٱلْمَلَائِكَةُ',
    transliteration:
      'Afṭara ʿindakumu-ṣ-ṣāʾimūn, wa akala ṭaʿāmakumu-l-abrār, wa ṣallat ʿalaykumu-l-malāʾikah',
    translation:
      'May those who fast break their fast with you, may the righteous eat your food, and may the angels pray for you.',
    source: 'Sunan Abi Dawud 3854',
  },
  {
    id: 'fasting_insulted',
    category: 'fasting',
    titleEn: 'When someone is abusive while you fast',
    arabic:
      'إِنِّي صَائِمٌ',
    transliteration:
      'Innī ṣāʾim',
    translation:
      'I am fasting.',
    source: 'Sahih al-Bukhari 1894 — Said twice.',
  },
  {
    id: 'hajj_talbiyah',
    category: 'hajj',
    titleEn: 'The talbiyah',
    arabic:
      'لَبَّيْكَ ٱللَّهُمَّ لَبَّيْكَ، لَبَّيْكَ لَا شَرِيكَ لَكَ لَبَّيْكَ، إِنَّ ٱلْحَمْدَ وَٱلنِّعْمَةَ لَكَ وَٱلْمُلْكَ، لَا شَرِيكَ لَكَ',
    transliteration:
      'Labbayka-llāhumma labbayk, labbayka lā sharīka laka labbayk, inna-l-ḥamda wa-n-niʿmata laka wa-l-mulk, lā sharīka lak',
    translation:
      'Here I am, O Allah, here I am. Here I am, You have no partner, here I am. Praise and favour are Yours, and the dominion. You have no partner.',
    source: 'Sahih al-Bukhari 1549',
  },
  {
    id: 'hajj_talbiyah_more',
    category: 'hajj',
    titleEn: 'The talbiyah — words Ibn Umar added',
    arabic:
      'لَبَّيْكَ، لَبَّيْكَ وَسَعْدَيْكَ، وَٱلْخَيْرُ بِيَدَيْكَ، لَبَّيْكَ وَٱلرَّغْبَاءُ إِلَيْكَ وَٱلْعَمَلُ',
    transliteration:
      'Labbayk, labbayka wa saʿdayk, wa-l-khayru bi-yadayk, labbayka wa-r-raghbāʾu ilayka wa-l-ʿamal',
    translation:
      'Here I am, here I am, at Your service. All good is in Your hands. Here I am; to You we turn in hope, and for You are our deeds.',
    source: 'Sahih Muslim 1184',
  },
  {
    id: 'hajj_condition',
    category: 'hajj',
    titleEn: 'Entering ihram, if you fear being held back',
    arabic:
      'ٱللَّهُمَّ مَحِلِّي حَيْثُ حَبَسْتَنِي',
    transliteration:
      'Allāhumma maḥillī ḥaythu ḥabastanī',
    translation:
      'O Allah, my place of leaving ihram is wherever You hold me back.',
    source: 'Sahih al-Bukhari 5089 — The Prophet ﷺ told it to Dubaʿah, who was ill and wanted to go on hajj.',
  },
  {
    id: 'hajj_sincere',
    category: 'hajj',
    titleEn: 'For a hajj without show',
    arabic:
      'ٱللَّهُمَّ حَجَّةٌ لَا رِيَاءَ فِيهَا وَلَا سُمْعَةَ',
    transliteration:
      'Allāhumma ḥajjatun lā riyāʾa fīhā wa lā sumʿah',
    translation:
      'O Allah, a hajj with no showing off in it, and no seeking of a name.',
    source: 'Sunan Ibn Majah 2890 — Graded ṣaḥīḥ by al-Albani and Muhammad Fuad Abd al-Baqi, weak by Shuaib al-Arnaut and Zubair Ali Zai.',
  },
  {
    id: 'hajj_safa_marwah',
    category: 'hajj',
    titleEn: 'On Safa and Marwah',
    arabic:
      'لَا إِلَٰهَ إِلَّا ٱللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ ٱلْمُلْكُ وَلَهُ ٱلْحَمْدُ، وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، لَا إِلَٰهَ إِلَّا ٱللَّهُ وَحْدَهُ، أَنْجَزَ وَعْدَهُ، وَنَصَرَ عَبْدَهُ، وَهَزَمَ ٱلْأَحْزَابَ وَحْدَهُ',
    transliteration:
      'Lā ilāha illa-llāhu waḥdahu lā sharīka lah, lahu-l-mulku wa lahu-l-ḥamd, wa huwa ʿalā kulli shayʾin qadīr, lā ilāha illa-llāhu waḥdah, anjaza waʿdah, wa naṣara ʿabdah, wa hazama-l-aḥzāba waḥdah',
    translation:
      'There is no god but Allah alone, with no partner. His is the dominion and His is the praise, and He is able to do all things. There is no god but Allah alone. He kept His promise, He helped His servant, and He alone defeated the confederates.',
    source: 'Sahih Muslim 1218 — Three times, making dua in between.',
  },
  {
    id: 'hajj_safa_islam',
    category: 'hajj',
    titleEn: 'On Safa — keep me in Islam',
    arabic:
      'ٱللَّهُمَّ إِنَّكَ قُلْتَ ٱدْعُونِي أَسْتَجِبْ لَكُمْ، وَإِنَّكَ لَا تُخْلِفُ ٱلْمِيعَادَ، وَإِنِّي أَسْأَلُكَ كَمَا هَدَيْتَنِي لِلْإِسْلَامِ أَنْ لَا تَنْزِعَهُ مِنِّي حَتَّى تَتَوَفَّانِي وَأَنَا مُسْلِمٌ',
    transliteration:
      'Allāhumma innaka qulta-dʿūnī astajib lakum, wa innaka lā tukhlifu-l-mīʿād, wa innī asʾaluka ka-mā hadaytanī li-l-islāmi an lā tanziʿahu minnī ḥattā tatawaffānī wa anā muslim',
    translation:
      'O Allah, You have said: "Call upon Me, I will answer you", and You do not break a promise. I ask You, as You guided me to Islam, not to take it from me until You take my soul while I am a Muslim.',
    source: 'Muwatta Malik 829 — Said by Ibn Umar.',
  },
  {
    id: 'hajj_arafah',
    category: 'hajj',
    titleEn: 'On the day of Arafah',
    arabic:
      'لَا إِلَٰهَ إِلَّا ٱللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ ٱلْمُلْكُ وَلَهُ ٱلْحَمْدُ، وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ',
    transliteration:
      'Lā ilāha illa-llāhu waḥdahu lā sharīka lah, lahu-l-mulku wa lahu-l-ḥamd, wa huwa ʿalā kulli shayʾin qadīr',
    translation:
      'There is no god but Allah alone, with no partner. His is the dominion and His is the praise, and He is able to do all things.',
    source: 'Jami at-Tirmidhi 3585 — The best of what the Prophet ﷺ and the prophets before him said; the best dua is that of this day. Graded ḥasan by al-Albani and Ahmad Shakir, weak by Zubair Ali Zai.',
  },
  {
    id: 'hajj_yemeni_corner',
    category: 'hajj',
    titleEn: 'Between the Yemeni corner and the Black Stone',
    arabic:
      'رَبَّنَا آتِنَا فِي ٱلدُّنْيَا حَسَنَةً وَفِي ٱلْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ ٱلنَّارِ',
    transliteration:
      'Rabbanā ātinā fī-d-dunyā ḥasanatan wa fī-l-ākhirati ḥasanatan wa qinā ʿadhāba-n-nār',
    translation:
      'Our Lord, give us good in this world and good in the hereafter, and shield us from the punishment of the Fire.',
    source: 'Sunan Abi Dawud 1892',
  },
  {
    id: 'hajj_black_stone',
    category: 'hajj',
    titleEn: 'At the Black Stone, each round',
    arabic:
      'ٱللَّهُ أَكْبَرُ',
    transliteration:
      'Allāhu akbar',
    translation:
      'Allah is the greatest.',
    source: 'Sahih al-Bukhari 1613 — He pointed to it and said the takbir each time he came to it.',
  },
  {
    id: 'hajj_stoning',
    category: 'hajj',
    titleEn: 'Stoning the jamarat',
    arabic:
      'ٱللَّهُ أَكْبَرُ',
    transliteration:
      'Allāhu akbar',
    translation:
      'Allah is the greatest.',
    source: 'Sahih al-Bukhari 1750 — The takbir with each of the seven pebbles.',
    repeat: 7,
  },
  {
    id: 'hajj_sacrifice_full',
    category: 'hajj',
    titleEn: 'Before slaughtering the sacrifice',
    arabic:
      'إِنِّي وَجَّهْتُ وَجْهِيَ لِلَّذِي فَطَرَ ٱلسَّمَوَاتِ وَٱلْأَرْضَ حَنِيفًا، وَمَا أَنَا مِنَ ٱلْمُشْرِكِينَ، إِنَّ صَلَاتِي وَنُسُكِي وَمَحْيَايَ وَمَمَاتِي لِلَّهِ رَبِّ ٱلْعَالَمِينَ، لَا شَرِيكَ لَهُ، وَبِذَلِكَ أُمِرْتُ، وَأَنَا أَوَّلُ ٱلْمُسْلِمِينَ، ٱللَّهُمَّ مِنْكَ وَلَكَ',
    transliteration:
      'Innī wajjahtu wajhiya li-lladhī faṭara-s-samāwāti wa-l-arḍa ḥanīfā, wa mā anā mina-l-mushrikīn, inna ṣalātī wa nusukī wa maḥyāya wa mamātī lillāhi rabbi-l-ʿālamīn, lā sharīka lah, wa bi-dhālika umirt, wa anā awwalu-l-muslimīn, Allāhumma minka wa lak',
    translation:
      'I have turned my face to the One who brought forth the heavens and the earth, in pure faith, and I am not one of those who set up partners. My prayer, my sacrifice, my living and my dying are for Allah, Lord of the worlds; He has no partner. This I have been commanded, and I am the first of the Muslims. O Allah, from You and for You.',
    source: 'Sunan Ibn Majah 3121 — Graded ḥasan by Zubair Ali Zai, weak by al-Albani and Muhammad Fuad Abd al-Baqi.',
  },
  {
    id: 'hajj_sacrifice',
    category: 'hajj',
    titleEn: 'On slaughtering the sacrifice',
    arabic:
      'بِسْمِ ٱللَّهِ وَٱللَّهُ أَكْبَرُ',
    transliteration:
      'Bismi-llāhi wa-llāhu akbar',
    translation:
      'In the name of Allah, and Allah is the greatest.',
    source: 'Jami at-Tirmidhi 1521 — Graded ṣaḥīḥ by al-Albani and Ahmad Shakir, weak by Zubair Ali Zai.',
  },
  {
    id: 'people_sneezing',
    category: 'people',
    titleEn: 'Sneezing, and the answers to it',
    arabic:
      'ٱلْحَمْدُ لِلَّهِ · يَرْحَمُكَ ٱللَّهُ · يَهْدِيكُمُ ٱللَّهُ وَيُصْلِحُ بَالَكُمْ',
    transliteration:
      'Al-ḥamdu lillāh · yarḥamuka-llāh · yahdīkumu-llāhu wa yuṣliḥu bālakum',
    translation:
      'The one who sneezes: Praise be to Allah. The one who hears it: May Allah have mercy on you. The one who sneezed answers: May Allah guide you and set your affairs right.',
    source: 'Sahih al-Bukhari 6224',
  },
  {
    id: 'people_anger',
    category: 'people',
    titleEn: 'When angry',
    arabic:
      'أَعُوذُ بِٱللَّهِ مِنَ ٱلشَّيْطَانِ ٱلرَّجِيمِ',
    transliteration:
      'Aʿūdhu billāhi mina-sh-shayṭāni-r-rajīm',
    translation:
      'I seek refuge in Allah from Satan the outcast.',
    source: 'Sahih al-Bukhari 6115',
  },
  {
    id: 'people_loved_for_allah',
    category: 'people',
    titleEn: 'To someone who loves you for Allah\'s sake',
    arabic:
      'أَحَبَّكَ ٱلَّذِي أَحْبَبْتَنِي لَهُ',
    transliteration:
      'Aḥabbaka-lladhī aḥbabtanī lah',
    translation:
      'May He for whose sake you love me love you.',
    source: 'Sunan Abi Dawud 5125',
  },
  {
    id: 'people_for_host',
    category: 'people',
    titleEn: 'A guest\'s dua for the host',
    arabic:
      'ٱللَّهُمَّ بَارِكْ لَهُمْ فِي مَا رَزَقْتَهُمْ وَٱغْفِرْ لَهُمْ وَٱرْحَمْهُمْ',
    transliteration:
      'Allāhumma bārik lahum fī mā razaqtahum wa-ghfir lahum wa-rḥamhum',
    translation:
      'O Allah, bless them in what You have provided for them, forgive them and have mercy on them.',
    source: 'Sahih Muslim 2042',
  },
  {
    id: 'people_who_fed_me',
    category: 'people',
    titleEn: 'For someone who feeds you',
    arabic:
      'ٱللَّهُمَّ أَطْعِمْ مَنْ أَطْعَمَنِي وَأَسْقِ مَنْ أَسْقَانِي',
    transliteration:
      'Allāhumma aṭʿim man aṭʿamanī wa asqi man asqānī',
    translation:
      'O Allah, feed the one who has fed me and give drink to the one who has given me drink.',
    source: 'Sahih Muslim 2055',
  },
  {
    id: 'people_make_firm',
    category: 'people',
    titleEn: 'For someone — make him firm and guided',
    arabic:
      'ٱللَّهُمَّ ثَبِّتْهُ، وَٱجْعَلْهُ هَادِيًا مَهْدِيًّا',
    transliteration:
      'Allāhumma thabbithu, wa-jʿalhu hādiyan mahdiyyā',
    translation:
      'O Allah, make him firm, and make him one who guides and is guided.',
    source: 'Sahih al-Bukhari 3036 — His dua ﷺ for Jarir.',
  },
  {
    id: 'people_lender',
    category: 'people',
    titleEn: 'When you repay a loan',
    arabic:
      'بَارَكَ ٱللَّهُ لَكَ فِي أَهْلِكَ وَمَالِكَ، إِنَّمَا جَزَاءُ ٱلسَّلَفِ ٱلْحَمْدُ وَٱلْأَدَاءُ',
    transliteration:
      'Bāraka-llāhu laka fī ahlika wa mālik, innamā jazāʾu-s-salafi-l-ḥamdu wa-l-adāʾ',
    translation:
      'May Allah bless you in your family and your wealth. The reward of a loan is thanks and repayment.',
    source: 'Sunan an-Nasai 4683',
  },
  {
    id: 'people_charity',
    category: 'people',
    titleEn: 'For someone who gives their zakat',
    arabic:
      'ٱللَّهُمَّ صَلِّ عَلَى آلِ فُلَانٍ',
    transliteration:
      'Allāhumma ṣalli ʿalā āli fulān',
    translation:
      'O Allah, send blessings upon the family of so-and-so.',
    source: 'Sahih al-Bukhari 1497 — The family\'s name stands where it says "so-and-so".',
  },
  {
    id: 'people_judge',
    category: 'people',
    titleEn: 'For someone who must judge between people',
    arabic:
      'ٱللَّهُمَّ ٱهْدِ قَلْبَهُ، وَثَبِّتْ لِسَانَهُ',
    transliteration:
      'Allāhumma-hdi qalbah, wa thabbit lisānah',
    translation:
      'O Allah, guide his heart and make his tongue firm.',
    source: 'Sunan Ibn Majah 2310 — His dua ﷺ for Ali. Graded ṣaḥīḥ by al-Albani and two others, weak by Zubair Ali Zai.',
  },
  {
    id: 'people_speech',
    category: 'people',
    titleEn: 'Opening a speech — the words of need',
    arabic:
      'ٱلْحَمْدُ لِلَّهِ، نَسْتَعِينُهُ وَنَسْتَغْفِرُهُ، وَنَعُوذُ بِهِ مِنْ شُرُورِ أَنْفُسِنَا، مَنْ يَهْدِ ٱللَّهُ فَلَا مُضِلَّ لَهُ، وَمَنْ يُضْلِلْ فَلَا هَادِيَ لَهُ، وَأَشْهَدُ أَنْ لَا إِلَٰهَ إِلَّا ٱللَّهُ، وَأَشْهَدُ أَنَّ مُحَمَّدًا عَبْدُهُ وَرَسُولُهُ',
    transliteration:
      'Al-ḥamdu lillāh, nastaʿīnuhu wa nastaghfiruh, wa naʿūdhu bihi min shurūri anfusinā, man yahdi-llāhu fa lā muḍilla lah, wa man yuḍlil fa lā hādiya lah, wa ashhadu an lā ilāha illa-llāh, wa ashhadu anna Muḥammadan ʿabduhu wa rasūluh',
    translation:
      'Praise be to Allah. We ask His help and His forgiveness, and we seek refuge in Him from the evil of our own selves. Whomever Allah guides, none can lead astray, and whomever He leads astray, none can guide. I bear witness that there is no god but Allah, and I bear witness that Muhammad is His servant and His messenger.',
    source: 'Sunan Abi Dawud 2118 — Graded ṣaḥīḥ by al-Albani and Muhyi al-Din Abd al-Hamid, weak by Zubair Ali Zai.',
  },
  {
    id: 'people_leaders',
    category: 'people',
    titleEn: 'For and against those in charge',
    arabic:
      'ٱللَّهُمَّ مَنْ وَلِيَ مِنْ أَمْرِ أُمَّتِي شَيْئًا، فَشَقَّ عَلَيْهِمْ فَٱشْقُقْ عَلَيْهِ، وَمَنْ وَلِيَ مِنْ أَمْرِ أُمَّتِي شَيْئًا، فَرَفَقَ بِهِمْ فَٱرْفُقْ بِهِ',
    transliteration:
      'Allāhumma man waliya min amri ummatī shayʾā, fa shaqqa ʿalayhim fa-shquq ʿalayh, wa man waliya min amri ummatī shayʾā, fa rafaqa bi-him fa-rfuq bih',
    translation:
      'O Allah, whoever is given charge of anything of my community\'s affairs and is hard on them, be hard on him; and whoever is given charge of anything of my community\'s affairs and is gentle with them, be gentle with him.',
    source: 'Sahih Muslim 1828 — The Prophet\'s ﷺ dua for his community.',
  },
  {
    id: 'people_good_company',
    category: 'people',
    titleEn: 'For a good companion to sit with',
    arabic:
      'ٱللَّهُمَّ يَسِّرْ لِي جَلِيسًا صَالِحًا',
    transliteration:
      'Allāhumma yassir lī jalīsan ṣāliḥā',
    translation:
      'O Allah, make it easy for me to find a good companion to sit with.',
    source: 'Sahih al-Bukhari 3742 — Said by ʿAlqamah.',
  },
  {
    id: 'travel_farewell',
    category: 'travel',
    titleEn: 'Seeing off a traveller',
    arabic:
      'أَسْتَوْدِعُ ٱللَّهَ دِينَكَ وَأَمَانَتَكَ وَخَوَاتِيمَ عَمَلِكَ',
    transliteration:
      'Astawdiʿu-llāha dīnaka wa amānataka wa khawātīma ʿamalik',
    translation:
      'I entrust to Allah your religion, your trust and the last of your deeds.',
    source: 'Sunan Abi Dawud 2600',
  },
  {
    id: 'travel_farewell_taqwa',
    category: 'travel',
    titleEn: 'For a traveller — may Allah provide you with taqwa',
    arabic:
      'زَوَّدَكَ ٱللَّهُ ٱلتَّقْوَى، وَغَفَرَ ذَنْبَكَ، وَيَسَّرَ لَكَ ٱلْخَيْرَ حَيْثُمَا كُنْتَ',
    transliteration:
      'Zawwadaka-llāhu-t-taqwā, wa ghafara dhanbak, wa yassara laka-l-khayra ḥaythumā kunt',
    translation:
      'May Allah provide you with taqwa, forgive your sin and make good easy for you wherever you are.',
    source: 'Jami at-Tirmidhi 3444',
  },
  {
    id: 'travel_companion',
    category: 'travel',
    titleEn: 'For a journey — be with us on our way',
    arabic:
      'ٱللَّهُمَّ أَنْتَ ٱلصَّاحِبُ فِي ٱلسَّفَرِ، وَٱلْخَلِيفَةُ فِي ٱلْأَهْلِ، ٱللَّهُمَّ ٱصْحَبْنَا فِي سَفَرِنَا، وَٱخْلُفْنَا فِي أَهْلِنَا، ٱللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنْ وَعْثَاءِ ٱلسَّفَرِ، وَكَآبَةِ ٱلْمُنْقَلَبِ، وَمِنَ ٱلْحَوْرِ بَعْدَ ٱلْكَوْنِ، وَمِنْ دَعْوَةِ ٱلْمَظْلُومِ، وَمِنْ سُوءِ ٱلْمَنْظَرِ فِي ٱلْأَهْلِ وَٱلْمَالِ',
    transliteration:
      'Allāhumma anta-ṣ-ṣāḥibu fī-s-safar, wa-l-khalīfatu fī-l-ahl, Allāhumma-ṣḥabnā fī safarinā, wa-khlufnā fī ahlinā, Allāhumma innī aʿūdhu bika min waʿthāʾi-s-safar, wa kaʾābati-l-munqalab, wa mina-l-ḥawri baʿda-l-kawn, wa min daʿwati-l-maẓlūm, wa min sūʾi-l-manẓari fī-l-ahli wa-l-māl',
    translation:
      'O Allah, You are the companion on the journey and the one who looks after the family. O Allah, be with us on our journey and look after our family in our place. O Allah, I seek refuge in You from the hardship of travel, from a sorrowful return, from loss after gain, from the prayer of one who is wronged, and from a bad sight in family and property.',
    source: 'Jami at-Tirmidhi 3439',
  },
  {
    id: 'travel_mounted',
    category: 'travel',
    titleEn: 'Once mounted — I have wronged myself',
    arabic:
      'سُبْحَانَكَ إِنِّي قَدْ ظَلَمْتُ نَفْسِي، فَٱغْفِرْ لِي، فَإِنَّهُ لَا يَغْفِرُ ٱلذُّنُوبَ إِلَّا أَنْتَ',
    transliteration:
      'Subḥānaka innī qad ẓalamtu nafsī, fa-ghfir lī, fa innahu lā yaghfiru-dh-dhunūba illā ant',
    translation:
      'Glory be to You. I have wronged myself, so forgive me, for none forgives sins but You.',
    source: 'Jami at-Tirmidhi 3446',
  },
  {
    id: 'travel_for_traveller',
    category: 'travel',
    titleEn: 'For a traveller — make the way short',
    arabic:
      'ٱللَّهُمَّ ٱطْوِ لَهُ ٱلْأَرْضَ، وَهَوِّنْ عَلَيْهِ ٱلسَّفَرَ',
    transliteration:
      'Allāhumma-ṭwi lahu-l-arḍ, wa hawwin ʿalayhi-s-safar',
    translation:
      'O Allah, fold up the earth for him and make the journey easy for him.',
    source: 'Jami at-Tirmidhi 3445',
  },
  {
    id: 'travel_night_stop',
    category: 'travel',
    titleEn: 'When night falls on a journey',
    arabic:
      'يَا أَرْضُ، رَبِّي وَرَبُّكِ ٱللَّهُ، أَعُوذُ بِٱللَّهِ مِنْ شَرِّكِ، وَشَرِّ مَا فِيكِ، وَشَرِّ مَا خُلِقَ فِيكِ، وَمِنْ شَرِّ مَا يَدِبُّ عَلَيْكِ، وَأَعُوذُ بِٱللَّهِ مِنْ أَسَدٍ وَأَسْوَدَ، وَمِنَ ٱلْحَيَّةِ وَٱلْعَقْرَبِ، وَمِنْ سَاكِنِ ٱلْبَلَدِ، وَمِنْ وَالِدٍ وَمَا وَلَدَ',
    transliteration:
      'Yā arḍ, rabbī wa rabbuki-llāh, aʿūdhu billāhi min sharrik, wa sharri mā fīk, wa sharri mā khuliqa fīk, wa min sharri mā yadibbu ʿalayk, wa aʿūdhu billāhi min asadin wa aswad, wa mina-l-ḥayyati wa-l-ʿaqrab, wa min sākini-l-balad, wa min wālidin wa mā walad',
    translation:
      'O earth, my Lord and your Lord is Allah. I seek refuge in Allah from your evil, the evil of what is in you, the evil of what was created in you and the evil of what walks upon you. And I seek refuge in Allah from lions and great black snakes, from the snake and the scorpion, from those who dwell in the land, and from a parent and what it has begotten.',
    source: 'Sunan Abi Dawud 2603 — Graded ḥasan by Zubair Ali Zai, weak by al-Albani and two others.',
  },
  {
    id: 'travel_dawn',
    category: 'travel',
    titleEn: 'At dawn on a journey',
    arabic:
      'سَمِعَ سَامِعٌ بِحَمْدِ ٱللَّهِ وَحُسْنِ بَلَائِهِ عَلَيْنَا، رَبَّنَا صَاحِبْنَا وَأَفْضِلْ عَلَيْنَا، عَائِذًا بِٱللَّهِ مِنَ ٱلنَّارِ',
    transliteration:
      'Samiʿa sāmiʿun bi-ḥamdi-llāhi wa ḥusni balāʾihi ʿalaynā, rabbanā ṣāḥibnā wa afḍil ʿalaynā, ʿāʾidhan billāhi mina-n-nār',
    translation:
      'Let one who hears tell of our praise of Allah and of His goodness to us. Our Lord, be with us and favour us, as we seek refuge in Allah from the Fire.',
    source: 'Sahih Muslim 2718',
  },
  {
    id: 'travel_leaving_behind',
    category: 'travel',
    titleEn: 'To those you leave behind',
    arabic:
      'أَسْتَوْدِعُكَ ٱللَّهَ ٱلَّذِي لَا تَضِيعُ وَدَائِعُهُ',
    transliteration:
      'Astawdiʿuka-llāha-lladhī lā taḍīʿu wadāʾiʿuh',
    translation:
      'I leave you in the keeping of Allah, whose trusts are never lost.',
    source: 'Sunan Ibn Majah 2825',
  },
  {
    id: 'distress_debt',
    category: 'distress',
    titleEn: 'For relief from debt',
    arabic:
      'ٱللَّهُمَّ ٱكْفِنِي بِحَلَالِكَ عَنْ حَرَامِكَ، وَأَغْنِنِي بِفَضْلِكَ عَمَّنْ سِوَاكَ',
    transliteration:
      'Allāhumma-kfinī bi-ḥalālika ʿan ḥarāmik, wa aghninī bi-faḍlika ʿamman siwāk',
    translation:
      'O Allah, let what You have made lawful be enough for me, without what You have forbidden, and by Your bounty let me need no one but You.',
    source: 'Jami at-Tirmidhi 3563',
  },
  {
    id: 'distress_allah_my_lord',
    category: 'distress',
    titleEn: 'In distress — Allah is my Lord',
    arabic:
      'ٱللَّهُ ٱللَّهُ رَبِّي لَا أُشْرِكُ بِهِ شَيْئًا',
    transliteration:
      'Allāhu-llāhu rabbī lā ushriku bihi shayʾā',
    translation:
      'Allah, Allah is my Lord. I associate nothing with Him.',
    source: 'Sunan Abi Dawud 1525',
  },
  {
    id: 'distress_yunus',
    category: 'distress',
    titleEn: 'The dua of Yunus',
    arabic:
      'لَا إِلَٰهَ إِلَّا أَنْتَ سُبْحَانَكَ، إِنِّي كُنْتُ مِنَ ٱلظَّالِمِينَ',
    transliteration:
      'Lā ilāha illā anta subḥānak, innī kuntu mina-ẓ-ẓālimīn',
    translation:
      'There is no god but You, glory be to You. I have been one of the wrongdoers.',
    source: 'Jami at-Tirmidhi 3505',
  },
  {
    id: 'distress_enemy',
    category: 'distress',
    titleEn: 'Against an enemy',
    arabic:
      'ٱللَّهُمَّ مُنْزِلَ ٱلْكِتَابِ، سَرِيعَ ٱلْحِسَابِ، ٱهْزِمِ ٱلْأَحْزَابَ، ٱهْزِمْهُمْ وَزَلْزِلْهُمْ',
    transliteration:
      'Allāhumma munzila-l-kitāb, sarīʿa-l-ḥisāb, ihzimi-l-aḥzāb, ihzimhum wa zalzilhum',
    translation:
      'O Allah, who sent down the Book and is swift in reckoning, defeat the confederates. Defeat them and shake them.',
    source: 'Sahih al-Bukhari 6392',
  },
  {
    id: 'distress_fearing_people',
    category: 'distress',
    titleEn: 'When you fear people',
    arabic:
      'ٱللَّهُمَّ إِنَّا نَجْعَلُكَ فِي نُحُورِهِمْ، وَنَعُوذُ بِكَ مِنْ شُرُورِهِمْ',
    transliteration:
      'Allāhumma innā najʿaluka fī nuḥūrihim, wa naʿūdhu bika min shurūrihim',
    translation:
      'O Allah, we set You before them, to hold them back, and we seek refuge in You from their evil.',
    source: 'Sunan Abi Dawud 1537 — Graded ṣaḥīḥ by al-Albani and two others, weak by Zubair Ali Zai.',
  },
  {
    id: 'distress_mercy_i_hope',
    category: 'distress',
    titleEn: 'In distress — Your mercy I hope for',
    arabic:
      'ٱللَّهُمَّ رَحْمَتَكَ أَرْجُو، فَلَا تَكِلْنِي إِلَى نَفْسِي طَرْفَةَ عَيْنٍ، وَأَصْلِحْ لِي شَأْنِي كُلَّهُ، لَا إِلَٰهَ إِلَّا أَنْتَ',
    transliteration:
      'Allāhumma raḥmataka arjū, fa lā takilnī ilā nafsī ṭarfata ʿayn, wa aṣliḥ lī shaʾnī kullah, lā ilāha illā ant',
    translation:
      'O Allah, Your mercy I hope for. Do not leave me to myself for the blink of an eye, and set right for me all my affairs. There is no god but You.',
    source: 'Sunan Abi Dawud 5090 — Graded ḥasan by al-Albani and Muhyi al-Din Abd al-Hamid, weak by Zubair Ali Zai.',
  },
  {
    id: 'distress_decree',
    category: 'distress',
    titleEn: 'When something goes against you',
    arabic:
      'قَدَرُ ٱللَّهِ وَمَا شَاءَ فَعَلَ',
    transliteration:
      'Qadaru-llāhi wa mā shāʾa faʿal',
    translation:
      'Allah has decreed it, and what He willed He has done.',
    source: 'Sahih Muslim 2664 — Rather than "if only I had …", which opens the way to Satan\'s work.',
  },
  {
    id: 'distress_doubts',
    category: 'distress',
    titleEn: 'When doubts about faith come',
    arabic:
      'آمَنْتُ بِٱللَّهِ',
    transliteration:
      'Āmantu billāh',
    translation:
      'I believe in Allah.',
    source: 'Sahih Muslim 134',
  },
  {
    id: 'distress_battle',
    category: 'distress',
    titleEn: 'Facing an enemy — You are my strength',
    arabic:
      'ٱللَّهُمَّ أَنْتَ عَضُدِي وَنَصِيرِي، بِكَ أَحُولُ، وَبِكَ أَصُولُ، وَبِكَ أُقَاتِلُ',
    transliteration:
      'Allāhumma anta ʿaḍudī wa naṣīrī, bika aḥūl, wa bika aṣūl, wa bika uqātil',
    translation:
      'O Allah, You are my strength and my helper. By You I move, by You I attack and by You I fight.',
    source: 'Sunan Abi Dawud 2632 — Graded ṣaḥīḥ by al-Albani and two others, weak by Zubair Ali Zai.',
  },
  {
    id: 'distress_clouds',
    category: 'distress',
    titleEn: 'Against an enemy — Mover of the clouds',
    arabic:
      'ٱللَّهُمَّ مُنْزِلَ ٱلْكِتَابِ، وَمُجْرِيَ ٱلسَّحَابِ، وَهَازِمَ ٱلْأَحْزَابِ، ٱهْزِمْهُمْ، وَٱنْصُرْنَا عَلَيْهِمْ',
    transliteration:
      'Allāhumma munzila-l-kitāb, wa mujriya-s-saḥāb, wa hāzima-l-aḥzāb, ihzimhum, wa-nṣurnā ʿalayhim',
    translation:
      'O Allah, who sent down the Book, who moves the clouds, who defeated the confederates: defeat them and help us against them.',
    source: 'Sahih al-Bukhari 2966',
  },
  {
    id: 'family_intimacy',
    category: 'family',
    titleEn: 'Before intimacy',
    arabic:
      'بِسْمِ ٱللَّهِ، ٱللَّهُمَّ جَنِّبْنَا ٱلشَّيْطَانَ وَجَنِّبِ ٱلشَّيْطَانَ مَا رَزَقْتَنَا',
    transliteration:
      'Bismi-llāh, Allāhumma jannibnā-sh-shayṭāna wa jannibi-sh-shayṭāna mā razaqtanā',
    translation:
      'In the name of Allah. O Allah, keep Satan away from us, and keep Satan away from what You provide for us.',
    source: 'Sahih al-Bukhari 3271',
  },
  {
    id: 'family_newly_married',
    category: 'family',
    titleEn: 'For a newly married husband',
    arabic:
      'ٱللَّهُمَّ إِنِّي أَسْأَلُكَ خَيْرَهَا وَخَيْرَ مَا جَبَلْتَهَا عَلَيْهِ، وَأَعُوذُ بِكَ مِنْ شَرِّهَا، وَمِنْ شَرِّ مَا جَبَلْتَهَا عَلَيْهِ',
    transliteration:
      'Allāhumma innī asʾaluka khayrahā wa khayra mā jabaltahā ʿalayh, wa aʿūdhu bika min sharrihā, wa min sharri mā jabaltahā ʿalayh',
    translation:
      'O Allah, I ask You for the good in her and the good You have made part of her nature, and I seek refuge in You from the evil in her and the evil You have made part of her nature.',
    source: 'Sunan Abi Dawud 2160',
  },
  {
    id: 'family_child_plenty',
    category: 'family',
    titleEn: 'For a child — wealth, children and blessing',
    arabic:
      'ٱللَّهُمَّ أَكْثِرْ مَالَهُ وَوَلَدَهُ، وَبَارِكْ لَهُ فِيمَا أَعْطَيْتَهُ',
    transliteration:
      'Allāhumma akthir mālahu wa waladah, wa bārik lahu fīmā aʿṭaytah',
    translation:
      'O Allah, give him much wealth and many children, and bless him in what You have given him.',
    source: 'Sahih al-Bukhari 6378 — His dua ﷺ for Anas.',
  },
  {
    id: 'family_married_blessing',
    category: 'family',
    titleEn: 'For a newly married couple',
    arabic:
      'ٱللَّهُمَّ بَارِكْ لَهُمْ، وَبَارِكْ عَلَيْهِمْ',
    transliteration:
      'Allāhumma bārik lahum, wa bārik ʿalayhim',
    translation:
      'O Allah, bless them and send blessings upon them.',
    source: 'Sunan Ibn Majah 1906 — Graded ṣaḥīḥ by al-Albani and two others, weak by Zubair Ali Zai.',
  },
  {
    id: 'sickness_ask_healing',
    category: 'sickness',
    titleEn: 'For healing, at a sick person\'s side',
    arabic:
      'أَسْأَلُ ٱللَّهَ ٱلْعَظِيمَ رَبَّ ٱلْعَرْشِ ٱلْعَظِيمِ أَنْ يَشْفِيَكَ',
    transliteration:
      'Asʾalu-llāha-l-ʿaẓīma rabba-l-ʿarshi-l-ʿaẓīmi an yashfiyak',
    translation:
      'I ask Allah the Great, Lord of the Great Throne, to heal you.',
    source: 'Sunan Abi Dawud 3106',
    repeat: 7,
  },
  {
    id: 'sickness_longing_for_death',
    category: 'sickness',
    titleEn: 'When suffering makes one long for death',
    arabic:
      'ٱللَّهُمَّ أَحْيِنِي مَا كَانَتِ ٱلْحَيَاةُ خَيْرًا لِي، وَتَوَفَّنِي إِذَا كَانَتِ ٱلْوَفَاةُ خَيْرًا لِي',
    transliteration:
      'Allāhumma aḥyinī mā kānati-l-ḥayātu khayran lī, wa tawaffanī idhā kānati-l-wafātu khayran lī',
    translation:
      'O Allah, keep me alive as long as life is good for me, and take me when death is good for me.',
    source: 'Sahih al-Bukhari 5671 — Said instead of wishing for death.',
  },
  {
    id: 'sickness_near_death',
    category: 'sickness',
    titleEn: 'When death is near',
    arabic:
      'ٱللَّهُمَّ ٱغْفِرْ لِي وَٱرْحَمْنِي وَأَلْحِقْنِي بِٱلرَّفِيقِ ٱلْأَعْلَى',
    transliteration:
      'Allāhumma-ghfir lī wa-rḥamnī wa alḥiqnī bi-r-rafīqi-l-aʿlā',
    translation:
      'O Allah, forgive me, have mercy on me and join me with the highest company.',
    source: 'Jami at-Tirmidhi 3496',
  },
  {
    id: 'sickness_seeing_afflicted',
    category: 'sickness',
    titleEn: 'On seeing someone afflicted',
    arabic:
      'ٱلْحَمْدُ لِلَّهِ ٱلَّذِي عَافَانِي مِمَّا ٱبْتَلَاكَ بِهِ، وَفَضَّلَنِي عَلَى كَثِيرٍ مِمَّنْ خَلَقَ تَفْضِيلًا',
    transliteration:
      'Al-ḥamdu lillāhi-lladhī ʿāfānī mimmā-btalāka bih, wa faḍḍalanī ʿalā kathīrin mimman khalaqa tafḍīlā',
    translation:
      'Praise be to Allah, who has kept me safe from what He has tried you with, and has favoured me greatly over many of those He created.',
    source: 'Jami at-Tirmidhi 3432 — Said quietly, not for them to hear. Graded ṣaḥīḥ by al-Albani and Ahmad Shakir, weak by Zubair Ali Zai.',
  },
  {
    id: 'sickness_ruqyah_jibril',
    category: 'sickness',
    titleEn: 'Ruqyah — the words of Jibril',
    arabic:
      'بِٱسْمِ ٱللَّهِ أَرْقِيكَ، مِنْ كُلِّ شَيْءٍ يُؤْذِيكَ، مِنْ شَرِّ كُلِّ نَفْسٍ أَوْ عَيْنِ حَاسِدٍ، ٱللَّهُ يَشْفِيكَ، بِٱسْمِ ٱللَّهِ أَرْقِيكَ',
    transliteration:
      'Bi-smi-llāhi arqīk, min kulli shayʾin yuʾdhīk, min sharri kulli nafsin aw ʿayni ḥāsid, Allāhu yashfīk, bi-smi-llāhi arqīk',
    translation:
      'In the name of Allah I recite over you, from everything that harms you, from the evil of every soul or envious eye. May Allah heal you; in the name of Allah I recite over you.',
    source: 'Sahih Muslim 2186',
  },
  {
    id: 'sickness_ruqyah_cure',
    category: 'sickness',
    titleEn: 'Ruqyah — may He cure you of every illness',
    arabic:
      'بِٱسْمِ ٱللَّهِ يُبْرِيكَ، وَمِنْ كُلِّ دَاءٍ يَشْفِيكَ، وَمِنْ شَرِّ حَاسِدٍ إِذَا حَسَدَ، وَشَرِّ كُلِّ ذِي عَيْنٍ',
    transliteration:
      'Bi-smi-llāhi yubrīk, wa min kulli dāʾin yashfīk, wa min sharri ḥāsidin idhā ḥasad, wa sharri kulli dhī ʿayn',
    translation:
      'In the name of Allah: may He cure you, and heal you of every illness, and from the evil of an envier when he envies, and the evil of everyone with an evil eye.',
    source: 'Sahih Muslim 2185',
  },
  {
    id: 'sickness_our_earth',
    category: 'sickness',
    titleEn: 'Ruqyah — for a sore or a wound',
    arabic:
      'بِٱسْمِ ٱللَّهِ، تُرْبَةُ أَرْضِنَا بِرِيقَةِ بَعْضِنَا، لِيُشْفَى بِهِ سَقِيمُنَا، بِإِذْنِ رَبِّنَا',
    transliteration:
      'Bi-smi-llāh, turbatu arḍinā bi-rīqati baʿḍinā, li-yushfā bihi saqīmunā, bi-idhni rabbinā',
    translation:
      'In the name of Allah: the soil of our earth, with the saliva of one of us, so that our sick one is healed by it, with our Lord\'s leave.',
    source: 'Sahih Muslim 2194 — The Prophet ﷺ said it with a finger he had set on the ground.',
  },
  {
    id: 'sickness_heal_servant',
    category: 'sickness',
    titleEn: 'For a sick person — heal Your servant',
    arabic:
      'ٱللَّهُمَّ ٱشْفِ عَبْدَكَ، يَنْكَأُ لَكَ عَدُوًّا أَوْ يَمْشِي لَكَ إِلَى جَنَازَةٍ',
    transliteration:
      'Allāhumma-shfi ʿabdak, yankaʾu laka ʿaduwwan aw yamshī laka ilā janāzah',
    translation:
      'O Allah, heal Your servant, that he may strike an enemy for You or walk to a funeral for You.',
    source: 'Sunan Abi Dawud 3107',
  },
  {
    id: 'sickness_throes',
    category: 'sickness',
    titleEn: 'In the throes of death',
    arabic:
      'ٱللَّهُمَّ أَعِنِّي عَلَى غَمَرَاتِ ٱلْمَوْتِ',
    transliteration:
      'Allāhumma aʿinnī ʿalā ghamarāti-l-mawt',
    translation:
      'O Allah, help me through the throes of death.',
    source: 'Jami at-Tirmidhi 978 — Graded ḥasan by Zubair Ali Zai, weak by al-Albani and Ahmad Shakir.',
  },
  {
    id: 'sickness_wipe_away',
    category: 'sickness',
    titleEn: 'Take away the harm',
    arabic:
      'ٱمْسَحِ ٱلْبَاسَ رَبَّ ٱلنَّاسِ، بِيَدِكَ ٱلشِّفَاءُ، لَا كَاشِفَ لَهُ إِلَّا أَنْتَ',
    transliteration:
      'Imsaḥi-l-bāsa rabba-n-nās, bi-yadika-sh-shifāʾ, lā kāshifa lahu illā ant',
    translation:
      'Wipe away the harm, Lord of mankind. Healing is in Your hand; none removes it but You.',
    source: 'Sahih al-Bukhari 5744',
  },
  {
    id: 'funeral_prayer_forgive',
    category: 'funeral',
    titleEn: 'In the funeral prayer — forgive him',
    arabic:
      'ٱللَّهُمَّ ٱغْفِرْ لَهُ وَٱرْحَمْهُ وَٱعْفُ عَنْهُ وَعَافِهِ وَأَكْرِمْ نُزُلَهُ وَوَسِّعْ مُدْخَلَهُ، وَٱغْسِلْهُ بِمَاءٍ وَثَلْجٍ وَبَرَدٍ، وَنَقِّهِ مِنَ ٱلْخَطَايَا، كَمَا يُنَقَّى ٱلثَّوْبُ ٱلْأَبْيَضُ مِنَ ٱلدَّنَسِ، وَأَبْدِلْهُ دَارًا خَيْرًا مِنْ دَارِهِ، وَأَهْلًا خَيْرًا مِنْ أَهْلِهِ، وَزَوْجًا خَيْرًا مِنْ زَوْجِهِ، وَقِهِ فِتْنَةَ ٱلْقَبْرِ وَعَذَابَ ٱلنَّارِ',
    transliteration:
      'Allāhumma-ghfir lahu wa-rḥamhu wa-ʿfu ʿanhu wa ʿāfihi wa akrim nuzulahu wa wassiʿ mudkhalah, wa-ghsilhu bi-māʾin wa thaljin wa barad, wa naqqihi mina-l-khaṭāyā, ka-mā yunaqqā-th-thawbu-l-abyaḍu mina-d-danas, wa abdilhu dāran khayran min dārih, wa ahlan khayran min ahlih, wa zawjan khayran min zawjih, wa qihi fitnata-l-qabri wa ʿadhāba-n-nār',
    translation:
      'O Allah, forgive him and have mercy on him, pardon him and keep him safe. Honour his resting place and widen his entrance. Wash him with water, snow and hail, and clean him of sins as a white garment is cleaned of dirt. Give him a home better than his home, a family better than his family and a spouse better than his spouse. Shield him from the trial of the grave and the punishment of the Fire.',
    source: 'Sahih Muslim 963',
  },
  {
    id: 'funeral_prayer_living_dead',
    category: 'funeral',
    titleEn: 'In the funeral prayer — our living and our dead',
    arabic:
      'ٱللَّهُمَّ ٱغْفِرْ لِحَيِّنَا وَمَيِّتِنَا وَصَغِيرِنَا وَكَبِيرِنَا وَذَكَرِنَا وَأُنْثَانَا وَشَاهِدِنَا وَغَائِبِنَا، ٱللَّهُمَّ مَنْ أَحْيَيْتَهُ مِنَّا فَأَحْيِهِ عَلَى ٱلْإِيمَانِ، وَمَنْ تَوَفَّيْتَهُ مِنَّا فَتَوَفَّهُ عَلَى ٱلْإِسْلَامِ، ٱللَّهُمَّ لَا تَحْرِمْنَا أَجْرَهُ، وَلَا تُضِلَّنَا بَعْدَهُ',
    transliteration:
      'Allāhumma-ghfir li-ḥayyinā wa mayyitinā wa ṣaghīrinā wa kabīrinā wa dhakarinā wa unthānā wa shāhidinā wa ghāʾibinā, Allāhumma man aḥyaytahu minnā fa aḥyihi ʿalā-l-īmān, wa man tawaffaytahu minnā fa tawaffahu ʿalā-l-islām, Allāhumma lā taḥrimnā ajrah, wa lā tuḍillanā baʿdah',
    translation:
      'O Allah, forgive our living and our dead, our young and our old, our men and our women, those of us present and those absent. O Allah, whoever of us You keep alive, keep him alive in faith, and whoever of us You take, take him in Islam. O Allah, do not deprive us of his reward and do not let us go astray after him.',
    source: 'Sunan Abi Dawud 3201',
  },
  {
    id: 'funeral_closing_eyes',
    category: 'funeral',
    titleEn: 'On closing the eyes of the dead',
    arabic:
      'ٱللَّهُمَّ ٱغْفِرْ لِأَبِي سَلَمَةَ، وَٱرْفَعْ دَرَجَتَهُ فِي ٱلْمَهْدِيِّينَ، وَٱخْلُفْهُ فِي عَقِبِهِ فِي ٱلْغَابِرِينَ، وَٱغْفِرْ لَنَا وَلَهُ يَا رَبَّ ٱلْعَالَمِينَ، وَٱفْسَحْ لَهُ فِي قَبْرِهِ وَنَوِّرْ لَهُ فِيهِ',
    transliteration:
      'Allāhumma-ghfir li-Abī Salamah, wa-rfaʿ darajatahu fī-l-mahdiyyīn, wa-khlufhu fī ʿaqibihi fī-l-ghābirīn, wa-ghfir lanā wa lahu yā rabba-l-ʿālamīn, wa-fsaḥ lahu fī qabrihi wa nawwir lahu fīh',
    translation:
      'O Allah, forgive Abu Salamah, raise his rank among the rightly guided, and take his place in caring for those he leaves behind. Forgive us and him, O Lord of the worlds. Make his grave wide and give him light in it.',
    source: 'Sahih Muslim 920 — Said by the Prophet ﷺ for Abu Salamah; name the one who has died.',
  },
  {
    id: 'funeral_lowering',
    category: 'funeral',
    titleEn: 'On lowering the dead into the grave',
    arabic:
      'بِسْمِ ٱللَّهِ وَعَلَى سُنَّةِ رَسُولِ ٱللَّهِ',
    transliteration:
      'Bismi-llāhi wa ʿalā sunnati rasūli-llāh',
    translation:
      'In the name of Allah, and upon the sunnah of the Messenger of Allah.',
    source: 'Sunan Abi Dawud 3213',
  },
  {
    id: 'funeral_calamity',
    category: 'funeral',
    titleEn: 'In a loss — replace it with better',
    arabic:
      'إِنَّا لِلَّهِ وَإِنَّا إِلَيْهِ رَاجِعُونَ، ٱللَّهُمَّ أْجُرْنِي فِي مُصِيبَتِي وَأَخْلِفْ لِي خَيْرًا مِنْهَا',
    transliteration:
      'Innā lillāhi wa innā ilayhi rājiʿūn, Allāhumma-ʾjurnī fī muṣībatī wa akhlif lī khayran minhā',
    translation:
      'We belong to Allah and to Him we return. O Allah, reward me in my loss and give me something better in its place.',
    source: 'Sahih Muslim 918',
  },
  {
    id: 'funeral_good_outcome',
    category: 'funeral',
    titleEn: 'When someone dies — and give me something good after',
    arabic:
      'ٱللَّهُمَّ ٱغْفِرْ لِي وَلَهُ، وَأَعْقِبْنِي مِنْهُ عُقْبَى حَسَنَةً',
    transliteration:
      'Allāhumma-ghfir lī wa lah, wa aʿqibnī minhu ʿuqbā ḥasanah',
    translation:
      'O Allah, forgive me and him, and give me a good outcome after him.',
    source: 'Sahih Muslim 919',
  },
  {
    id: 'funeral_her_lord',
    category: 'funeral',
    titleEn: 'In the funeral prayer — You are her Lord',
    arabic:
      'ٱللَّهُمَّ أَنْتَ رَبُّهَا، وَأَنْتَ خَلَقْتَهَا، وَأَنْتَ هَدَيْتَهَا لِلْإِسْلَامِ، وَأَنْتَ قَبَضْتَ رُوحَهَا، وَأَنْتَ أَعْلَمُ بِسِرِّهَا وَعَلَانِيَتِهَا، جِئْنَاكَ شُفَعَاءَ، فَٱغْفِرْ لَهُ',
    transliteration:
      'Allāhumma anta rabbuhā, wa anta khalaqtahā, wa anta hadaytahā li-l-islām, wa anta qabaḍta rūḥahā, wa anta aʿlamu bi-sirrihā wa ʿalāniyatihā, jiʾnāka shufaʿāʾ, fa-ghfir lah',
    translation:
      'O Allah, You are her Lord. You created her, You guided her to Islam and You took her soul, and You know best what she hid and what she showed. We have come to You to intercede, so forgive the one who has died.',
    source: 'Sunan Abi Dawud 3200 — Graded ḥasan by Zubair Ali Zai, weak by al-Albani and Muhyi al-Din Abd al-Hamid.',
  },
  {
    id: 'funeral_in_your_care',
    category: 'funeral',
    titleEn: 'In the funeral prayer — in Your care',
    arabic:
      'ٱللَّهُمَّ إِنَّ فُلَانَ بْنَ فُلَانٍ فِي ذِمَّتِكَ وَحَبْلِ جِوَارِكَ، فَقِهِ مِنْ فِتْنَةِ ٱلْقَبْرِ وَعَذَابِ ٱلنَّارِ، وَأَنْتَ أَهْلُ ٱلْوَفَاءِ وَٱلْحَقِّ، فَٱغْفِرْ لَهُ وَٱرْحَمْهُ، إِنَّكَ أَنْتَ ٱلْغَفُورُ ٱلرَّحِيمُ',
    transliteration:
      'Allāhumma inna fulāna-bna fulānin fī dhimmatika wa ḥabli jiwārik, fa qihi min fitnati-l-qabri wa ʿadhābi-n-nār, wa anta ahlu-l-wafāʾi wa-l-ḥaqq, fa-ghfir lahu wa-rḥamh, innaka anta-l-ghafūru-r-raḥīm',
    translation:
      'O Allah, so-and-so, son of so-and-so, is in Your care and under the bond of Your protection. Shield him from the trial of the grave and the punishment of the Fire. You keep Your word and You are true. Forgive him and have mercy on him; You are the Forgiving, the Merciful.',
    source: 'Sunan Ibn Majah 1499 — The two names stand where it says "so-and-so".',
  },
  {
    id: 'funeral_your_servant',
    category: 'funeral',
    titleEn: 'In the funeral prayer — he is Your servant',
    arabic:
      'ٱللَّهُمَّ إِنَّهُ عَبْدُكَ وَٱبْنُ عَبْدِكَ وَٱبْنُ أَمَتِكَ، كَانَ يَشْهَدُ أَنْ لَا إِلَٰهَ إِلَّا أَنْتَ وَأَنَّ مُحَمَّدًا عَبْدُكَ وَرَسُولُكَ، وَأَنْتَ أَعْلَمُ بِهِ، ٱللَّهُمَّ إِنْ كَانَ مُحْسِنًا فَزِدْ فِي إِحْسَانِهِ، وَإِنْ كَانَ مُسِيئًا فَتَجَاوَزْ عَنْ سَيِّئَاتِهِ، ٱللَّهُمَّ لَا تَحْرِمْنَا أَجْرَهُ، وَلَا تَفْتِنَّا بَعْدَهُ',
    transliteration:
      'Allāhumma innahu ʿabduka wa-bnu ʿabdika wa-bnu amatik, kāna yashhadu an lā ilāha illā anta wa anna Muḥammadan ʿabduka wa rasūluk, wa anta aʿlamu bih, Allāhumma in kāna muḥsinan fa zid fī iḥsānih, wa in kāna musīʾan fa tajāwaz ʿan sayyiʾātih, Allāhumma lā taḥrimnā ajrah, wa lā taftinnā baʿdah',
    translation:
      'O Allah, he is Your servant, the son of Your servant and the son of Your handmaid. He bore witness that there is no god but You and that Muhammad is Your servant and Your messenger, and You know him best. O Allah, if he did good, increase him in good; and if he did wrong, pass over his wrongs. O Allah, do not keep his reward from us, and do not put us to trial after him.',
    source: 'Muwatta Malik 536 — Said by Abu Hurayrah.',
  },
  {
    id: 'funeral_child',
    category: 'funeral',
    titleEn: 'In the funeral prayer for a child',
    arabic:
      'ٱللَّهُمَّ أَعِذْهُ مِنْ عَذَابِ ٱلْقَبْرِ',
    transliteration:
      'Allāhumma aʿidhhu min ʿadhābi-l-qabr',
    translation:
      'O Allah, give him refuge from the punishment of the grave.',
    source: 'Muwatta Malik 537 — Said by Abu Hurayrah.',
  },
  {
    id: 'funeral_graves_mercy',
    category: 'funeral',
    titleEn: 'Visiting the graves — mercy on those gone and those to come',
    arabic:
      'ٱلسَّلَامُ عَلَى أَهْلِ ٱلدِّيَارِ مِنَ ٱلْمُؤْمِنِينَ وَٱلْمُسْلِمِينَ، وَيَرْحَمُ ٱللَّهُ ٱلْمُسْتَقْدِمِينَ مِنَّا وَٱلْمُسْتَأْخِرِينَ، وَإِنَّا إِنْ شَاءَ ٱللَّهُ بِكُمْ لَلَاحِقُونَ',
    transliteration:
      'As-salāmu ʿalā ahli-d-diyāri mina-l-muʾminīna wa-l-muslimīn, wa yarḥamu-llāhu-l-mustaqdimīna minnā wa-l-mustaʾkhirīn, wa innā in shāʾa-llāhu bi-kum la-lāḥiqūn',
    translation:
      'Peace be upon the people of these dwellings, the believers and the Muslims. May Allah have mercy on those of us who have gone ahead and those who come after. If Allah wills, we shall join you.',
    source: 'Sahih Muslim 974',
  },
  {
    id: 'weather_asking_rain',
    category: 'weather',
    titleEn: 'Asking for rain',
    arabic:
      'ٱللَّهُمَّ أَغِثْنَا',
    transliteration:
      'Allāhumma aghithnā',
    translation:
      'O Allah, send us rain.',
    source: 'Sahih al-Bukhari 1014',
    repeat: 3,
  },
  {
    id: 'weather_too_much_rain',
    category: 'weather',
    titleEn: 'When the rain is too much',
    arabic:
      'ٱللَّهُمَّ حَوَالَيْنَا وَلَا عَلَيْنَا، ٱللَّهُمَّ عَلَى ٱلْآكَامِ وَٱلظِّرَابِ وَبُطُونِ ٱلْأَوْدِيَةِ وَمَنَابِتِ ٱلشَّجَرِ',
    transliteration:
      'Allāhumma ḥawālaynā wa lā ʿalaynā, Allāhumma ʿalā-l-ākāmi wa-ẓ-ẓirābi wa buṭūni-l-awdiyati wa manābiti-sh-shajar',
    translation:
      'O Allah, around us and not upon us. O Allah, on the hills and the small mountains, in the valleys and where the trees grow.',
    source: 'Sahih al-Bukhari 1014',
  },
  {
    id: 'weather_new_moon',
    category: 'weather',
    titleEn: 'On seeing the new moon',
    arabic:
      'ٱللَّهُمَّ أَهْلِلْهُ عَلَيْنَا بِٱلْيُمْنِ وَٱلْإِيمَانِ وَٱلسَّلَامَةِ وَٱلْإِسْلَامِ، رَبِّي وَرَبُّكَ ٱللَّهُ',
    transliteration:
      'Allāhumma ahlilhu ʿalaynā bi-l-yumni wa-l-īmāni wa-s-salāmati wa-l-islām, rabbī wa rabbuka-llāh',
    translation:
      'O Allah, bring this new moon over us with blessing and faith, with safety and Islam. My Lord and your Lord is Allah.',
    source: 'Jami at-Tirmidhi 3451 — Graded ṣaḥīḥ by al-Albani and Ahmad Shakir, weak by Zubair Ali Zai.',
  },
  {
    id: 'weather_rain_helpful',
    category: 'weather',
    titleEn: 'Asking for rain — rain that helps',
    arabic:
      'ٱللَّهُمَّ ٱسْقِنَا غَيْثًا مُغِيثًا، مَرِيئًا مَرِيعًا، نَافِعًا غَيْرَ ضَارٍّ، عَاجِلًا غَيْرَ آجِلٍ',
    transliteration:
      'Allāhumma-sqinā ghaythan mughīthā, marīʾan marīʿā, nāfiʿan ghayra ḍārr, ʿājilan ghayra ājil',
    translation:
      'O Allah, give us rain that comes to our aid, wholesome, making things grow, bringing benefit and not harm, soon and not late.',
    source: 'Sunan Abi Dawud 1169',
  },
  {
    id: 'weather_rain_sermon',
    category: 'weather',
    titleEn: 'Asking for rain — You are the Rich, we are the poor',
    arabic:
      'ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَالَمِينَ، ٱلرَّحْمَنِ ٱلرَّحِيمِ، مَلِكِ يَوْمِ ٱلدِّينِ، لَا إِلَٰهَ إِلَّا ٱللَّهُ يَفْعَلُ مَا يُرِيدُ، ٱللَّهُمَّ أَنْتَ ٱللَّهُ، لَا إِلَٰهَ إِلَّا أَنْتَ ٱلْغَنِيُّ وَنَحْنُ ٱلْفُقَرَاءُ، أَنْزِلْ عَلَيْنَا ٱلْغَيْثَ، وَٱجْعَلْ مَا أَنْزَلْتَ لَنَا قُوَّةً وَبَلَاغًا إِلَى حِينٍ',
    transliteration:
      'Al-ḥamdu lillāhi rabbi-l-ʿālamīn, ar-raḥmāni-r-raḥīm, maliki yawmi-d-dīn, lā ilāha illa-llāhu yafʿalu mā yurīd, Allāhumma anta-llāh, lā ilāha illā anta-l-ghaniyyu wa naḥnu-l-fuqarāʾ, anzil ʿalaynā-l-ghayth, wa-jʿal mā anzalta lanā quwwatan wa balāghan ilā ḥīn',
    translation:
      'Praise be to Allah, Lord of the worlds, the Most Merciful, the Giver of mercy, King of the Day of Judgement. There is no god but Allah; He does what He wills. O Allah, You are Allah, there is no god but You, the Rich, and we are the poor. Send down rain upon us, and make what You send down a strength for us and enough for a time.',
    source: 'Sunan Abi Dawud 1173',
  },
  {
    id: 'weather_rain_servants',
    category: 'weather',
    titleEn: 'Asking for rain — for Your servants and animals',
    arabic:
      'ٱللَّهُمَّ ٱسْقِ عِبَادَكَ وَبَهَائِمَكَ، وَٱنْشُرْ رَحْمَتَكَ، وَأَحْيِ بَلَدَكَ ٱلْمَيِّتَ',
    transliteration:
      'Allāhumma-sqi ʿibādaka wa bahāʾimak, wa-nshur raḥmatak, wa aḥyi baladaka-l-mayyit',
    translation:
      'O Allah, give water to Your servants and Your animals, spread Your mercy, and bring Your dead land to life.',
    source: 'Sunan Abi Dawud 1176 — Graded ḥasan by al-Albani and Muhyi al-Din Abd al-Hamid, weak by Shuaib al-Arnaut and Zubair Ali Zai.',
  },
  {
    id: 'weather_cloud',
    category: 'weather',
    titleEn: 'On seeing a cloud approach',
    arabic:
      'ٱللَّهُمَّ إِنَّا نَعُوذُ بِكَ مِنْ شَرِّ مَا أُرْسِلَ بِهِ',
    transliteration:
      'Allāhumma innā naʿūdhu bika min sharri mā ursila bih',
    translation:
      'O Allah, we seek refuge in You from the evil of what it has been sent with.',
    source: 'Sunan Ibn Majah 3889',
  },
  {
    id: 'forgiveness_all_wrongs',
    category: 'forgiveness',
    titleEn: 'Forgive me my wrongs and my ignorance',
    arabic:
      'ٱللَّهُمَّ ٱغْفِرْ لِي خَطِيئَتِي وَجَهْلِي وَإِسْرَافِي فِي أَمْرِي وَمَا أَنْتَ أَعْلَمُ بِهِ مِنِّي، ٱللَّهُمَّ ٱغْفِرْ لِي جِدِّي وَهَزْلِي وَخَطَئِي وَعَمْدِي، وَكُلُّ ذَلِكَ عِنْدِي، ٱللَّهُمَّ ٱغْفِرْ لِي مَا قَدَّمْتُ وَمَا أَخَّرْتُ، وَمَا أَسْرَرْتُ وَمَا أَعْلَنْتُ وَمَا أَنْتَ أَعْلَمُ بِهِ مِنِّي، أَنْتَ ٱلْمُقَدِّمُ وَأَنْتَ ٱلْمُؤَخِّرُ، وَأَنْتَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ',
    transliteration:
      'Allāhumma-ghfir lī khaṭīʾatī wa jahlī wa isrāfī fī amrī wa mā anta aʿlamu bihi minnī, Allāhumma-ghfir lī jiddī wa hazlī wa khaṭaʾī wa ʿamdī, wa kullu dhālika ʿindī, Allāhumma-ghfir lī mā qaddamtu wa mā akhkhart, wa mā asrartu wa mā aʿlantu wa mā anta aʿlamu bihi minnī, anta-l-muqaddimu wa anta-l-muʾakhkhir, wa anta ʿalā kulli shayʾin qadīr',
    translation:
      'O Allah, forgive me my wrongs, my ignorance, my excess in my affairs and what You know better than I. O Allah, forgive me what I did in earnest and in jest, in error and on purpose; all of that is in me. O Allah, forgive me what I have sent ahead and what I have left behind, what I have hidden and what I have shown, and what You know better than I. You bring forward and You hold back, and You are able to do all things.',
    source: 'Sahih Muslim 2719',
  },
  {
    id: 'forgiveness_accept_repentance',
    category: 'forgiveness',
    titleEn: 'Forgive me and accept my repentance',
    arabic:
      'رَبِّ ٱغْفِرْ لِي وَتُبْ عَلَيَّ، إِنَّكَ أَنْتَ ٱلتَّوَّابُ ٱلرَّحِيمُ',
    transliteration:
      'Rabbi-ghfir lī wa tub ʿalayy, innaka anta-t-tawwābu-r-raḥīm',
    translation:
      'My Lord, forgive me and accept my repentance. You are the Accepter of repentance, the Merciful.',
    source: 'Sunan Abi Dawud 1516 — Counted a hundred times in one sitting.',
    repeat: 100,
  },
  {
    id: 'forgiveness_glory_often',
    category: 'forgiveness',
    titleEn: 'Glory, praise and asking forgiveness',
    arabic:
      'سُبْحَانَكَ وَبِحَمْدِكَ، أَسْتَغْفِرُكَ وَأَتُوبُ إِلَيْكَ',
    transliteration:
      'Subḥānaka wa bi-ḥamdik, astaghfiruka wa atūbu ilayk',
    translation:
      'Glory be to You, and praise. I ask Your forgiveness and turn to You in repentance.',
    source: 'Sahih Muslim 484 — The Prophet ﷺ said it often before his death.',
  },
  {
    id: 'protection_knowledge_heart',
    category: 'protection',
    titleEn: 'Refuge from knowledge that does not benefit',
    arabic:
      'ٱللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ ٱلْعَجْزِ وَٱلْكَسَلِ وَٱلْجُبْنِ وَٱلْبُخْلِ وَٱلْهَرَمِ وَعَذَابِ ٱلْقَبْرِ، ٱللَّهُمَّ آتِ نَفْسِي تَقْوَاهَا وَزَكِّهَا، أَنْتَ خَيْرُ مَنْ زَكَّاهَا، أَنْتَ وَلِيُّهَا وَمَوْلَاهَا، ٱللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنْ عِلْمٍ لَا يَنْفَعُ، وَمِنْ قَلْبٍ لَا يَخْشَعُ، وَمِنْ نَفْسٍ لَا تَشْبَعُ، وَمِنْ دَعْوَةٍ لَا يُسْتَجَابُ لَهَا',
    transliteration:
      'Allāhumma innī aʿūdhu bika mina-l-ʿajzi wa-l-kasali wa-l-jubni wa-l-bukhli wa-l-harami wa ʿadhābi-l-qabr, Allāhumma āti nafsī taqwāhā wa zakkihā, anta khayru man zakkāhā, anta waliyyuhā wa mawlāhā, Allāhumma innī aʿūdhu bika min ʿilmin lā yanfaʿ, wa min qalbin lā yakhshaʿ, wa min nafsin lā tashbaʿ, wa min daʿwatin lā yustajābu lahā',
    translation:
      'O Allah, I seek refuge in You from inability, laziness, cowardice, miserliness, old age and the punishment of the grave. O Allah, give my soul its taqwa and purify it; You are the best to purify it, You are its Guardian and its Master. O Allah, I seek refuge in You from knowledge that does not benefit, a heart that is not humble, a soul that is never satisfied and a dua that is not answered.',
    source: 'Sahih Muslim 2722',
  },
  {
    id: 'protection_loss_of_favour',
    category: 'protection',
    titleEn: 'Refuge from the loss of Your favour',
    arabic:
      'ٱللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنْ زَوَالِ نِعْمَتِكَ، وَتَحَوُّلِ عَافِيَتِكَ، وَفُجَاءَةِ نِقْمَتِكَ، وَجَمِيعِ سَخَطِكَ',
    transliteration:
      'Allāhumma innī aʿūdhu bika min zawāli niʿmatik, wa taḥawwuli ʿāfiyatik, wa fujāʾati niqmatik, wa jamīʿi sakhaṭik',
    translation:
      'O Allah, I seek refuge in You from the loss of Your favour, the turning away of the well-being You give, the suddenness of Your punishment and all that angers You.',
    source: 'Sahih Muslim 2739',
  },
  {
    id: 'protection_what_i_did',
    category: 'protection',
    titleEn: 'Refuge from what I have done',
    arabic:
      'ٱللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنْ شَرِّ مَا عَمِلْتُ وَشَرِّ مَا لَمْ أَعْمَلْ',
    transliteration:
      'Allāhumma innī aʿūdhu bika min sharri mā ʿamiltu wa sharri mā lam aʿmal',
    translation:
      'O Allah, I seek refuge in You from the evil of what I have done and the evil of what I have not done.',
    source: 'Sahih Muslim 2716',
  },
  {
    id: 'protection_bad_character',
    category: 'protection',
    titleEn: 'Refuge from bad character',
    arabic:
      'ٱللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنْ مُنْكَرَاتِ ٱلْأَخْلَاقِ وَٱلْأَعْمَالِ وَٱلْأَهْوَاءِ',
    transliteration:
      'Allāhumma innī aʿūdhu bika min munkarāti-l-akhlāqi wa-l-aʿmāli wa-l-ahwāʾ',
    translation:
      'O Allah, I seek refuge in You from bad character, bad deeds and bad desires.',
    source: 'Jami at-Tirmidhi 3591',
  },
  {
    id: 'protection_hearing_sight',
    category: 'protection',
    titleEn: 'Refuge from the evil of hearing, sight and tongue',
    arabic:
      'ٱللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنْ شَرِّ سَمْعِي، وَمِنْ شَرِّ بَصَرِي، وَمِنْ شَرِّ لِسَانِي، وَمِنْ شَرِّ قَلْبِي، وَمِنْ شَرِّ مَنِيِّي',
    transliteration:
      'Allāhumma innī aʿūdhu bika min sharri samʿī, wa min sharri baṣarī, wa min sharri lisānī, wa min sharri qalbī, wa min sharri maniyyī',
    translation:
      'O Allah, I seek refuge in You from the evil of my hearing, the evil of my sight, the evil of my tongue, the evil of my heart and the evil of my desire.',
    source: 'Sunan Abi Dawud 1551',
  },
  {
    id: 'protection_poverty',
    category: 'protection',
    titleEn: 'Refuge from poverty and from wronging others',
    arabic:
      'ٱللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ ٱلْفَقْرِ وَٱلْقِلَّةِ وَٱلذِّلَّةِ، وَأَعُوذُ بِكَ مِنْ أَنْ أَظْلِمَ أَوْ أُظْلَمَ',
    transliteration:
      'Allāhumma innī aʿūdhu bika mina-l-faqri wa-l-qillati wa-dh-dhillah, wa aʿūdhu bika min an aẓlima aw uẓlam',
    translation:
      'O Allah, I seek refuge in You from poverty, scarcity and humiliation, and I seek refuge in You from wronging others or being wronged.',
    source: 'Sunan Abi Dawud 1544',
  },
  {
    id: 'protection_hunger',
    category: 'protection',
    titleEn: 'Refuge from hunger and from betrayal',
    arabic:
      'ٱللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ ٱلْجُوعِ فَإِنَّهُ بِئْسَ ٱلضَّجِيعُ، وَأَعُوذُ بِكَ مِنَ ٱلْخِيَانَةِ فَإِنَّهَا بِئْسَتِ ٱلْبِطَانَةُ',
    transliteration:
      'Allāhumma innī aʿūdhu bika mina-l-jūʿi fa innahu biʾsa-ḍ-ḍajīʿ, wa aʿūdhu bika mina-l-khiyānati fa innahā biʾsati-l-biṭānah',
    translation:
      'O Allah, I seek refuge in You from hunger, for it is a bad bedfellow, and I seek refuge in You from betrayal, for it is a bad companion of the heart.',
    source: 'Sunan Abi Dawud 1547 — Graded ḥasan by al-Albani and Muhyi al-Din Abd al-Hamid, weak by Zubair Ali Zai.',
  },
  {
    id: 'protection_illnesses',
    category: 'protection',
    titleEn: 'Refuge from serious illness',
    arabic:
      'ٱللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ ٱلْبَرَصِ وَٱلْجُنُونِ وَٱلْجُذَامِ وَمِنْ سَيِّئِ ٱلْأَسْقَامِ',
    transliteration:
      'Allāhumma innī aʿūdhu bika mina-l-baraṣi wa-l-junūni wa-l-judhāmi wa min sayyiʾi-l-asqām',
    translation:
      'O Allah, I seek refuge in You from skin disease, madness, leprosy and evil illnesses.',
    source: 'Sunan Abi Dawud 1554 — Graded ṣaḥīḥ by al-Albani and two others, weak by Zubair Ali Zai.',
  },
  {
    id: 'protection_disbelief_poverty',
    category: 'protection',
    titleEn: 'Refuge from disbelief and poverty',
    arabic:
      'ٱللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ ٱلْكُفْرِ وَٱلْفَقْرِ وَعَذَابِ ٱلْقَبْرِ',
    transliteration:
      'Allāhumma innī aʿūdhu bika mina-l-kufri wa-l-faqri wa ʿadhābi-l-qabr',
    translation:
      'O Allah, I seek refuge in You from disbelief, poverty and the punishment of the grave.',
    source: 'Sunan an-Nasai 1347',
  },
  {
    id: 'protection_sudden_death',
    category: 'protection',
    titleEn: 'Refuge from a violent death',
    arabic:
      'ٱللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ ٱلْهَدْمِ، وَأَعُوذُ بِكَ مِنَ ٱلتَّرَدِّي، وَأَعُوذُ بِكَ مِنَ ٱلْغَرَقِ وَٱلْحَرَقِ وَٱلْهَرَمِ، وَأَعُوذُ بِكَ أَنْ يَتَخَبَّطَنِي ٱلشَّيْطَانُ عِنْدَ ٱلْمَوْتِ، وَأَعُوذُ بِكَ أَنْ أَمُوتَ فِي سَبِيلِكَ مُدْبِرًا، وَأَعُوذُ بِكَ أَنْ أَمُوتَ لَدِيغًا',
    transliteration:
      'Allāhumma innī aʿūdhu bika mina-l-hadm, wa aʿūdhu bika mina-t-taraddī, wa aʿūdhu bika mina-l-gharaqi wa-l-ḥaraqi wa-l-haram, wa aʿūdhu bika an yatakhabbaṭanī-sh-shayṭānu ʿinda-l-mawt, wa aʿūdhu bika an amūta fī sabīlika mudbirā, wa aʿūdhu bika an amūta ladīghā',
    translation:
      'O Allah, I seek refuge in You from being crushed, I seek refuge in You from falling, and I seek refuge in You from drowning, burning and decrepitude. I seek refuge in You from Satan confusing me at death, I seek refuge in You from dying while fleeing from Your path, and I seek refuge in You from dying of a sting.',
    source: 'Sunan Abi Dawud 1552',
  },
  {
    id: 'protection_going_out',
    category: 'protection',
    titleEn: 'Going out — from straying and from wronging',
    arabic:
      'ٱللَّهُمَّ أَعُوذُ بِكَ أَنْ أَضِلَّ أَوْ أُضَلَّ، أَوْ أَزِلَّ أَوْ أُزَلَّ، أَوْ أَظْلِمَ أَوْ أُظْلَمَ، أَوْ أَجْهَلَ أَوْ يُجْهَلَ عَلَيَّ',
    transliteration:
      'Allāhumma aʿūdhu bika an aḍilla aw uḍall, aw azilla aw uzall, aw aẓlima aw uẓlam, aw ajhala aw yujhala ʿalayy',
    translation:
      'O Allah, I seek refuge in You from straying or being led astray, from slipping or being made to slip, from wronging or being wronged, and from acting ignorantly or being treated with ignorance.',
    source: 'Sunan Abi Dawud 5094 — Graded ṣaḥīḥ by al-Albani and two others, weak by Zubair Ali Zai.',
  },
  {
    id: 'protection_overpowered',
    category: 'protection',
    titleEn: 'Refuge from being overcome by debt or an enemy',
    arabic:
      'ٱللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنْ غَلَبَةِ ٱلدَّيْنِ، وَغَلَبَةِ ٱلْعَدُوِّ، وَشَمَاتَةِ ٱلْأَعْدَاءِ',
    transliteration:
      'Allāhumma innī aʿūdhu bika min ghalabati-d-dayn, wa ghalabati-l-ʿaduww, wa shamātati-l-aʿdāʾ',
    translation:
      'O Allah, I seek refuge in You from being overcome by debt, from being overcome by an enemy, and from the gloating of enemies.',
    source: 'Sunan an-Nasai 5475',
  },
  {
    id: 'protection_laziness_sin',
    category: 'protection',
    titleEn: 'Refuge from laziness, sin and every trial',
    arabic:
      'ٱللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ ٱلْكَسَلِ وَٱلْهَرَمِ وَٱلْمَأْثَمِ وَٱلْمَغْرَمِ، وَمِنْ فِتْنَةِ ٱلْقَبْرِ وَعَذَابِ ٱلْقَبْرِ، وَمِنْ فِتْنَةِ ٱلنَّارِ وَعَذَابِ ٱلنَّارِ، وَمِنْ شَرِّ فِتْنَةِ ٱلْغِنَى، وَأَعُوذُ بِكَ مِنْ فِتْنَةِ ٱلْفَقْرِ، وَأَعُوذُ بِكَ مِنْ فِتْنَةِ ٱلْمَسِيحِ ٱلدَّجَّالِ، ٱللَّهُمَّ ٱغْسِلْ عَنِّي خَطَايَايَ بِمَاءِ ٱلثَّلْجِ وَٱلْبَرَدِ، وَنَقِّ قَلْبِي مِنَ ٱلْخَطَايَا، كَمَا نَقَّيْتَ ٱلثَّوْبَ ٱلْأَبْيَضَ مِنَ ٱلدَّنَسِ، وَبَاعِدْ بَيْنِي وَبَيْنَ خَطَايَايَ، كَمَا بَاعَدْتَ بَيْنَ ٱلْمَشْرِقِ وَٱلْمَغْرِبِ',
    transliteration:
      'Allāhumma innī aʿūdhu bika mina-l-kasali wa-l-harami wa-l-maʾthami wa-l-maghram, wa min fitnati-l-qabri wa ʿadhābi-l-qabr, wa min fitnati-n-nāri wa ʿadhābi-n-nār, wa min sharri fitnati-l-ghinā, wa aʿūdhu bika min fitnati-l-faqr, wa aʿūdhu bika min fitnati-l-masīḥi-d-dajjāl, Allāhumma-ghsil ʿannī khaṭāyāya bi-māʾi-th-thalji wa-l-barad, wa naqqi qalbī mina-l-khaṭāyā, ka-mā naqqayta-th-thawba-l-abyaḍa mina-d-danas, wa bāʿid baynī wa bayna khaṭāyāy, ka-mā bāʿadta bayna-l-mashriqi wa-l-maghrib',
    translation:
      'O Allah, I seek refuge in You from laziness, decrepit age, sin and debt; from the trial of the grave and the punishment of the grave; from the trial of the Fire and the punishment of the Fire; and from the evil of the trial of wealth. I seek refuge in You from the trial of poverty, and I seek refuge in You from the trial of the False Messiah. O Allah, wash my sins off me with the water of snow and hail, clean my heart of sins as You clean a white garment of dirt, and set me as far from my sins as You have set the east from the west.',
    source: 'Sahih al-Bukhari 6368',
  },
  {
    id: 'protection_jibril_fire',
    category: 'protection',
    titleEn: 'Lord of Jibril — refuge from the Fire',
    arabic:
      'ٱللَّهُمَّ رَبَّ جِبْرَائِيلَ وَمِيكَائِيلَ، وَرَبَّ إِسْرَافِيلَ، أَعُوذُ بِكَ مِنْ حَرِّ ٱلنَّارِ، وَمِنْ عَذَابِ ٱلْقَبْرِ',
    transliteration:
      'Allāhumma rabba Jibrāʾīla wa Mīkāʾīl, wa rabba Isrāfīl, aʿūdhu bika min ḥarri-n-nār, wa min ʿadhābi-l-qabr',
    translation:
      'O Allah, Lord of Jibril and Mikail and Lord of Israfil, I seek refuge in You from the heat of the Fire and from the punishment of the grave.',
    source: 'Sunan an-Nasai 5519',
  },
  {
    id: 'protection_prayer_benefit',
    category: 'protection',
    titleEn: 'Refuge from a prayer that brings no benefit',
    arabic:
      'ٱللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنْ صَلَاةٍ لَا تَنْفَعُ',
    transliteration:
      'Allāhumma innī aʿūdhu bika min ṣalātin lā tanfaʿ',
    translation:
      'O Allah, I seek refuge in You from a prayer that brings no benefit.',
    source: 'Sunan Abi Dawud 1549 — Graded ṣaḥīḥ by al-Albani and two others, weak by Zubair Ali Zai.',
  },
  {
    id: 'protection_disbelief_debt',
    category: 'protection',
    titleEn: 'Refuge from disbelief and debt',
    arabic:
      'أَعُوذُ بِٱللَّهِ مِنَ ٱلْكُفْرِ وَٱلدَّيْنِ',
    transliteration:
      'Aʿūdhu billāhi mina-l-kufri wa-d-dayn',
    translation:
      'I seek refuge in Allah from disbelief and from debt.',
    source: 'Sunan an-Nasai 5473 — Graded ḥasan by Zubair Ali Zai, weak by al-Albani and Abd al-Fattah Abu Ghuddah.',
  },
  {
    id: 'asking_set_right',
    category: 'asking',
    titleEn: 'Set right my religion, my life and my hereafter',
    arabic:
      'ٱللَّهُمَّ أَصْلِحْ لِي دِينِي ٱلَّذِي هُوَ عِصْمَةُ أَمْرِي، وَأَصْلِحْ لِي دُنْيَايَ ٱلَّتِي فِيهَا مَعَاشِي، وَأَصْلِحْ لِي آخِرَتِي ٱلَّتِي فِيهَا مَعَادِي، وَٱجْعَلِ ٱلْحَيَاةَ زِيَادَةً لِي فِي كُلِّ خَيْرٍ، وَٱجْعَلِ ٱلْمَوْتَ رَاحَةً لِي مِنْ كُلِّ شَرٍّ',
    transliteration:
      'Allāhumma aṣliḥ lī dīnī-lladhī huwa ʿiṣmatu amrī, wa aṣliḥ lī dunyāya-llatī fīhā maʿāshī, wa aṣliḥ lī ākhiratī-llatī fīhā maʿādī, wa-jʿali-l-ḥayāta ziyādatan lī fī kulli khayr, wa-jʿali-l-mawta rāḥatan lī min kulli sharr',
    translation:
      'O Allah, set right for me my religion, which guards my affairs. Set right for me my world, in which I live. Set right for me my hereafter, to which I return. Make life an increase for me in every good, and make death a rest for me from every evil.',
    source: 'Sahih Muslim 2720',
  },
  {
    id: 'asking_guidance_piety',
    category: 'asking',
    titleEn: 'Guidance, taqwa, modesty and sufficiency',
    arabic:
      'ٱللَّهُمَّ إِنِّي أَسْأَلُكَ ٱلْهُدَى وَٱلتُّقَى وَٱلْعَفَافَ وَٱلْغِنَى',
    transliteration:
      'Allāhumma innī asʾaluka-l-hudā wa-t-tuqā wa-l-ʿafāfa wa-l-ghinā',
    translation:
      'O Allah, I ask You for guidance, taqwa, modesty and sufficiency.',
    source: 'Sahih Muslim 2721',
  },
  {
    id: 'asking_five_words',
    category: 'asking',
    titleEn: 'Forgive me, have mercy on me, guide me',
    arabic:
      'ٱللَّهُمَّ ٱغْفِرْ لِي وَٱرْحَمْنِي وَٱهْدِنِي وَعَافِنِي وَٱرْزُقْنِي',
    transliteration:
      'Allāhumma-ghfir lī wa-rḥamnī wa-hdinī wa ʿāfinī wa-rzuqnī',
    translation:
      'O Allah, forgive me, have mercy on me, guide me, keep me well and provide for me.',
    source: 'Sahih Muslim 2697',
  },
  {
    id: 'asking_turner_of_hearts',
    category: 'asking',
    titleEn: 'Turner of hearts',
    arabic:
      'ٱللَّهُمَّ مُصَرِّفَ ٱلْقُلُوبِ صَرِّفْ قُلُوبَنَا عَلَى طَاعَتِكَ',
    transliteration:
      'Allāhumma muṣarrifa-l-qulūbi ṣarrif qulūbanā ʿalā ṭāʿatik',
    translation:
      'O Allah, Turner of hearts, turn our hearts to obeying You.',
    source: 'Sahih Muslim 2654',
  },
  {
    id: 'asking_guide_steady',
    category: 'asking',
    titleEn: 'Guide me and keep me straight',
    arabic:
      'ٱللَّهُمَّ ٱهْدِنِي وَسَدِّدْنِي',
    transliteration:
      'Allāhumma-hdinī wa saddidnī',
    translation:
      'O Allah, guide me and keep me straight.',
    source: 'Sahih Muslim 2725',
  },
  {
    id: 'asking_all_good',
    category: 'asking',
    titleEn: 'For all good, near and far',
    arabic:
      'ٱللَّهُمَّ إِنِّي أَسْأَلُكَ مِنَ ٱلْخَيْرِ كُلِّهِ عَاجِلِهِ وَآجِلِهِ مَا عَلِمْتُ مِنْهُ وَمَا لَمْ أَعْلَمْ، وَأَعُوذُ بِكَ مِنَ ٱلشَّرِّ كُلِّهِ عَاجِلِهِ وَآجِلِهِ مَا عَلِمْتُ مِنْهُ وَمَا لَمْ أَعْلَمْ، ٱللَّهُمَّ إِنِّي أَسْأَلُكَ مِنْ خَيْرِ مَا سَأَلَكَ عَبْدُكَ وَنَبِيُّكَ، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا عَاذَ بِهِ عَبْدُكَ وَنَبِيُّكَ، ٱللَّهُمَّ إِنِّي أَسْأَلُكَ ٱلْجَنَّةَ وَمَا قَرَّبَ إِلَيْهَا مِنْ قَوْلٍ أَوْ عَمَلٍ، وَأَعُوذُ بِكَ مِنَ ٱلنَّارِ وَمَا قَرَّبَ إِلَيْهَا مِنْ قَوْلٍ أَوْ عَمَلٍ، وَأَسْأَلُكَ أَنْ تَجْعَلَ كُلَّ قَضَاءٍ قَضَيْتَهُ لِي خَيْرًا',
    transliteration:
      'Allāhumma innī asʾaluka mina-l-khayri kullihi ʿājilihi wa ājilihi mā ʿalimtu minhu wa mā lam aʿlam, wa aʿūdhu bika mina-sh-sharri kullihi ʿājilihi wa ājilihi mā ʿalimtu minhu wa mā lam aʿlam, Allāhumma innī asʾaluka min khayri mā saʾalaka ʿabduka wa nabiyyuk, wa aʿūdhu bika min sharri mā ʿādha bihi ʿabduka wa nabiyyuk, Allāhumma innī asʾaluka-l-jannata wa mā qarraba ilayhā min qawlin aw ʿamal, wa aʿūdhu bika mina-n-nāri wa mā qarraba ilayhā min qawlin aw ʿamal, wa asʾaluka an tajʿala kulla qaḍāʾin qaḍaytahu lī khayrā',
    translation:
      'O Allah, I ask You for all good, near and far, what I know of it and what I do not know. I seek refuge in You from all evil, near and far, what I know of it and what I do not know. O Allah, I ask You for the good that Your servant and prophet asked You for, and I seek refuge in You from the evil that Your servant and prophet sought refuge from. O Allah, I ask You for the Garden and for every word and deed that brings me near it, and I seek refuge in You from the Fire and from every word and deed that brings me near it. I ask You to make everything You decree for me good.',
    source: 'Sunan Ibn Majah 3846 — The Prophet ﷺ taught it to ʿĀʾishah.',
  },
  {
    id: 'asking_help_me',
    category: 'asking',
    titleEn: 'Help me, and guide my heart',
    arabic:
      'رَبِّ أَعِنِّي وَلَا تُعِنْ عَلَيَّ، وَٱنْصُرْنِي وَلَا تَنْصُرْ عَلَيَّ، وَٱمْكُرْ لِي وَلَا تَمْكُرْ عَلَيَّ، وَٱهْدِنِي وَيَسِّرْ هُدَايَ إِلَيَّ، وَٱنْصُرْنِي عَلَى مَنْ بَغَى عَلَيَّ، ٱللَّهُمَّ ٱجْعَلْنِي لَكَ شَاكِرًا لَكَ ذَاكِرًا لَكَ رَاهِبًا لَكَ مِطْوَاعًا إِلَيْكَ مُخْبِتًا أَوْ مُنِيبًا، رَبِّ تَقَبَّلْ تَوْبَتِي وَٱغْسِلْ حَوْبَتِي وَأَجِبْ دَعْوَتِي وَثَبِّتْ حُجَّتِي وَٱهْدِ قَلْبِي وَسَدِّدْ لِسَانِي وَٱسْلُلْ سَخِيمَةَ قَلْبِي',
    transliteration:
      'Rabbi aʿinnī wa lā tuʿin ʿalayy, wa-nṣurnī wa lā tanṣur ʿalayy, wa-mkur lī wa lā tamkur ʿalayy, wa-hdinī wa yassir hudāya ilayy, wa-nṣurnī ʿalā man baghā ʿalayy, Allāhumma-jʿalnī laka shākiran laka dhākiran laka rāhiban laka miṭwāʿan ilayka mukhbitan aw munībā, rabbi taqabbal tawbatī wa-ghsil ḥawbatī wa ajib daʿwatī wa thabbit ḥujjatī wa-hdi qalbī wa saddid lisānī wa-slul sakhīmata qalbī',
    translation:
      'My Lord, help me and do not help others against me; support me and do not support others against me; plan for me and do not plan against me. Guide me and make guidance easy for me, and support me against whoever wrongs me. O Allah, make me grateful to You, mindful of You, fearful of You, obedient to You, and humble before You, or turning to You. My Lord, accept my repentance, wash away my sin, answer my dua, make my argument firm, guide my heart, make my tongue true and draw the rancour out of my heart.',
    source: 'Sunan Abi Dawud 1510',
  },
  {
    id: 'asking_good_deeds',
    category: 'asking',
    titleEn: 'To do good and love the poor',
    arabic:
      'ٱللَّهُمَّ إِنِّي أَسْأَلُكَ فِعْلَ ٱلْخَيْرَاتِ، وَتَرْكَ ٱلْمُنْكَرَاتِ، وَحُبَّ ٱلْمَسَاكِينِ، وَأَنْ تَغْفِرَ لِي وَتَرْحَمَنِي، وَإِذَا أَرَدْتَ فِتْنَةَ قَوْمٍ فَتَوَفَّنِي غَيْرَ مَفْتُونٍ',
    transliteration:
      'Allāhumma innī asʾaluka fiʿla-l-khayrāt, wa tarka-l-munkarāt, wa ḥubba-l-masākīn, wa an taghfira lī wa tarḥamanī, wa idhā aradta fitnata qawmin fa tawaffanī ghayra maftūn',
    translation:
      'O Allah, I ask You that I may do good deeds, leave what is wrong and love the poor, and that You forgive me and have mercy on me. And when You will a trial for a people, take my soul untried.',
    source: 'Jami at-Tirmidhi 3235',
  },
  {
    id: 'asking_your_love',
    category: 'asking',
    titleEn: 'For the love of Allah — a dua of Dawud',
    arabic:
      'ٱللَّهُمَّ إِنِّي أَسْأَلُكَ حُبَّكَ وَحُبَّ مَنْ يُحِبُّكَ وَٱلْعَمَلَ ٱلَّذِي يُبَلِّغُنِي حُبَّكَ، ٱللَّهُمَّ ٱجْعَلْ حُبَّكَ أَحَبَّ إِلَيَّ مِنْ نَفْسِي وَأَهْلِي وَمِنَ ٱلْمَاءِ ٱلْبَارِدِ',
    transliteration:
      'Allāhumma innī asʾaluka ḥubbaka wa ḥubba man yuḥibbuka wa-l-ʿamala-lladhī yuballighunī ḥubbak, Allāhumma-jʿal ḥubbaka aḥabba ilayya min nafsī wa ahlī wa mina-l-māʾi-l-bārid',
    translation:
      'O Allah, I ask You for Your love, for the love of those who love You, and for the deeds that bring me to Your love. O Allah, make Your love dearer to me than myself, my family and cold water.',
    source: 'Jami at-Tirmidhi 3490 — Graded ḥasan by Bashar Awad Maarouf and its chain ḥasan by Zubair Ali Zai, weak by al-Albani and Ahmad Shakir.',
  },
  {
    id: 'asking_share_of_fear',
    category: 'asking',
    titleEn: 'A share of the fear of You',
    arabic:
      'ٱللَّهُمَّ ٱقْسِمْ لَنَا مِنْ خَشْيَتِكَ مَا يَحُولُ بَيْنَنَا وَبَيْنَ مَعَاصِيكَ، وَمِنْ طَاعَتِكَ مَا تُبَلِّغُنَا بِهِ جَنَّتَكَ، وَمِنَ ٱلْيَقِينِ مَا تُهَوِّنُ بِهِ عَلَيْنَا مُصِيبَاتِ ٱلدُّنْيَا، وَمَتِّعْنَا بِأَسْمَاعِنَا وَأَبْصَارِنَا وَقُوَّتِنَا مَا أَحْيَيْتَنَا، وَٱجْعَلْهُ ٱلْوَارِثَ مِنَّا، وَٱجْعَلْ ثَأْرَنَا عَلَى مَنْ ظَلَمَنَا، وَٱنْصُرْنَا عَلَى مَنْ عَادَانَا، وَلَا تَجْعَلْ مُصِيبَتَنَا فِي دِينِنَا، وَلَا تَجْعَلِ ٱلدُّنْيَا أَكْبَرَ هَمِّنَا، وَلَا مَبْلَغَ عِلْمِنَا، وَلَا تُسَلِّطْ عَلَيْنَا مَنْ لَا يَرْحَمُنَا',
    transliteration:
      'Allāhumma-qsim lanā min khashyatika mā yaḥūlu baynanā wa bayna maʿāṣīk, wa min ṭāʿatika mā tuballighunā bihi jannatak, wa mina-l-yaqīni mā tuhawwinu bihi ʿalaynā muṣībāti-d-dunyā, wa mattiʿnā bi-asmāʿinā wa abṣārinā wa quwwatinā mā aḥyaytanā, wa-jʿalhu-l-wāritha minnā, wa-jʿal thaʾranā ʿalā man ẓalamanā, wa-nṣurnā ʿalā man ʿādānā, wa lā tajʿal muṣībatanā fī dīninā, wa lā tajʿali-d-dunyā akbara hamminā, wa lā mablagha ʿilminā, wa lā tusalliṭ ʿalaynā man lā yarḥamunā',
    translation:
      'O Allah, give us a share of the fear of You that stands between us and disobeying You, of obedience to You that brings us to Your Garden, and of certainty that makes the misfortunes of this world light for us. Let us enjoy our hearing, our sight and our strength as long as You keep us alive, and let them stay with us to the end. Let our vengeance fall on those who wronged us, and help us against those who oppose us. Do not let our misfortune be in our religion, do not make this world our greatest concern or the limit of our knowledge, and do not give power over us to those who will not have mercy on us.',
    source: 'Jami at-Tirmidhi 3502 — Graded ḥasan by al-Albani and two others, weak by Zubair Ali Zai.',
  },
  {
    id: 'asking_submitted',
    category: 'asking',
    titleEn: 'To You I have submitted',
    arabic:
      'ٱللَّهُمَّ لَكَ أَسْلَمْتُ وَبِكَ آمَنْتُ، وَعَلَيْكَ تَوَكَّلْتُ، وَإِلَيْكَ أَنَبْتُ، وَبِكَ خَاصَمْتُ، ٱللَّهُمَّ إِنِّي أَعُوذُ بِعِزَّتِكَ، لَا إِلَٰهَ إِلَّا أَنْتَ أَنْ تُضِلَّنِي، أَنْتَ ٱلْحَيُّ ٱلَّذِي لَا يَمُوتُ، وَٱلْجِنُّ وَٱلْإِنْسُ يَمُوتُونَ',
    transliteration:
      'Allāhumma laka aslamtu wa bika āmant, wa ʿalayka tawakkalt, wa ilayka anabt, wa bika khāṣamt, Allāhumma innī aʿūdhu bi-ʿizzatik, lā ilāha illā anta an tuḍillanī, anta-l-ḥayyu-lladhī lā yamūt, wa-l-jinnu wa-l-insu yamūtūn',
    translation:
      'O Allah, to You I have submitted, in You I believe, on You I rely, to You I turn and by You I contend. O Allah, I seek refuge in Your might, there is no god but You, from being led astray by You. You are the Living who does not die, while jinn and mankind die.',
    source: 'Sahih Muslim 2717',
  },
  {
    id: 'asking_greatest_name',
    category: 'asking',
    titleEn: 'Asking by Allah\'s names — the One, the Eternal',
    arabic:
      'ٱللَّهُمَّ إِنِّي أَسْأَلُكَ أَنِّي أَشْهَدُ أَنَّكَ أَنْتَ ٱللَّهُ، لَا إِلَٰهَ إِلَّا أَنْتَ ٱلْأَحَدُ ٱلصَّمَدُ ٱلَّذِي لَمْ يَلِدْ وَلَمْ يُولَدْ وَلَمْ يَكُنْ لَهُ كُفُوًا أَحَدٌ',
    transliteration:
      'Allāhumma innī asʾaluka annī ashhadu annaka anta-llāh, lā ilāha illā anta-l-aḥadu-ṣ-ṣamadu-lladhī lam yalid wa lam yūlad wa lam yakun lahu kufuwan aḥad',
    translation:
      'O Allah, I ask You, bearing witness that You are Allah, there is no god but You, the One, the Eternal, who did not beget and was not begotten and to whom none is equal.',
    source: 'Sunan Abi Dawud 1493 — Then ask for what you need.',
  },
  {
    id: 'asking_bestower',
    category: 'asking',
    titleEn: 'Asking by Allah\'s names — the Bestower',
    arabic:
      'ٱللَّهُمَّ إِنِّي أَسْأَلُكَ بِأَنَّ لَكَ ٱلْحَمْدُ، لَا إِلَٰهَ إِلَّا أَنْتَ ٱلْمَنَّانُ، بَدِيعُ ٱلسَّمَوَاتِ وَٱلْأَرْضِ، يَا ذَا ٱلْجَلَالِ وَٱلْإِكْرَامِ، يَا حَيُّ يَا قَيُّومُ',
    transliteration:
      'Allāhumma innī asʾaluka bi-anna laka-l-ḥamd, lā ilāha illā anta-l-mannān, badīʿu-s-samāwāti wa-l-arḍ, yā dhā-l-jalāli wa-l-ikrām, yā ḥayyu yā qayyūm',
    translation:
      'O Allah, I ask You, for praise is Yours; there is no god but You, the Bestower, the Originator of the heavens and the earth. O Lord of majesty and honour, O Living, O Sustainer.',
    source: 'Sunan Abi Dawud 1495 — Then ask for what you need.',
  },
  {
    id: 'asking_two_phrases',
    category: 'asking',
    titleEn: 'Two phrases light on the tongue',
    arabic:
      'سُبْحَانَ ٱللَّهِ وَبِحَمْدِهِ، سُبْحَانَ ٱللَّهِ ٱلْعَظِيمِ',
    transliteration:
      'Subḥāna-llāhi wa bi-ḥamdih, subḥāna-llāhi-l-ʿaẓīm',
    translation:
      'Glory be to Allah and praise be to Him; glory be to Allah, the Great.',
    source: 'Sahih al-Bukhari 6682',
  },
  {
    id: 'asking_right_mind',
    category: 'asking',
    titleEn: 'Inspire me to what is right',
    arabic:
      'ٱللَّهُمَّ أَلْهِمْنِي رُشْدِي، وَأَعِذْنِي مِنْ شَرِّ نَفْسِي',
    transliteration:
      'Allāhumma alhimnī rushdī, wa aʿidhnī min sharri nafsī',
    translation:
      'O Allah, inspire me to what is right for me and give me refuge from the evil of myself.',
    source: 'Jami at-Tirmidhi 3483 — Graded ḥasan by Bashar Awad Maarouf, weak by al-Albani and two others.',
  },
  {
    id: 'asking_join_hearts',
    category: 'asking',
    titleEn: 'Join our hearts',
    arabic:
      'ٱللَّهُمَّ أَلِّفْ بَيْنَ قُلُوبِنَا، وَأَصْلِحْ ذَاتَ بَيْنِنَا، وَٱهْدِنَا سُبُلَ ٱلسَّلَامِ، وَنَجِّنَا مِنَ ٱلظُّلُمَاتِ إِلَى ٱلنُّورِ، وَجَنِّبْنَا ٱلْفَوَاحِشَ، مَا ظَهَرَ مِنْهَا وَمَا بَطَنَ، وَبَارِكْ لَنَا فِي أَسْمَاعِنَا وَأَبْصَارِنَا وَقُلُوبِنَا وَأَزْوَاجِنَا وَذُرِّيَّاتِنَا، وَتُبْ عَلَيْنَا، إِنَّكَ أَنْتَ ٱلتَّوَّابُ ٱلرَّحِيمُ، وَٱجْعَلْنَا شَاكِرِينَ لِنِعْمَتِكَ، مُثْنِينَ بِهَا قَابِلِيهَا، وَأَتِمَّهَا عَلَيْنَا',
    transliteration:
      'Allāhumma allif bayna qulūbinā, wa aṣliḥ dhāta bayninā, wa-hdinā subula-s-salām, wa najjinā mina-ẓ-ẓulumāti ilā-n-nūr, wa jannibnā-l-fawāḥish, mā ẓahara minhā wa mā baṭan, wa bārik lanā fī asmāʿinā wa abṣārinā wa qulūbinā wa azwājinā wa dhurriyyātinā, wa tub ʿalaynā, innaka anta-t-tawwābu-r-raḥīm, wa-jʿalnā shākirīna li-niʿmatik, muthnīna bi-hā qābilīhā, wa atimmahā ʿalaynā',
    translation:
      'O Allah, join our hearts together, mend what is between us and guide us along the ways of peace. Bring us out of the darkness into the light, and keep indecency far from us, the open and the hidden. Bless us in our hearing, our sight, our hearts, our spouses and our children, and accept our repentance; You are the Accepter of repentance, the Merciful. Make us thankful for Your favour, praising You for it and receiving it well, and complete it for us.',
    source: 'Sunan Abi Dawud 969 — Graded ṣaḥīḥ by Muhyi al-Din Abd al-Hamid and two others, weak by al-Albani.',
  },
  {
    id: 'asking_wellbeing',
    category: 'asking',
    titleEn: 'To be kept well in both worlds',
    arabic:
      'ٱللَّهُمَّ إِنِّي أَسْأَلُكَ ٱلْمُعَافَاةَ فِي ٱلدُّنْيَا وَٱلْآخِرَةِ',
    transliteration:
      'Allāhumma innī asʾaluka-l-muʿāfāta fī-d-dunyā wa-l-ākhirah',
    translation:
      'O Allah, I ask You to keep me well in this world and in the hereafter.',
    source: 'Sunan Ibn Majah 3851 — No dua a servant makes is better than this, the hadith says. Graded ṣaḥīḥ by al-Albani and two others, weak by Zubair Ali Zai.',
  },
  {
    id: 'asking_rejoice',
    category: 'asking',
    titleEn: 'Glad of the good, sorry for the bad',
    arabic:
      'ٱللَّهُمَّ ٱجْعَلْنِي مِنَ ٱلَّذِينَ إِذَا أَحْسَنُوا ٱسْتَبْشَرُوا، وَإِذَا أَسَاءُوا ٱسْتَغْفَرُوا',
    transliteration:
      'Allāhumma-jʿalnī mina-lladhīna idhā aḥsanū-stabsharū, wa idhā asāʾū-staghfarū',
    translation:
      'O Allah, make me one of those who are glad when they do good and ask forgiveness when they do wrong.',
    source: 'Sunan Ibn Majah 3820 — Graded ḥasan by Zubair Ali Zai, weak by al-Albani and two others.',
  },
  {
    id: 'asking_poor',
    category: 'asking',
    titleEn: 'With the poor',
    arabic:
      'ٱللَّهُمَّ أَحْيِنِي مِسْكِينًا، وَأَمِتْنِي مِسْكِينًا، وَٱحْشُرْنِي فِي زُمْرَةِ ٱلْمَسَاكِينِ يَوْمَ ٱلْقِيَامَةِ',
    transliteration:
      'Allāhumma aḥyinī miskīnā, wa amitnī miskīnā, wa-ḥshurnī fī zumrati-l-masākīni yawma-l-qiyāmah',
    translation:
      'O Allah, let me live poor, let me die poor, and gather me in the company of the poor on the Day of Resurrection.',
    source: 'Jami at-Tirmidhi 2352 — Graded ṣaḥīḥ by Ahmad Shakir, weak by al-Albani and Zubair Ali Zai.',
  },
  {
    id: 'asking_martyrdom',
    category: 'asking',
    titleEn: 'A dua of Umar — for martyrdom',
    arabic:
      'ٱللَّهُمَّ ٱرْزُقْنِي شَهَادَةً فِي سَبِيلِكَ، وَٱجْعَلْ مَوْتِي فِي بَلَدِ رَسُولِكَ',
    transliteration:
      'Allāhumma-rzuqnī shahādatan fī sabīlik, wa-jʿal mawtī fī baladi rasūlik',
    translation:
      'O Allah, grant me martyrdom in Your way, and let my death be in the city of Your messenger.',
    source: 'Sahih al-Bukhari 1890',
  },
  {
    id: 'asking_glory_count',
    category: 'asking',
    titleEn: 'Glory by the number of all He creates',
    arabic:
      'سُبْحَانَ ٱللَّهِ عَدَدَ مَا خَلَقَ فِي ٱلسَّمَاءِ، وَسُبْحَانَ ٱللَّهِ عَدَدَ مَا خَلَقَ فِي ٱلْأَرْضِ، وَسُبْحَانَ ٱللَّهِ عَدَدَ مَا خَلَقَ بَيْنَ ذَلِكَ، وَسُبْحَانَ ٱللَّهِ عَدَدَ مَا هُوَ خَالِقٌ، وَٱللَّهُ أَكْبَرُ مِثْلُ ذَلِكَ، وَٱلْحَمْدُ لِلَّهِ مِثْلُ ذَلِكَ، وَلَا إِلَٰهَ إِلَّا ٱللَّهُ مِثْلُ ذَلِكَ، وَلَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِٱللَّهِ مِثْلُ ذَلِكَ',
    transliteration:
      'Subḥāna-llāhi ʿadada mā khalaqa fī-s-samāʾ, wa subḥāna-llāhi ʿadada mā khalaqa fī-l-arḍ, wa subḥāna-llāhi ʿadada mā khalaqa bayna dhālik, wa subḥāna-llāhi ʿadada mā huwa khāliq, wa-llāhu akbaru mithlu dhālik, wa-l-ḥamdu lillāhi mithlu dhālik, wa lā ilāha illa-llāhu mithlu dhālik, wa lā ḥawla wa lā quwwata illā billāhi mithlu dhālik',
    translation:
      'Glory be to Allah by the number of what He has created in the heaven, glory be to Allah by the number of what He has created on the earth, glory be to Allah by the number of what He has created between them, and glory be to Allah by the number of what He will create. And "Allah is the greatest" the same, "Praise be to Allah" the same, "There is no god but Allah" the same, and "There is no power and no strength except through Allah" the same.',
    source: 'Sunan Abi Dawud 1500 — Graded ḥasan by Shuaib al-Arnaut and Zubair Ali Zai, weak by al-Albani and Muhyi al-Din Abd al-Hamid.',
  },
  {
    id: 'asking_ten_words',
    category: 'asking',
    titleEn: 'Words the Prophet ﷺ taught a man to say',
    arabic:
      'لَا إِلَٰهَ إِلَّا ٱللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، ٱللَّهُ أَكْبَرُ كَبِيرًا، وَٱلْحَمْدُ لِلَّهِ كَثِيرًا، سُبْحَانَ ٱللَّهِ رَبِّ ٱلْعَالَمِينَ، لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِٱللَّهِ ٱلْعَزِيزِ ٱلْحَكِيمِ',
    transliteration:
      'Lā ilāha illa-llāhu waḥdahu lā sharīka lah, Allāhu akbaru kabīrā, wa-l-ḥamdu lillāhi kathīrā, subḥāna-llāhi rabbi-l-ʿālamīn, lā ḥawla wa lā quwwata illā billāhi-l-ʿazīzi-l-ḥakīm',
    translation:
      'There is no god but Allah alone, with no partner. Allah is the greatest, greatly; much praise be to Allah; glory be to Allah, Lord of the worlds. There is no power and no strength except through Allah, the Mighty, the Wise.',
    source: 'Sahih Muslim 2696',
  },
  {
    id: 'asking_early_hours',
    category: 'asking',
    titleEn: 'Blessing in the early hours',
    arabic:
      'ٱللَّهُمَّ بَارِكْ لِأُمَّتِي فِي بُكُورِهَا',
    transliteration:
      'Allāhumma bārik li-ummatī fī bukūrihā',
    translation:
      'O Allah, bless my community in its early mornings.',
    source: 'Sunan Abi Dawud 2606 — The Prophet\'s ﷺ dua for his community.',
  },
  {
    id: 'food_forgot_name',
    category: 'food',
    titleEn: 'If you forgot to say bismillah',
    arabic:
      'بِسْمِ ٱللَّهِ أَوَّلَهُ وَآخِرَهُ',
    transliteration:
      'Bismi-llāhi awwalahu wa ākhirah',
    translation:
      'In the name of Allah, at its beginning and at its end.',
    source: 'Sunan Abi Dawud 3767',
  },
  {
    id: 'food_first_fruits',
    category: 'food',
    titleEn: 'On seeing the first fruits',
    arabic:
      'ٱللَّهُمَّ بَارِكْ لَنَا فِي ثَمَرِنَا، وَبَارِكْ لَنَا فِي مَدِينَتِنَا، وَبَارِكْ لَنَا فِي صَاعِنَا، وَبَارِكْ لَنَا فِي مُدِّنَا',
    transliteration:
      'Allāhumma bārik lanā fī thamarinā, wa bārik lanā fī madīnatinā, wa bārik lanā fī ṣāʿinā, wa bārik lanā fī muddinā',
    translation:
      'O Allah, bless us in our fruit, bless us in our city, bless us in our ṣāʿ and bless us in our mudd.',
    source: 'Sahih Muslim 1373 — The ṣāʿ and the mudd are measures of food.',
  },
  {
    id: 'food_milk',
    category: 'food',
    titleEn: 'After drinking milk',
    arabic:
      'ٱللَّهُمَّ بَارِكْ لَنَا فِيهِ وَزِدْنَا مِنْهُ',
    transliteration:
      'Allāhumma bārik lanā fīhi wa zidnā minh',
    translation:
      'O Allah, bless us in it and give us more of it.',
    source: 'Jami at-Tirmidhi 3455 — Graded ḥasan by al-Albani and two others, weak by Zubair Ali Zai.',
  },
  {
    id: 'food_better',
    category: 'food',
    titleEn: 'On eating — feed us with better than it',
    arabic:
      'ٱللَّهُمَّ بَارِكْ لَنَا فِيهِ، وَأَطْعِمْنَا خَيْرًا مِنْهُ',
    transliteration:
      'Allāhumma bārik lanā fīh, wa aṭʿimnā khayran minh',
    translation:
      'O Allah, bless us in it and feed us with better than it.',
    source: 'Jami at-Tirmidhi 3455 — Graded ḥasan by al-Albani and two others, weak by Zubair Ali Zai.',
  },
  {
    id: 'food_sufficed',
    category: 'food',
    titleEn: 'After eating — He has sufficed us and quenched our thirst',
    arabic:
      'ٱلْحَمْدُ لِلَّهِ ٱلَّذِي كَفَانَا وَأَرْوَانَا، غَيْرَ مَكْفِيٍّ وَلَا مَكْفُورٍ',
    transliteration:
      'Al-ḥamdu lillāhi-lladhī kafānā wa arwānā, ghayra makfiyyin wa lā makfūr',
    translation:
      'Praise be to Allah, who has given us enough and quenched our thirst: a favour we cannot repay and do not deny.',
    source: 'Sahih al-Bukhari 5459',
  },
  {
    id: 'sleep_side',
    category: 'sleep',
    titleEn: 'On lying down — drive away my shaytan',
    arabic:
      'بِسْمِ ٱللَّهِ وَضَعْتُ جَنْبِي، ٱللَّهُمَّ ٱغْفِرْ لِي ذَنْبِي، وَأَخْسِئْ شَيْطَانِي، وَفُكَّ رِهَانِي، وَٱجْعَلْنِي فِي ٱلنَّدِيِّ ٱلْأَعْلَى',
    transliteration:
      'Bismi-llāhi waḍaʿtu janbī, Allāhumma-ghfir lī dhanbī, wa akhsiʾ shayṭānī, wa fukka rihānī, wa-jʿalnī fī-n-nadiyyi-l-aʿlā',
    translation:
      'In the name of Allah I lay down my side. O Allah, forgive me my sin, drive away my shaytan, set me free of what I am held by, and place me in the highest company.',
    source: 'Sunan Abi Dawud 5054',
  },
  {
    id: 'sleep_sufficed',
    category: 'sleep',
    titleEn: 'On lying down — praise for enough and for shelter',
    arabic:
      'ٱلْحَمْدُ لِلَّهِ ٱلَّذِي كَفَانِي وَآوَانِي، وَأَطْعَمَنِي وَسَقَانِي، وَٱلَّذِي مَنَّ عَلَيَّ فَأَفْضَلَ، وَٱلَّذِي أَعْطَانِي فَأَجْزَلَ، ٱلْحَمْدُ لِلَّهِ عَلَى كُلِّ حَالٍ، ٱللَّهُمَّ رَبَّ كُلِّ شَيْءٍ وَمَلِيكَهُ، وَإِلَٰهَ كُلِّ شَيْءٍ، أَعُوذُ بِكَ مِنَ ٱلنَّارِ',
    transliteration:
      'Al-ḥamdu lillāhi-lladhī kafānī wa āwānī, wa aṭʿamanī wa saqānī, wa-lladhī manna ʿalayya fa afḍal, wa-lladhī aʿṭānī fa ajzal, al-ḥamdu lillāhi ʿalā kulli ḥāl, Allāhumma rabba kulli shayʾin wa malīkah, wa ilāha kulli shayʾ, aʿūdhu bika mina-n-nār',
    translation:
      'Praise be to Allah, who has given me enough, sheltered me, fed me and given me to drink, who has favoured me and been generous, who has given to me and given much. Praise be to Allah in every state. O Allah, Lord and Master of everything and God of everything, I seek refuge in You from the Fire.',
    source: 'Sunan Abi Dawud 5058',
  },
  {
    id: 'sleep_waking_night',
    category: 'sleep',
    titleEn: 'Waking in the night — do not let my heart stray',
    arabic:
      'لَا إِلَٰهَ إِلَّا أَنْتَ، سُبْحَانَكَ ٱللَّهُمَّ، أَسْتَغْفِرُكَ لِذَنْبِي، وَأَسْأَلُكَ رَحْمَتَكَ، ٱللَّهُمَّ زِدْنِي عِلْمًا، وَلَا تُزِغْ قَلْبِي بَعْدَ إِذْ هَدَيْتَنِي، وَهَبْ لِي مِنْ لَدُنْكَ رَحْمَةً، إِنَّكَ أَنْتَ ٱلْوَهَّابُ',
    transliteration:
      'Lā ilāha illā ant, subḥānaka-llāhumma, astaghfiruka li-dhanbī, wa asʾaluka raḥmatak, Allāhumma zidnī ʿilmā, wa lā tuzigh qalbī baʿda idh hadaytanī, wa hab lī min ladunka raḥmah, innaka anta-l-wahhāb',
    translation:
      'There is no god but You, glory be to You. O Allah, I ask Your forgiveness for my sin and I ask You for Your mercy. O Allah, increase me in knowledge, do not let my heart stray after You have guided me, and grant me mercy from Yourself. You are the Bestower.',
    source: 'Sunan Abi Dawud 5061 — Graded ḥasan by Shuaib al-Arnaut and Zubair Ali Zai, weak by al-Albani and Muhyi al-Din Abd al-Hamid.',
  },
  {
    id: 'sleep_waking_restored',
    category: 'sleep',
    titleEn: 'On waking — He gave me back my soul',
    arabic:
      'ٱلْحَمْدُ لِلَّهِ ٱلَّذِي عَافَانِي فِي جَسَدِي، وَرَدَّ عَلَيَّ رُوحِي، وَأَذِنَ لِي بِذِكْرِهِ',
    transliteration:
      'Al-ḥamdu lillāhi-lladhī ʿāfānī fī jasadī, wa radda ʿalayya rūḥī, wa adhina lī bi-dhikrih',
    translation:
      'Praise be to Allah, who has kept my body well, given me back my soul and let me remember Him.',
    source: 'Jami at-Tirmidhi 3401 — Graded ḥasan by al-Albani and two others, weak by Zubair Ali Zai.',
  },
  {
    id: 'knowledge_understand_religion',
    category: 'knowledge',
    titleEn: 'For a learner — understanding of the religion',
    arabic:
      'ٱللَّهُمَّ فَقِّهْهُ فِي ٱلدِّينِ',
    transliteration:
      'Allāhumma faqqihhu fī-d-dīn',
    translation:
      'O Allah, give him understanding of the religion.',
    source: 'Sahih al-Bukhari 143 — His dua ﷺ for Ibn Abbas.',
  },
  {
    id: 'knowledge_teach_book',
    category: 'knowledge',
    titleEn: 'For a learner — teach him the Book',
    arabic:
      'ٱللَّهُمَّ عَلِّمْهُ ٱلْكِتَابَ',
    transliteration:
      'Allāhumma ʿallimhu-l-kitāb',
    translation:
      'O Allah, teach him the Book.',
    source: 'Sahih al-Bukhari 75 — His dua ﷺ for Ibn Abbas.',
  },
  {
    id: 'garment_wear_out',
    category: 'garment',
    titleEn: 'To a child in new clothes',
    arabic:
      'أَبْلِي وَأَخْلِقِي',
    transliteration:
      'Ablī wa akhliqī',
    translation:
      'Wear it out, and make it old with wear.',
    source: 'Sahih al-Bukhari 5823 — He said it ﷺ to a girl, Umm Khalid; the words are in the form for a girl.',
  },
];
