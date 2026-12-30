/**
 * Words that mean the same to somebody looking for something, whatever the
 * app calls it. Matched, never shown, so they need no translating; the
 * app's own words in its thirteen languages are found without being here
 * (`findWords.json`), and so are spellings (`soundOf`) and slips.
 *
 * A line is one meaning. A term of several words is found as those words
 * together. Keep a line to one meaning: every thing that has one of its
 * words is found by all of them.
 */
export const SAME_MEANING: readonly string[] = [
  // Prayer
  'prayer, prayers, salah, salat, salaat, namaz, namaaz, solat, sholat, bön, böner, gebet, prière, oración, oracion, намаз, صلاة, الصلاة, صلوات, نماز, नमाज़, নামাজ, 礼拜',
  'adhan, azan, athan, adhaan, azaan, ezan, muezzin, muazzin, call to prayer, böneutrop, gebetsruf, appel à la prière, أذان, الأذان, اذان, азан, अज़ान, আজান, 宣礼',
  'iqamah, iqama, ikamet, ikama, jamaah, jamaat, congregation, stand up for prayer, إقامة, الإقامة, جماعة',
  'qibla, qiblah, kibla, kible, kiblat, kaaba, kaba, mecca, makkah, mekka, mekke, la mecque, compass, direction, kompass, riktning, boussole, brújula, pusula, 朝向, 方向, قبلة, القبلة, الكعبة, مكة, кибла, क़िबला, কিবলা, 天房',
  'fajr, subh, sabah, subuh, dawn, morning prayer, gryning, الفجر, الصبح, فجر',
  'dhuhr, zuhr, zohr, dzuhur, öğle, noon prayer, الظهر',
  'asr, ikindi, ashar, afternoon prayer, العصر',
  'maghrib, magrib, akşam, sunset prayer, المغرب',
  'isha, ishaa, yatsı, isya, night prayer, العشاء',
  'sunrise, shuruq, shurooq, soluppgång, sonnenaufgang, lever du soleil, güneş, الشروق, شروق',
  'tahajjud, qiyam, qiyam al layl, qiyamul layl, night prayer, last third, teheccüd, nattbön, قيام الليل, التهجد, تهجد',
  'ishraq, duha, doha, chasht, forenoon prayer, الضحى, الإشراق',
  'witr, vitir, qunut, الوتر, القنوت',
  'jumuah, jumma, jummah, juma, friday, cuma, fredag, freitag, vendredi, viernes, الجمعة, جمعة',
  'mosque, masjid, moské, moschee, mosquée, mezquita, cami, مسجد, المسجد, мечеть, मस्जिद, মসজিদ, 清真寺',
  'method, calculation, calculate, angle, angles, convention, isna, mwl, umm al qura, beräkning, berechnung, calcul, cálculo, hesaplama, طريقة الحساب, حساب',
  'school, madhab, madhhab, mazhab, fiqh school, rättsskola, rechtsschule, mezhep, مذهب, المذهب, hanafi, shafi, shafii, maliki, hanbali',
  'source, provider, authority, källa, quelle, fuente, kaynak, مصدر, المصدر',
  'offset, offsets, adjust, adjustment, correction, minutes early, minutes late, wrong time, wrong times, times are wrong, fel tid, fel tider, justera, falsche zeit, تعديل',
  'high latitude, far north, summer nights, no isha, midnight sun, white nights, midnattssol, sommarnätter',
  'timetable, schedule, table, calendar, month, monthly, tidtabell, schema, kalender, månad, zeitplan, horaire, calendrier, horario, takvim, jadwal, imsakiye, تقويم, جدول, расписание, календарь',
  // Alerts
  'notification, notifications, notify, alert, alerts, reminder, reminders, remind, avisering, aviseringar, notis, notiser, påminnelse, påminn, benachrichtigung, erinnerung, rappel, recordatorio, bildirim, hatırlatma, pengingat, إشعار, إشعارات, تنبيه, تنبيهات, تذكير, уведомления, напоминание',
  'sound, sounds, ringtone, tone, volume, loud, ljud, ton, klang, sonnerie, sonido, ses, suara, صوت, أصوات, звук',
  'alarm, wake up, wake me, wake me up, väckarklocka, väck, wecker, réveil, despertador, منبه',
  'silent, silence, mute, quiet, do not disturb, dnd, tyst, tystnad, stör ej, stumm, nicht stören, ne pas déranger, no molestar, sessiz, rahatsız etme, صامت, كتم, عدم الإزعاج, без звука',
  'not working, does not work, does not play, not playing, doesnt work, doesnt play, no adhan, not ringing, no sound, adhan not playing, battery, unreliable, late alert, fungerar inte, inget ljud, لا يعمل',
  'lock screen, locked, full screen, låsskärm, sperrbildschirm, شاشة القفل',
  // Place and time
  'location, place, city, town, gps, position, where am i, address, country, plats, ort, stad, standort, lieu, ville, ubicación, ciudad, konum, şehir, lokasi, موقع, الموقع, مدينة, местоположение, город, स्थान, 位置',
  'travel, traveller, journey, trip, flight, resa, resor, reise, voyage, viaje, yolculuk, سفر, السفر, путешествие',
  'clock, time format, 12 hour, 24 hour, am pm, klocka, uhr, heure, saat',
  'hijri, islamic calendar, islamic date, hijriyah, hicri, arabic date, هجري, التاريخ الهجري, хиджра',
  // Quran
  'quran, koran, qoran, coran, corán, kuran, mushaf, holy book, القرآن, قرآن, مصحف, المصحف, коран, क़ुरआन, কুরআন, 古兰经',
  'surah, sura, sure, suresi, surat, سورہ, chapter, kapitel, chapitre, capítulo, سورة, سور, сура, सूरह, সূরা, 章',
  'ayah, aya, ayat, verse, verses, vers, versículo, ayet, آية, آيات, аят, आयत, আয়াত, 节',
  'listen, listening, audio, play, player, mp3, hear, lyssna, spela, spela upp, hören, abspielen, écouter, escuchar, dinle, dinleme, dengar, استماع, استمع, слушать, सुनना, শোনা, 听',
  'reciter, reciters, qari, qaree, sheikh, recitation, recitör, rezitator, récitateur, recitador, kari, قارئ, القارئ, تلاوة, чтец',
  'tilawah, tilawa, tilavet, recitation, تلاوة, listen to quran, listen to the quran, quran audio, lyssna på koranen, koran hören, écouter le coran, escuchar el corán, kuran dinle, dengar quran, слушать коран, коран слушать, استماع القرآن, سماع القرآن',
  'memorise, memorize, memorisation, memorization, memorising, by heart, learn by heart, hifz, hifdh, hafiz, hafidh, memorera, utantill, lära mig utantill, auswendig, auswendig lernen, mémoriser, par cœur, memorizar, ezber, ezberle, hafal, hafalan, menghafal, حفظ, الحفظ, заучивать, наизусть, हिफ़्ज़, হিফজ, 背诵',
  'revise, revision, review, repeat, repetera, repetition, wiederholen, réviser, repasar, tekrar, murajaah, مراجعة',
  'khatmah, khatma, khatam, khatm, hatim, hatm, finish the quran, complete the quran, read the whole quran, reading plan, läsa hela koranen, läsplan, ختمة, ختم, хатм',
  'tajweed, tajwid, tajwīd, tecvid, pronunciation rules, تجويد, التجويد, таджвид',
  'translation, translate, meaning, meanings, översättning, betydelse, übersetzung, bedeutung, traduction, traducción, çeviri, terjemahan, ترجمة, معنى, معاني, перевод, अनुवाद, অনুবাদ, 翻译',
  'tafsir, tafseer, tefsir, explanation, commentary, exegesis, förklaring, erklärung, explication, explicación, تفسير, шарх, толкование',
  'word by word, grammar, root, irab, vocabulary, ord för ord, grammatik, wort für wort, mot à mot, إعراب, جذر, كلمة كلمة',
  'riwayah, riwayat, qiraat, qira, warsh, qalun, hafs, duri, reading tradition, narration, رواية, روايات, قراءات, ورش, قالون',
  'bookmark, bookmarks, favourite, favorite, favourites, favorites, saved, bokmärke, favorit, lesezeichen, signet, marque page, marcador, yer imi, إشارة مرجعية, مفضلة, закладка',
  'recite, follow my voice, correct me, mistakes, microphone, mic, mikrofon, läs högt, vorlesen, micro, ميكروفون',
  'reading, read, reader, läsa, läsning, lesen, lire, leer, okuma, membaca, قراءة, читать, पढ़ना, পড়া, 阅读',
  'keep the screen on, screen off, awake, stay on, hålla skärmen tänd, bildschirm an',
  'ayat al kursi, ayatul kursi, ayat ul kursi, ayetel kürsi, ayat kursi, throne verse, tronversen, thronvers, آية الكرسي, аят аль курси',
  // Hadith and books
  'hadith, hadiths, hadis, hadeeth, ahadith, sunnah, sunna, prophet said, sayings of the prophet, حديث, أحاديث, الحديث, السنة, хадис, हदीस, হাদিস, 圣训',
  'forty hadith, nawawi, 40 hadith, arbain, fyrtio hadither, الأربعون النووية, الأربعين',
  'book, books, library, kitab, kutub, pdf, bok, böcker, bibliotek, buch, bücher, livre, livres, libro, libros, kitap, kütüphane, buku, كتاب, كتب, مكتبة, книги, किताब, বই, 书',
  'prophet, muhammad, mohammed, seerah, sira, sirah, messenger, profeten, prophète, profeta, peygamber, nabi, السيرة, النبي, الرسول, пророк',
  'grade, grades, authentic, sahih, weak, hasan, daif, autentisk, صحيح, ضعيف',
  // Dhikr and dua
  'tasbih, tasbeeh, tesbih, misbaha, subha, beads, prayer beads, counter, count, counting, clicker, rosary, räknare, räkna, radband, zähler, compteur, chapelet, contador, zikirmatik, sayaç, penghitung, سبحة, مسبحة, تسبيح, عداد, четки, счетчик, तस्बीह, তসবিহ, 念珠',
  'subhanallah, subhan allah, subhana allah, subhanallahi, glory be to allah, سبحان الله',
  'alhamdulillah, praise be to allah, الحمد لله',
  'dhikr, zikr, thikr, zikir, remembrance, adhkar, azkar, athkar, wird, ذكر, أذكار, الأذكار, зикр',
  'dua, duas, duaa, supplication, supplications, invocation, invocations, prayers to say, åkallan, bittgebet, bittgebete, súplica, dua dua, doa, دعاء, أدعية, الدعاء, дуа, दुआ, দোয়া, 祈祷',
  'istighfar, astaghfirullah, forgiveness, forgive, repent, repentance, tawbah, förlåtelse, vergebung, pardon, perdón, tövbe, استغفار, توبة, прощение',
  'salawat, durood, darood, blessings upon the prophet, salavat, الصلاة على النبي, صلوات على النبي',
  'istikhara, istikharah, istihare, decision, decide, choose, beslut, entscheidung, استخارة',
  'ruqyah, ruqya, rukye, evil eye, magic, sihr, jinn, nazar, ayn, onda ögat, böser blick, mauvais œil, رقية, العين, السحر',
  'anxiety, anxious, stress, stressed, worry, worried, sad, sadness, grief, depressed, distress, hardship, oro, ängslan, ledsen, sorg, angst, sorge, traurig, anxiété, tristesse, ansiedad, üzüntü, sedih, حزن, قلق, كرب, тревога, печаль',
  'ill, illness, sick, sickness, pain, health, healing, sjuk, sjukdom, krank, malade, enfermo, sakit, مريض, مرض, شفاء, болезнь',
  'sleep, sleeping, bed, bedtime, before bed, nightmare, sömn, sova, schlaf, schlafen, sommeil, dormir, uyku, tidur, نوم, النوم, сон',
  'eat, eating, food, meal, drink, hungry, äta, mat, essen, manger, repas, comer, comida, yemek, makan, طعام, الطعام, أكل, еда',
  'rain, thunder, storm, weather, wind, regn, åska, regen, pluie, lluvia, yağmur, hujan, مطر, المطر, رعد, дождь',
  'death, died, dead, funeral, janazah, janaza, grave, graveyard, död, begravning, tod, beerdigung, mort, muerte, cenaze, kematian, موت, جنازة, الجنازة, смерть',
  'parents, mother, father, mum, dad, föräldrar, mamma, pappa, eltern, والدين, الوالدين',
  'marriage, wedding, married, husband, wife, bröllop, äktenskap, hochzeit, mariage, matrimonio, nikah, evlilik, زواج, نكاح',
  'debt, loan, money, provision, rizq, rezeki, skuld, schulden, dette, deuda, borç, رزق',
  'toilet, bathroom, lavatory, restroom, wc, toalett, badrum, toilette, baño, tuvalet, kamar mandi, الخلاء, حمام',
  'wudu, wudhu, ablution, wuzu, abdest, tvagning, purification, وضوء, الوضوء, طهارة, омовение',
  'hajj, haj, hadj, umrah, umra, pilgrimage, pilgrim, vallfärd, pilgerfahrt, pèlerinage, peregrinación, hac, haji, حج, الحج, عمرة, хадж',
  'zakat, zakah, charity, sadaqah, sadaqa, allmosa, almosen, aumône, limosna, zekat, sedekah, زكاة, صدقة, закят',
  // Log and fasting
  'log, journal, diary, track, tracker, tracking, record, history, statistics, stats, streak, progress, logga, dagbok, statistik, tagebuch, suivi, registro, günlük, takip, catatan, سجل, متابعة, журнал, статистика',
  'missed, make up, makeup, qadha, qada, qaza, kaza, owed, owe, missed prayers, missade, missat, ta igen, nachholen, rattraper, recuperar, قضاء, فائتة, восполнить',
  'fast, fasts, fasting, sawm, siyam, siam, oruc, oruç, puasa, fasta, fastan, fastedagar, jeûne, jeune, ayuno, صيام, الصيام, صوم, пост, रोज़ा, রোজা, 斋戒',
  'ramadan, ramadhan, ramazan, ramzan, رمضان, рамадан, रमज़ान, রমজান, 斋月',
  'suhoor, suhur, sehri, sahur, sahoor, imsak, سحور, إمساك',
  'iftar, iftaar, break the fast, breaking the fast, bryta fastan, fastenbrechen, إفطار',
  'eid, bayram, id al fitr, id al adha, eid al fitr, eid al adha, lebaran, عيد, العيد, ид',
  'period, menstruation, menses, hayd, haidh, haid, haiz, nifas, women, excused, regel, règles, regla, adet, حيض, الحيض, عذر',
  // The app
  'settings, options, preferences, setup, inställningar, einstellungen, réglages, paramètres, ajustes, configuración, ayarlar, pengaturan, إعدادات, الإعدادات, настройки, सेटिंग्स, সেটিংস, 设置',
  'dark mode, dark, night mode, dark theme, black theme, pure black, amoled, oled, mörkt läge, mörkt, mörk, dunkel, dunkelmodus, nachtmodus, mode sombre, modo oscuro, karanlık mod, koyu, mode gelap, الوضع الداكن, الوضع الليلي, داكن, темная тема, темный',
  'theme, colour, color, colours, colors, appearance, look, design, style, skin, tema, färg, färger, utseende, farbe, aussehen, couleur, apparence, apariencia, renk, görünüm, warna, tampilan, مظهر, المظهر, ألوان, لون, цвет, оформление',
  'text size, font size, font, bigger text, larger text, big letters, bigger letters, larger letters, small text, zoom, textstorlek, större text, typsnitt, schriftgröße, größere schrift, taille du texte, tamaño del texto, yazı boyutu, ukuran huruf, حجم الخط, الخط, размер шрифта',
  'language, languages, change language, språk, byta språk, sprache, langue, idioma, dil, bahasa, اللغة, لغة, لغات, язык, भाषा, ভাষা, 语言',
  'widget, widgets, home screen, hemskärm, startbildschirm, écran d’accueil, pantalla de inicio, ana ekran, ودجت, أداة, الشاشة الرئيسية, виджет',
  'live activity, live activities, dynamic island, countdown, count down, nedräkning, compte à rebours, geri sayım, عد تنازلي',
  'icon, app icon, logo, ikon, appikon, symbol, icône, icono, simge, أيقونة, иконка',
  'download, downloads, offline, without internet, no internet, storage, space, ladda ner, nedladdning, utan internet, utrymme, speicher, herunterladen, télécharger, hors ligne, descargar, indir, indirme, çevrimdışı, unduh, unduhan, تنزيل, تحميل, بدون إنترنت, скачать, загрузки, डाउनलोड, ডাউনলোড, 下载',
  'backup, back up, export, import, restore, transfer, move to a new phone, new phone, säkerhetskopia, säkerhetskopiera, ny telefon, exportera, sicherung, neues handy, sauvegarde, nouveau téléphone, copia de seguridad, yedek, yedekleme, cadangan, cadangkan, نسخ احتياطي, نسخة احتياطية, هاتف جديد, резервная копия, 备份',
  'sync, synchronise, synchronize, synka, syncthing, nextcloud, other devices, my other phone, two phones, computer, synkronisera, synchronisieren, synchroniser, sincronizar, eşitle, مزامنة, синхронизация',
  'watch, garmin, smartwatch, klocka på handleden, armbanduhr, montre connectée, reloj, ساعة ذكية',
  'car, android auto, carplay, driving, bil, bilen, auto fahren, voiture, coche, araba, سيارة',
  'share, send, send to a friend, dela, skicka, teilen, senden, partager, compartir, paylaş, bagikan, مشاركة, شارك, поделиться, 分享',
  'picture, image, photo, card, poster, video, story, instagram, whatsapp, status, wallpaper, bild, kort, foto, karte, image à partager, imagen, resim, gambar, صورة, بطاقة, فيديو, картинка',
  'print, printing, pdf, paper, skriva ut, utskrift, drucken, imprimer, imprimir, yazdır, cetak, طباعة, печать',
  'privacy, data, tracking me, personal data, integritet, datenschutz, confidentialité, privacidad, gizlilik, privasi, خصوصية, الخصوصية, конфиденциальность',
  'contact, support, help, feedback, report, bug, problem, issue, email, write to you, kontakta, hjälp, felanmälan, hilfe, fehler, aide, ayuda, yardım, bantuan, اتصل, تواصل, مساعدة, مشكلة, помощь',
  'donate, donation, support the app, rate, review the app, stars, donera, betygsätt, spenden, bewerten, donar, bağış, donasi, تبرع, تقييم',
  'version, update, updates, changelog, what is new, news, nyheter, uppdatering, neuigkeiten, aktualisierung, nouveautés, novedades, güncelleme, yenilikler, pembaruan, تحديث, الجديد, обновление',
  'reset, delete everything, erase, start over, clear data, återställ, radera, börja om, zurücksetzen, löschen, réinitialiser, restablecer, sıfırla, atur ulang, إعادة ضبط, حذف, сброс',
  'credits, sources, licence, license, licences, open source, attribution, licenser, lizenzen, licencias, المصادر',
  'learn, beginner, new muslim, convert, revert, start, basics, course, lära, nybörjare, ny muslim, konvertit, lernen, anfänger, apprendre, débutant, aprender, principiante, öğren, belajar, pemula, تعلم, مبتدئ, учить, новичок',
  'topic, topics, subject, subjects, category, categories, ämne, ämnen, thema, themen, sujet, konu, topik, موضوع, مواضيع, темы',
];

/** Words that say nothing of what is wanted: "how do I change the …". Folded as `foldForFind` leaves them. */
export const STOP_WORDS: ReadonlySet<string> = new Set(
  (
    'a an the of to in on at for from by and or with is are be it its this that my me i you your we our how do does can could what when where which who why want need would like show find open get turn set change make use please if not there ' +
    'al ' +
    'och en ett att i pa for av med hur jag min mitt mina du din ar det den de som till fran vill kan ska om nar var vad visa andra stall in ' +
    'der die das und ein eine einen im am fur mit von wie ich mein meine ist sind zu den dem kann mochte was wo ' +
    'le la les des du un une et pour avec comment je mon ma mes est sont que qui dans sur ' +
    'el los las del una y para con como mi mis es son por ' +
    've bir icin ile nasil bu su mi ne da benim ' +
    'yang dan di ke untuk dengan cara saya ini itu ' +
    'و في من على إلى الى عن ما ماذا كيف أن ان هل هذا هذه مع لا ' +
    'и в во на с со как для мой что где это ' +
    'کا کی کے میں سے کو اور ہے كا كي مي سي كو اور ' +
    'का की के में से को और है ' +
    'এর এবং কি কিভাবে ' +
    'byta andern wechseln einstellen changer regler cambiar poner degistir ayarla ubah ganti изменить поменять تغيير غير اريد'
  )
    .split(' ')
    .filter(Boolean),
);
