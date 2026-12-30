# Mihrab — Complete Feature Reference

Everything Mihrab does, grouped by area. For an overview, screenshots, and install links, see the [README](../README.md).

[Pray](#pray) · [Read and listen](#read-and-listen) · [Hadith and the Library](#hadith-and-the-library) · [Remember](#remember) · [Yours](#yours) · [The app itself](#the-app-itself)

---

## Pray

### Prayer times, online or off
Daily times and a full month view up to a year ahead. Cached on-device so the app opens instantly without a connection; falls back to on-device calculation when the network is away.

### The day's own sky
Behind the countdown, under the Sky theme, one continuous scene drawn from the clock: night with the moon in its actual phase, dawn through the horizon's rose and orange, the day with the sun climbing to its height about Ẓuhr, sunset, and the afterglow darkening into night. The moon's phase and the sun's light are computed from your own coordinates rather than approximated. Under light, dark, system and the colour themes the countdown stands on a block of the theme's own colour with a quiet geometric pattern instead; with Pure black the block is black and its details take your colour.

### Minimal
Part of the Sky theme. Settings → Appearance → Minimal (or the first-run walkthrough) takes the chrome off Today: the sky, the countdown with the prayer's name and time under it, the rail, and one line saying where and which day. A drag up brings the day's times as a sheet — a check beside each salāh, the month's calendar, the Qibla and the place — that swipes from day to day as the full page's table does. The tabs become a row of dots, and the pages turn side by side as the muṣḥaf's do. On the phone and the iPad; the full page is a switch away.

### Adhan & reminders
17 built-in adhan recordings (or import your own), a pre-prayer reminder window, and exact-alarm scheduling so the adhan lands on time even under aggressive battery managers. Each prayer decides how it speaks — adhan, a plain alert, or silent — and can be changed for just the next one from Today. On Android the adhan can play as an alarm, so it is heard with the phone on silent or vibrate, and one of the phone's own alarm sounds can stand in for it. Alerts keep coming on a phone where the app is never opened: each one writes the days after it.

### Snooze that knows when the prayer ends
Snooze from the notification or the full-screen alert: 10 minutes at a tap, or 5, 15, 30 or 60. Only lengths that still leave at least 15 minutes of the prayer are offered; when none does, the button becomes "Last chance to pray …", which comes back 15 or 5 minutes before the time runs out. Fajr ends at sunrise, Isha at the next Fajr.

### Iqamah countdown
Off until you turn it on (Settings → Notifications → Iqamah): set how many minutes your mosque waits after each adhan, and from the adhan until the iqamah Today counts down to it. It can also notify you, at the iqamah or a few minutes before. Not for Dhuhr on Fridays, when Jumuʿah has its own time. Nothing is fetched: the times are the adhan plus your minutes.

### A full-screen prayer alert
Like an alarm clock, over the lock screen: the prayer, the next one under it, Stop, Snooze and Log prayer. On Android it is its own screen, painted in that prayer's sky; on iOS 26 and later it rings as an AlarmKit alarm, through silent mode and Focus. Offered in the first-run walkthrough, off until you say so.

### Times that match your authority's timetable
**Sweden** (Islamiska Förbundet), **Diyanet** (Türkiye and its places worldwide), **Morocco** (the Ministry of Habous and Islamic Affairs), **Algeria** (the Ministry of Religious Affairs and Wakfs) and **Indonesia** (Kemenag) are calculated on the phone with the authority's own method from [mihrab-methods](https://github.com/MihrabHQ/mihrab-methods), on the printed minute for every time they were checked against — and so is every other authority in the table in the README, from Saudi Arabia (Umm al-Qura), Norway (Islamsk Råd Norge), the Maldives, Egypt, Kuwait, Qatar, Jordan and the Emirates to Pakistan, Iran, Tunisia, Kazakhstan, Albania, Bulgaria and the United Kingdom's Wifaqul Ulama. **Singapore** (MUIS), **Malaysia** (JAKIM) and **Türkiye Takvimi** (namazvakti.com) are their published tables, taken minute for minute from this repo for your nearest listed city, with the authority's own service as a backup. Everywhere else: AlAdhan, or calculation on the device (Adhan JS). "Automatic" picks the right one for where you are, and a source pinned for one country quietly gives way to AlAdhan outside it ([where each comes from](prayer-times-sources.md)).

### Says when it is standing in
If the table you chose has nothing for today, the phone calculates the day with that authority's own method and says so, on the source row and under the month. Türkiye Takvimi warns when no listed city is near enough.

### 24 calculation methods, or your own angles
The 17 AlAdhan methods plus Dubai, JAKIM, Kemenag, Tunisia, Portugal, Jordan and Sweden (the Istanbul congress method Diyanet computes Islamiska Förbundet's tables by, within a minute by the method alone and on the printed minute with its yearly correction list — [mihrab-methods](https://github.com/MihrabHQ/mihrab-methods)), each tuned to what that authority publishes and checked against it every week; hill towns are computed at their height, and Umm al-Qura's Isha moves to two hours in Ramadan as it does in Makkah. Or set the Fajr and Isha angles yourself.

### High latitudes
Where the summer sun never sinks far enough for Fajr and Isha, choose the rule: the angle-based share of the night (the default), the middle of the night, or a seventh of it. Polar days and nights get times rather than blanks.

### Tuned to your mosque
Per-prayer minute offsets, Hanafi or standard Asr, and the extra marks when you want them: sunrise, Islamic midnight, the last third of the night, and the first third after Isha. And where your mosque prays by a timetable of its own, load it from a file (Settings → Prayer times → *Your mosque's timetable*): each day is checked against the sun over your place, and the alerts and widgets follow it.

### Your madhhab
Hanafi, Maliki, Shafiʿi or Hanbali: the Asr shadow and the prayer names follow it, and the walkthrough shows each answer in your own times.

### Maliki second times
Off by default: turn them on and each prayer gains a line saying when its preferred time (*ikhtiyārī*) closes and its late time (*ḍarūrī*) begins, computed on your device from your coordinates whichever source the times come from. From *Al-Murshid al-Muʿīn* (Ibn ʿĀshir). Fajr's and Asr's boundaries are marked approximate, and where the sun never reaches the angle nothing is shown rather than a guess. Their notifications can be silent ones that stay until the time has passed, a second time that only repeats the next prayer's time can be hidden, and the Minimal layout shows them too.

### Quiet for the prayer itself (Android)
Settings → Notifications puts the phone on Do Not Disturb around each prayer you pick, from the adhan or a few minutes before, and lifts it again on its own. Jumuʿah has its own length. Alarms and whatever you already let through still come through.

### More to remember, if you ask
Dhikr reminders in your own words at any hour, fully offline; Surah Al-Kahf on Friday, Al-Mulk at night, the morning and evening adhkār; and a khatmah reminder carrying the day's portion. The Notifications page shows what is scheduled to fire.

### Qibla compass
A live dial with signal strength, a hold-still prompt when the sensors need it, and a cross-check against the sun. Falls back to the bearing when the phone has no magnetometer. It says which way to turn — "Turn right 32°" — and when you are facing the Qibla.

### Saved locations
Keep the places you check on and switch between them freely; automatic location and saved places are not alternatives, and the month sheet names the city rather than printing coordinates. If you ask (Settings → Location → *Update my location in the background*), a real move is noticed while the app is closed, and the place, the alerts and the widgets follow: on Android, and as a preview on iPhone, iPad, the Mac, Windows and Linux. It is off until you turn it on.

### A month you can hand over
The whole month as a sheet, Hijri and Gregorian side by side, exportable as an image or a PDF in any of the app's languages, with a QR back to the app.

### Live Activity
A pinned countdown to the next prayer: Android 16+ status-bar chip and always-on notification in three designs (countdown, timeline, or markers with a proportional bar for the next three events), and iOS Lock Screen and Dynamic Island via ActivityKit — carrying over automatically to CarPlay's Dashboard (iOS 26) and Apple Watch's Smart Stack (watchOS 11) with a dedicated small tile showing the prayer, its time and how long is left. What it shows — Hijri date, location, sunrise, the lock-screen button — is yours to switch.

### Home-screen widgets
Prayer times in three sizes, plus Log Today (with the practice graph — a row for each prayer, a column a day — and a countdown), Hijri date, streak, tasbih and reading widgets, on iOS, Android **and** the Mac. On phones and tablets a Tilawah widget is a player for the recitation: play, an ayah or a surah back and on, and shuffle, without opening the app. For a while after each adhan, if you ask, the prayer-times widgets count up from it — "12:34 since Dhuhr" — before going back to the next prayer. Per-prayer accents, dynamic colour, adjustable background opacity, a text colour of your own, and on Android the prayer-times widget shows or hides the city, the countdown and the day's times at the size you set — from Settings → Widgets or from the widget itself, and each widget keeps its own answer. An Android widget's background follows the app, follows the phone's dark mode, or stays dark, light or a colour of your own.

### On a Garmin watch (Android)
A watch face, a data field and a widget with a glance, fed by the phone through Gadgetbridge: the next prayer, its time and the countdown, counted on the watch itself. Settings → Devices → Garmin watch finds the watch, installs the three from the phone, and chooses what the face shows — the calendar date, the Hijri date or both, steps, weather, seconds, and the night times you have turned on.

### A countdown you can point
It runs to the second, and a tap on any prayer on Today makes it count down to that one instead.

### Opens where you left it
The last Today screen is the first frame of a launch, and the countdown, the sky and the day's progress sweep up to now (or, with the launch animation off, open straight on now). Pull down on Today to refresh the times; when the clocks change where you are they refresh on their own.

---

## Read and listen

### Interactive Madinah mushaf
All 604 pages, drawn as *text* from the KFGQPC page fonts rather than as page images: sharp at any zoom, instant to rotate, and a fraction of the memory. Reading starts the moment the download does — pages arrive as their fonts do (~300 KB each) with a slim line saying how the rest is going. Paper, sepia or night; a page rail and a go-to-page jump; fullscreen from the margins.

### A facing-page spread on iPad and Mac
The pair of pages is the thing that turns, with the keyboard and a surah sidebar.

### Tajweed colours
Optional: the King Fahd Complex's own colour-coded page fonts, each letter painted for the rule it falls under. Tap an ayah to see its rules word by word and hear each word read; a guide explains every colour. The Warsh muṣḥaf has its own: the rules Warsh shares with Ḥafṣ in the same inks, and Warsh's own — naql, tashīl, taqlīl, the light rāʾ, the heavy lām, madd al-badal — each with its own.

### The word reader
Optional: hold a finger on a word in the muṣḥaf and, when you lift it, that one word is read out. Slide to another word before lifting to pick it instead; a tap still opens the ayah.

### Read your way
Volume buttons turn the pages (opt-in on Android), a reading lock — its own switch on every platform, with a lock button on the page when you want one — keeps the page from turning under your hand while a tap on a word still opens its āyah (hold the lock to unlock; or freeze the words too, for a pocket or a child), the screen stays awake while you read, the translation and tafsir take the size you set with `A− A+`, and bookmarks come in colours you choose.

### Eight riwāyāt
Ḥafṣ from the KFGQPC page fonts, and Warsh, Qālūn, Shuʿbah, ad-Dūrī, as-Sūsī, al-Bazzī and Qunbul as bundled-typeface muṣḥafs downloaded on request; Warsh can be heard as well as read. Your place carries across a switch: the ayah is the coordinate, not the page number.

### The IndoPak muṣḥaf
A second way to read Ḥafṣ: the 15-line IndoPak print, 610 pages line for line as the Taj Company sets it, in the Indo-Pakistani script with its own stop signs and rukūʿ marks. About 2.2 MB, checked against the app's Ḥafṣ text at every one of the 6,236 ayahs before a word is drawn; recitation, translation, tafsir, bookmarks and the khatmah carry over by ayah.

### Everything in one panel
A tap on a word opens its ayah: translation, real **tafsir** (Ibn Kathir, aṭ-Ṭabarī, Ibn ʿAṭiyya, Maarif-ul-Quran, al-Muyassar and more) and the Arabic meanings of the harder words — both downloadable for offline reading — the tajweed rules in it, coloured bookmarks, star, share as text or a rendered image card, the khatmah position, and the full recitation controls. A tafsir and a dua can be shared as text too, and *Several ayahs* shares or copies a run of a surah at once — Arabic, translation or both, with the reference for the whole run. Playing is one button: choose *From here*, *This āyah*, *A range* or *The whole surah*, and a range can repeat until you stop it.

### Word study
The meaning, root and grammar of every word of the Qur'an, from the Quranic Arabic Corpus (Ḥafṣ). Tap a word in the āyah's sheet, read the verse view word by word, or open a root to see everywhere it occurs. About 5 MB, downloaded only when you ask.

### The ayah in Latin letters
A switch, off until you turn it on: each ayah written in Latin letters under the Arabic, in the verse-by-verse reader and the ayah's sheet, in the spelling you were taught — Indonesian, Turkish, plain English or the scholarly one. It is a reading aid and says so: Latin letters cannot show tajwīd, and it is shown with the Ḥafṣ and IndoPak muṣḥafs only. Every ayah was checked against the Arabic letter for letter, and what was found wrong is put right in the app ([the list](data-sources.md)).

### 59 reciters
Al-Husary, Alafasy, Abdul Basit, Al-Minshawi, As-Sudais, Ash-Shatri, Ahmed Al-Ajmi, Yasser Ad-Dossari, Maher Al-Muaiqly, Saad Al-Ghamdi, plus mujawwad readings from Abdul Basit, Al-Minshawi and Al-Husary, streamed per-ayah or downloaded per-surah for offline listening; and 15 whole-surah recitations from mp3quran.net, among them Warsh, Qālūn and Shuʿbah readings, cut ayah by ayah with every cut checked on both sides. Every voice can be heard before it is chosen, and on a Warsh, Qālūn or Shuʿbah page the voices of that reading are a tap away. **Word-level highlight on the page itself** for nine of them — and in landscape the column follows the reciter down the page; prefetching keeps long sessions gapless.

### Tilāwah — listening, as its own page
The reader plays the passage in front of you and stops where that surah does. Tilāwah is the other act: pick a reciter, start anywhere, and it runs surah into surah with the screen off, from the lock screen, without the app open or even alive. Scrub by ayah or by whole surah, shuffle, set a speed or a sleep timer (minutes, or the end of the surah), and follow along on a live muṣḥaf page with the recited word lit. Its downloads share the reader's own folder, so a reciter fetched for a flight makes play-from-here work offline in the same act. While anything is playing a **mini-player** sits under the title bar on every screen: what it is, a progress bar for the surah, pause, and a way back to Tilāwah. Tilāwah keeps **its own place**, apart from where you are reading; come back after a while and it offers to carry on, to shuffle, or **what the sunnah recommends at that hour** — Al-Kahf from Thursday's maghrib to Friday's, As-Sajdah and Al-Insān on Friday morning, Al-Mulk, the last two āyāt of Al-Baqarah and the Muʿawwidhāt at night. On iPhone it plays as long-form spoken audio, with the lock screen's controls, and pauses when the headphones come out.

### In the car (Android Auto and CarPlay)
Mihrab appears on the car's screen on both Android Auto and Apple CarPlay, sharing one catalogue kept on the phone so the car can browse even when the app is closed. Pick up Tilāwah where you left off, play what the sunnah recommends at that hour, shuffle, browse by surah, juz' or passage, start today's Hifz revision when due, switch reciters, or check the next prayer — using the same offline downloads and your car's native media controls (plus voice search on Android Auto). On iPhone, the prayer countdown Live Activity also sits on CarPlay's Dashboard.

### Recite aloud, and Mihrab follows you
Tap the microphone in the reader — on the muṣḥaf page, verse by verse, or in a Hifz review — and the words you recite light up as you go; the page turns by itself. Start anywhere: it finds where you are, or tap an āyah to begin there. *Hide* blanks the words still to come and brings each one back as you say it, for reciting from memory; if you fall silent or do not know the āyah, it waits. **Your voice never leaves the phone and nothing is recorded**: the listening runs on the device, with Mihrab's own model (19 MB, downloaded once), and it hears the words, not your tajwīd.

### Hifz — what you know by heart, and when to recite it again
Mark whole surahs on a grid of all 114, a whole juz' in one tap, or any stretch from the reader with *Memorised up to here*. What you hold is then revised **in the order of the muṣḥaf, a stretch a day** — "Al-Inshiqāq – Al-Burūj", "Juz' 12" — rather than pages from all over it: one row, one sitting, read over, hidden, recited, and on to the next surah without leaving. A day's revision is counted in pages and follows what you hold unless you set it; the Hifz page says what your stock needs a day, shows the week ahead, and lets you choose which days you recite and how long a cycle is (7 to 30 days). After reciting you say how it went: *Needed help* brings a page back in a week, *Fine* moves it on, *Fluent* skips a step, and the āyāt you marked missed are shown next time. Pause for travel or illness; back after a long time, carry on or rebuild in order; hold a row to say it has weakened or been forgotten. A daily reminder carries the count, **Recite from memory** checks off āyah by āyah (or listens — see *Recite aloud*), and **thirty cells for the thirty juz'** show how much of each is by heart. Revision is in your own riwāyah — a Warsh or Qālūn reader sees their wording — and it rides the backup and the folder sync with everything else.

### Memorization drills
Repeat each ayah ×N, repeat a range ×M, pause-between-repeats for recite-back, and hide-and-reveal masking of Arabic or translation. Finish a drill and it offers to mark that range memorised, so what you just learnt joins the cycle before you put the phone down.

### Khatmah plans
30/60/90-day plans, your own length from the page you are on, or a finishing date with each day's portion worked out from what is left with automatic page tracking, a continue button, pin-your-exact-ayah positioning, a done button for the day, flexible resets, and an optional daily reminder with today's portion.

### 14 translation editions
Sahih International, Pickthall, Bernström, Hamidullah, Diyanet, Cortés, Isa García, Bubenheim, Ma Jian, Kuliev, Indonesian Ministry, Mujibur Rahman, Jalandhry, Suhel Farooq Khan — with diacritic-insensitive Arabic + translation search, and a verse-by-verse reading view that lights the recited word too.

### Ayah of the day
On the Quran page, and optionally as a daily notification at a time you choose, with its translation.

### Manage downloads
Exactly what is on disk — muṣḥaf pages, riwāyāt, tafsir, recitation audio, hadith and books — with sizes, and a way to remove any of it. Hadith and Library downloads go through one queue: one at a time, shown in the notification on Android, and offered again if the app was closed before they finished.

---

## Hadith and the Library

### A Hadith tab
Today · Quran · **Hadith** · Dhikr · Log. *Learn* asks once where you are starting from and suggests a few sets — an-Nawawi's Forty, the foundations of faith, everyday worship, character, the heart — and keeps your place in each. *Look up* has twelve topics named for what people ask about (prayer and purification, fasting, zakah, family, character, supplications…), the whole topic tree, and the books. Nothing is bundled: a set, a topic or a book is downloaded when you ask for it, from Mihrab's copy or from the original source.

### Only sound hadith
A hadith is served only when a named grader calls it ṣaḥīḥ or ḥasan and no grader the app cites calls it weak; weak, disputed and ungraded hadith are left out. The app grades nothing itself: each hadith shows its grade as the source words it. The rule is one page, [docs/hadith-policy.md](hadith-policy.md), and a test holds the code to it.

### In your language, with the explanation
HadeethEnc's hadith, each with its translation, its meaning and the lessons drawn from it, and *Agreed upon*: what al-Bukhārī and Muslim both report. Settings → Hadith → *Hadith language* reads them in a language other than the app's.

### The books
Ṣaḥīḥ al-Bukhārī and Ṣaḥīḥ Muslim whole, by their compilers' own books. Sunan Abī Dāwūd, Jāmiʿ at-Tirmidhī, Sunan an-Nasāʾī, Sunan Ibn Mājah and the Muwaṭṭaʾ with only the hadith that pass the rule, each showing every grader's verdict. And books to read in their authors' order: Riyāḍ aṣ-Ṣāliḥīn, Bulūgh al-Marām, ʿUmdat al-Aḥkām, an-Nawawi's Forty with Ibn Rajab's additions and commentary, Hadith Qudsi, al-Adhkār, al-Kalim aṭ-Ṭayyib, al-Wābil aṣ-Ṣayyib and Kitāb at-Tawḥīd. A book that holds fewer hadith here than in print says why. These five Sunan books, the books to read and *Agreed upon* are in the apps, not in Mihrab Web.

### Search
By its words, nearest match first, or by its number — "Bukhari 8", "Muslim 1599", "Nawawi 14", "البخاري ٨" — narrowed to a collection, a topic or a grade.

### Hadith of the day
One a day, the same for everyone, from what al-Bukhārī and Muslim both report: at the top of *Learn*, as a notification at a time you choose, and as a card on Today where there is room (a tablet, a desktop window, a folded phone's second page).

### Memorising, folders and reading plans
*Memorise this hadith* hides it behind its opening words until you have recited it. Bookmarks go in folders of your own. A reading plan spreads a set or a book over thirty, sixty or ninety days — Riyāḍ aṣ-Ṣāliḥīn in ninety — with a reminder on the days today's share is unread. All of it is encrypted on the device and rides the backup and the sync. A hadith can be shared as text with its reference, or as a picture.

### The Library — whole books, offline
A shelf by subject: a first book of fiqh for each school (al-Qudūrī's *Mukhtaṣar*, Ibn Abī Zayd's *Risāla*, *Matn Abī Shujāʿ*, Ibn Qudāma's *ʿUmdat al-Fiqh*), an-Nawawi's *at-Tibyān*, *Fatḥ al-Muʿīn*, Ibn al-Qayyim, *Kalīla wa Dimna* and more in Arabic; books in Indonesian; and *Ḥiṣn al-Muslim* in most of the app's languages. Some are text set by the app, some the publisher's own PDF, read in the system's PDF view. A book opens where you left it, with bookmarks, your own notes, search inside the book and a list of its sections; bookmarks and notes are backed up and synced. A Library book is its author's text, whole: the hadith it quotes are not graded by Mihrab, and each book's page names its source and licence.

---

## Remember

### Dua library
100+ duas across 19 categories (morning, evening, after prayer, food, sleep, travel, distress, gratitude, protection, and more) with Arabic, transliteration, translation, and Hisn al-Muslim sources.

### Tasbih counter
Tap-to-count for the post-prayer dhikr plus open-ended Astaghfirullah and Salah on the Prophet ﷺ. Tabular numerals so digits don't shimmer on tick.

### Fasting log
Ramadan and the voluntary Sunnah fasts (Mondays, Thursdays, Ayyām al-Bīḍ, ʿArafah, ʿĀshūrāʾ, the six of Shawwāl) with day-before reminders. A grid for each Ramadan — this one and five back — shows every day fasted or not, and a Ramadan day marked *Not fasted* is counted among **the fasts to make up**, per year, until a make-up fast pays it back. Counted, never ruled on. Encrypted on-device.

### Ramadan, by the dates announced where you live
The evening before Ramadan and on the 29th, Today asks what was announced — or follows the announcement of Saudi Arabia, Morocco, Algeria or Indonesia — and every date in the app follows the answer. In the month: a check for the day's fast beside Maghrib, the odd nights of the last ten marked from Maghrib, Imsak at Fajr or a few minutes before it if you choose, and notifications for Suhoor, the day's fast and the odd nights, each off until you turn it on. On the first day of Eid, a quiet *Eid Mubarak*, and your Ramadan's record after it.

### Excused days
Off by default: mark a period in which prayers — and in Ramadan, fasts, if you say so — count neither for nor against your record. It starts from the prayer you choose and runs until you end it; the streak, the graph and the Log widget follow, without saying why. The adhan still comes unless you ask for it to pause, and a Ramadan day a period covered is offered afterwards as a fast to make up.

### Log a prayer from Today
A check beside each of the five: one tap inside the prayer's window records it on time, and once that window has closed the check asks whether it was prayed on time or made up. The table swipes a week back as well as a week ahead, so a prayer missed on the day is logged on the day it happened. Just after Dhuhr or Maghrib is logged in its time, Asr or Isha can be logged with it (jamʿ).

### Prayer journal
Log each prayer as on-time / late / missed / qadha with private notes, a practice graph — a row for each prayer and a column a day — streaks and what is owed. Optional "Log prayer" action right on the prayer notification, an end-of-day nudge, and tools to backfill or fill whole months at once. Optionally, a prayer logged from a notification, the alarm screen or a widget after half its time has gone is recorded as late. And the log can be cleared for a day, a month, a year or all of it, without touching fasts, sunnah prayers or dhikr.

### Sunnah prayers
The rawātib beside each fard prayer, Witr and the night prayer, logged on the same day and drawn in their own gold on the practice graph.

### Hijri calendar
Throughout, with Jumuʿah, Ramadan and Eid treatments and a Ramadan countdown on Home; Ramadan and Eid begin on the day announced where you live (see above). The standard calendar, or Indonesia's (Government & NU, or Muhammadiyah), with a day adjustment that moves only the Hijri date. If you ask, the date changes at Maghrib instead of midnight — on Today, the widgets and the Live Activity — and, separately, a khatmah can count its day from sunset, so an evening's reading belongs to the night that has begun. Where an authority announces the month differently from the prediction (Indonesia's sidang isbat), the correction is published here and reaches phones within hours.

---

## Yours

### Sync between your own devices
Pair by scanning a QR code (or copying it), and your journal, streaks, fasts, notes and settings stay in step. No account, no server of ours: the devices write **sealed** files into a folder you already keep in sync — Syncthing, Nextcloud, whatever you use — and each device holds a key that never leaves it, so what passes through that folder is unreadable to anything but the devices you paired. Choose how often it runs: on open, every 15 minutes, hourly, daily, or never.

### Backup and restore
Export everything as a file you keep, and import it back, on any platform.

### Your data survives reinstalls
Settings, journal, bookmarks and khatmah ride Android Auto Backup and device-to-device transfer; large re-downloadable content stays out of your backup quota.

### Privacy by design
No ads, no analytics, no tracking, no account, and nothing sent to the developer. Location settings and sensitive records are encrypted on the device. Coordinates go only where an answer needs them — to AlAdhan where it is the source, and, rounded to about a kilometre, to OpenStreetMap to name your town — as the [privacy policy](../PRIVACY_POLICY.md) lists in full.

---

## The app itself

### Find in Mihrab
One page that lists what the app can do, each with a line and one tap away, and one field over all of it: features, settings, surahs, groups of duas and hadith sets. From the magnifying glass on Today, the top of Settings, or the side bar. It looks only at the app's own list, on the device.

### Yours to look at
Light, dark or system, pure-black for OLED, six colour themes (green, teal, blue, amber, rose, violet) or your own hex, and the platform's own palette when you want it: **Material You** on Android, **Liquid Glass** on iOS. Or **Sky**, the look a new install starts in, which paints the whole app from the sky over the countdown and follows the sun — its height by day and its depth below the horizon by night, so a low winter sun keeps its gold and a moonlit night is lighter — in two colourings: **Realistic** (the default), the sky as it looks over a nearly neutral page, and **Vibrant**, bold colours for each hour. Each is shown by its six skies in the walkthrough and under Appearance, and the full-screen alert and the widgets follow the choice. On Android the app's icon is yours too (Settings → Appearance & language → App icon): Mihrab's own, six in the style of a phone's system, and six more — the hilāl, the Kaʿbah, a golden dome, the fanous, a tasbih, the Qur'an on its stand — each in four colours.

### Real Arabic typography
Amiri Quran for ayah text with correct stacked diacritics, Amiri Naskh for duas, on both platforms.

### 13 languages
English, Arabic, Swedish, Bengali, Urdu, Hindi, French, Spanish, German, Turkish, Indonesian, Russian, and Chinese — every screen, every notification, every dua title, and the widgets too. Arabic and Urdu are fully RTL. The app starts in your phone's language and can be switched in Settings. And the Quran and Dhikr tabs can be shown in Arabic while the rest of the app stays in your language (Settings → Appearance & language → Pages in Arabic).

### A Mac app, not a phone app in a window
The Catalyst build has the spread reader, keyboard paging, the surah sidebar and its own widgets in Notification Centre.

### It tells you what it is doing
A data-statistics panel names the source in use, when each dataset was last rebuilt, how far ahead it reaches, and when the next check is due.

### It tells you what changed
The first launch after an update opens What's new, with every release before it underneath; Settings → About keeps the whole list, and the data panel can be folded away.

### A crash can be reported — by you, if you choose
When the app has crashed, the next launch asks once whether to email what went wrong to the project: the error, the build, the device model and system version, the screen and a short list of settings — never your location, a place name or anything you typed. It opens as a draft in your own mail app, to read before sending; nothing is sent otherwise, and an unsent report is deleted after 14 days.

### A 12-hour clock
Or 24, or whatever your phone uses.

### Open source
AGPL-3.0-or-later. Anyone who ships a fork, or runs it as a service, must publish their source too. The F-Droid flavor ships without Google Play Services. There are no in-app purchases in any build.
