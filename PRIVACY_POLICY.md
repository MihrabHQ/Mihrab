# Privacy Policy — Mihrab: The Muslim Companion

**Effective:** 2026-12-03
**Language:** English first, Swedish (Svenska) below.

## About this policy

This policy covers the app **Mihrab: The Muslim Companion** ("Mihrab", "the app"), for Android and iOS/iPadOS/macOS, and **Mihrab Web**, the same app in a browser at [https://mihrabhq.github.io](https://mihrabhq.github.io) (see "Mihrab Web" below for what differs).

| | |
|---|---|
| **App name** | Mihrab: The Muslim Companion |
| **Android package** | `com.prayer_times` (Google Play) |
| **iOS / macOS bundle ID** | `com.hassan.prayerapp` (App Store) |
| **Developer / data controller** | Hassan El Ghamri, trading as Mihrab (the "Mihrab team" on Google Play), Stockholm, Sweden |
| **Contact** | [mihrab@elghamri.se](mailto:mihrab@elghamri.se) |
| **Website** | [https://mihrab.elghamri.se](https://mihrab.elghamri.se) |
| **Source code and issues** | [https://github.com/MihrabHQ/Mihrab](https://github.com/MihrabHQ/Mihrab) |

Mihrab is free and open source. It has no accounts, no ads, no analytics, no crash-reporting service, no in-app purchases and no server operated by the developer. **The developer does not receive, store or sell any personal data about you.**

## Summary

- Everything you enter or record (prayer log, fasting, dhikr, journal, Quran bookmarks, settings, location) is stored **on your device**. Nothing is sent to the developer.
- The app connects to the internet to fetch prayer times where they are not calculated on the device, to name your town and search for places, to check for updated calculation data and Hijri-date corrections, and to download Quran fonts, tafsir or recitation audio you ask for. These requests go to the third-party services listed below, never to the developer.
- Syncing between your own devices is optional, sealed end to end, and goes through a folder you pick, not through a Mihrab server.

## Data the app handles

**Location (sensitive).** If you choose "device location", the app reads your approximate or precise location (Android `ACCESS_COARSE_LOCATION` / `ACCESS_FINE_LOCATION`, iOS "While Using", or "Always" only with the optional setting below) to calculate prayer times and the Qibla direction. You can instead enter a place manually or search for one. Your location settings and saved places are stored on the device, encrypted at rest with iOS Keychain or Android EncryptedSharedPreferences (Android Keystore). The towns the app has placed you in (used to keep the times steady while you move within a town) are kept in the app's ordinary storage, and so is a note of the phone's time zone and, on Android, the country of the mobile network it was on when it last found you: with device location the app compares them with the present ones, on the device, to notice that you have travelled before a position is found. They are not sent anywhere. Location is never sent to the developer. It is sent (see Third-party services) to AlAdhan, where AlAdhan is the source of your prayer times — the default outside the places whose authority's method is calculated on the device — as the coordinates and date needed for the lookup; and, with device location, to OpenStreetMap Nominatim to name your town, rounded to two decimal places (about a kilometre). If you choose on-device calculation and enter your place by hand, neither request is made. **In the background (optional; a preview on iPhone, iPad, the Mac and the Windows and Linux app).** Only if you turn on "Update my location in the background" in Settings → Location and allow location access "all the time" (Android, `ACCESS_BACKGROUND_LOCATION`) or "Always" (iPhone), the app also notices a journey while it is closed, to move your prayer alerts and widgets to the place you are in. It does not track your movements or keep a history of them. On Android it receives the positions your phone already has, checks every few hours whether the phone's mobile network country or time zone has changed, and asks for one position itself only then, or when the phone has had no position at all for half a day. On iPhone it uses only iOS's significant-change and visits services, by which iOS itself tells the app that the phone has moved a long way or has arrived somewhere; the app requests no position of its own there. On the Mac, while the app is running (its window open or closed, not when it has been quit), it asks macOS for this Mac's position at an accuracy of a few kilometres, and is told only when the Mac has moved ten kilometres or more. In the Windows and Linux app, while it is running (in its window or in the tray), it asks the computer's location service for one position after the computer wakes from sleep, is unlocked, joins another network or changes time zone — at most once in ten minutes — and only if the computer allows apps its location. When you have moved about twenty kilometres or more it makes the same two requests as above, for the new place. The app works without this, and you can turn it off in the app or in the system's settings at any time.

**Motion sensors.** Used only to show the Qibla compass direction. Sensor readings are processed on the device and not stored or sent anywhere.

**Camera.** Used only to scan the pairing QR code when you link two of your own devices for sync. Nothing is recorded, saved or sent.

**Bluetooth (Android).** Only if you turn on the Garmin watch setting and tap "Find the watch": the app reads the list of devices paired with your phone to pick the watch's address, with the system's Bluetooth permission. It does not scan, connect or send anything over Bluetooth; the prayer times go to the watch through the Gadgetbridge app on your phone, which you install and control, with two settings beside them: whether your clock is 12- or 24-hour, and whether the weather there reads in Fahrenheit, which the app works out on the phone from your location's coordinates (the coordinates themselves are not sent).

**Notifications and alarms.** If you enable prayer notifications, they are scheduled locally on your device. Optional full-screen prayer alerts use Android's full-screen notification and exact-alarm permissions, and on iOS 26+ the system alarm service (AlarmKit); both are scheduled and shown entirely on the device. The app also requests Do Not Disturb access (Android `ACCESS_NOTIFICATION_POLICY`) only so a prayer alert can ring when you ask it to. Nothing about your notifications is sent to the developer.

**Your worship record and settings.** Prayer log, fasting, dhikr, sunnah log, journal entries, Quran bookmarks, starred ayat, khatmah plans, last-read position, language, appearance, calculation method and notification preferences are stored locally. Sensitive records (journal, fasting, dhikr, sunnah) are encrypted at rest with a device-bound key. On Android, the app's settings and records can be included in Android's own backup and device-to-device transfer when you have those turned on in the system; that backup is Google's, under your Google account's settings, and the developer has no access to it.

**Excused days (optional).** If you turn on "Excused days" in the Log, you can mark the stretches when you were not praying, so they count neither for nor against your record. The app stores only when each stretch began and ended, by day and prayer, never a reason. They are kept with your prayer log, encrypted at rest in the same way, and are not sent anywhere: they leave the device readable only in a Mihrab sync or backup you set up yourself, and not even then if you choose "Keep on this device only". (Android's own backup, if you have it on, can carry them as they are stored: encrypted, with a key that stays on this device.) They are never part of a crash report. While a stretch is still going on, the home-screen widget is told from which prayer logging is paused, from today onwards and never why, so that it stops offering those prayers: that note sits in the widget's own storage on the device, which is not encrypted and which Android's own backup can carry, and it is left out from the app's first update of the widget after the day the stretch ends. Turning the feature off stops them counting; resetting the prayer log deletes them.

**Photos and files.** When you export a monthly prayer-times image or a data export, the app saves it to the place you choose (photo library or a file). The app only adds the image you export; it does not browse your photo library.

**Device sync (optional).** If you turn on sync, a snapshot of the categories you select is merged between your own devices. The snapshot is sealed to the other device's key and written to a folder you choose (for example a folder in your own cloud-storage app). The developer cannot read it and has no access to that folder. A device is only added to your set when you type its code, or when you accept it on the Sync screen after it has announced itself there; until then nothing is shared with it. You can turn sync off and forget a device at any time.

**If secure storage fails.** Your records and location are kept in the device's encrypted storage (Keychain on iOS, Keystore-backed storage on Android). If that storage refuses to work, the app keeps your records and location in an unencrypted file in its own private folder rather than losing them, excludes that file from system backups, tells you so in Settings → Sync, and moves them back the moment encrypted storage works again. The sync key and the list of paired devices are never kept unencrypted: without encrypted storage, sync is unavailable on that device.

**Widgets and Live Activity.** Home-screen widgets and the iOS Live Activity show the prayer times the app already has. They use no server and no push service.

**Clipboard.** The app only places text on the clipboard when you tap a copy action (for example a pairing code).

## Mihrab Web

Mihrab Web is the same app running in your browser. What differs:

- **Where your data is kept.** Your settings, location, saved places, Quran bookmarks and records are kept in your browser's storage for the site (`localStorage` and IndexedDB), in this browser only. They are not encrypted by Mihrab there, and there is no device sync. Clearing the site's data in your browser deletes them.
- **Hosting.** The page and its Quran files (fonts, riwayat, word timings, word meanings) are served by **GitHub Pages** (`mihrabhq.github.io`), which sees your IP address and the files requested, under GitHub's privacy statement.
- **Your first location.** When you first open it, the page asks **GeoJS** (`get.geojs.io`), or **ipapi.co** if GeoJS does not answer, for the city your internet connection is registered to, and offers it as a question. Sent: only the request itself, which carries your IP address. Nothing is saved unless you confirm it; you can choose your place instead. Device location in the browser uses the browser's own location permission.
- **Notifications.** If you allow them, prayer notifications are shown by your browser, scheduled in the page and only while it is open. No push service is used.

## Third-party services

When you use these features, your device contacts the service directly. The service may see technical data such as your IP address, the time of the request, the requested URL and the app's name and version (sent with each request as its User-Agent), under its own privacy policy. Mihrab sends no account identifier, advertising identifier or device identifier.

- **Prayer times.** Sweden's (Islamiska Förbundet's), Diyanet's, Morocco's, Algeria's, Indonesia's, Tatarstan's, Russia's Central Muftiate's, Albania's, Bulgaria's, Egypt's, Kuwait's, Qatar's, Jordan's, Kazakhstan's, Brunei's, Pakistan's (Jamia Banuri Town's), the United Arab Emirates', Iran's (the Tehran Institute of Geophysics') , the United Kingdom's (Wifaqul Ulama's) and Tunisia's (the Institut National de la Météorologie's) times are calculated on your device and contact no prayer-time service. **Aladhan** (`api.aladhan.com`) is the source elsewhere unless you choose on-device calculation; it is sent your coordinates, the date and the calculation settings. Singapore's, Malaysia's, London's, Kyrgyzstan's, Tajikistan's, Dagestan's and Bashkortostan's tables come from Mihrab's own open datasets on GitHub (`raw.githubusercontent.com/MihrabHQ/Mihrab`), asked for by city; only when a day is missing there is the authority's own service asked (`www.e-solat.gov.my`, by zone code; `api-open.data.gov.sg`, with nothing about you) — for London, Kyrgyzstan and Tajikistan none is: a missing day is calculated on your device. For Türkiye Takvimi the city nearest you is looked up on your device from a map tile covering about 500 km, fetched from GitHub; its year comes from a GitHub release of the Mihrab repository, or, if missing there, from `www.namazvakti.com` by the city's id, never your coordinates.
- **Calculation and calendar updates:** at start and every few hours the app reads `certification.json` and correction lists from `raw.githubusercontent.com/MihrabHQ/mihrab-methods`, and announced Hijri-date corrections from `raw.githubusercontent.com/MihrabHQ/Mihrab`. Sent: nothing beyond the request itself.
- **Place search and naming your town:** OpenStreetMap Nominatim (`nominatim.openstreetmap.org`), and Photon (`photon.komoot.io`) for search when Nominatim is busy. Sent: your search text; or, with device location, your coordinates rounded to two decimal places (about a kilometre), automatically when you have moved about a kilometre.
- **Quran content, on request:** (the Quran text and fourteen translations are bundled in the app) tafsir (via `cdn.jsdelivr.net`, and `api.alquran.cloud` for three Tanzil editions), further translations you choose to read (`api.alquran.cloud`, `quranenc.com`), the transliteration under each ayah if you switch it on (`quran-json.risanb.com`, or `api.alquran.cloud` for the Turkish one), Arabic meanings of harder words (QuranEnc, `quranenc.com`), word meanings, roots and grammar (the Quranic Arabic Corpus: from Mihrab's own copy, a GitHub release of the Mihrab repository, or, when that cannot be reached, from the corpus's repository on GitHub, `raw.githubusercontent.com`), recitation audio (`everyayah.com`, and `cdn.mp3quran.net` for the whole-surah recitations), additional riwayat and mushaf data (Quranpedia, `api.quranpedia.net`) and mushaf fonts (GitHub releases of the Mihrab repository). Sent: the file or chapter being requested.
- **Hadith, on request:** nothing of the hadith is bundled; the hadith in your language (one download) and each of the books are downloaded when you tap to download them — from Mihrab's own copy (a GitHub release of the Mihrab repository), or, when that cannot be reached and always in the web app (a browser cannot read a release), from the original sources: HadeethEnc (`hadeethenc.com`) for texts, translations and explanations, an-Nawawi's Forty in Arabic via `cdn.jsdelivr.net`, and al-Bukhari's and Muslim's Sahih from Open-Hadith-Data on GitHub (`raw.githubusercontent.com/mhashim6/Open-Hadith-Data`); the other five books come only from Mihrab's own copy, which holds the hadith their graders call sound, and are not offered in the web app. Sent: the pack, language and entry being requested. Once you have downloaded something, the app also checks whether Mihrab's copy of it has been corrected since — when you open the Hadith tab, about once a day, and sooner only when the last check could not finish: it reads a small list of the files (`manifest.json`) from the same GitHub release and fetches again from there any file that has changed, a file over 2 MB (the books, and the hadith in most languages) only on Wi-Fi. Sent: nothing beyond the requests themselves. What you read, bookmark and note stays on your device (encrypted) unless you sync it.
- **Opening links:** If you tap a link (GitHub, the website, the store pages), it opens in your browser or the store app, under that site's policy.

- **Crash reports, only if you email one:** when the app closes unexpectedly it writes a short report **on your device**: the error and where in the code it happened, the app version, your device model and system version, the app's language and time zone, the screen you were on, a few app settings (such as the theme and the prayer-time source) and the last few things the app did. It never holds your location, your place names or anything you entered or recorded. Nothing is sent. The next time you open the app it offers to put the report in an email to the developer in your own mail app, where you can read it, change it and decide whether to send it. If you send it, the developer receives that email and the address you sent it from, and uses them only to find and fix the fault and, if needed, to reply to you. A report you do not send is deleted from your device after 14 days, when you delete it under Settings › About, or when you reset the app.

The app contains **no** advertising SDKs, analytics SDKs, tracking, crash-reporting services or data brokers, and it does not track you across apps or websites. Because the developer collects no data, there is nothing to share or sell.

## Purpose and legal basis (GDPR)

Processing happens on your device to provide the features you use (prayer times, Qibla, notifications, widgets, worship tracking, sync). Where it needs your location, the legal basis is your **consent** through the system permission prompt, which you can withdraw at any time. The developer is not a recipient of your data and does not process personal data on a server.

## Your rights (EU/EEA)

Because the developer holds no copy of your data, access, correction and deletion are in your hands: change or revoke permissions in system settings, enter a manual location, delete records inside the app, turn off sync, or **uninstall** the app to remove all local data. You may also write to [mihrab@elghamri.se](mailto:mihrab@elghamri.se) with any privacy question, and you can complain to the Swedish Authority for Privacy Protection (IMY, [imy.se](https://www.imy.se)) or your local supervisory authority.

## Children

Mihrab is not directed at children under 13 and does not knowingly collect personal data from anyone. There is no account and no central database, so there is nothing for the developer to delete on a child's behalf; contact us if you have any concern.

## Changes

If the app's data handling changes, this policy and its effective date will be updated. The current version is always at [https://github.com/MihrabHQ/Mihrab/blob/main/PRIVACY_POLICY.md](https://github.com/MihrabHQ/Mihrab/blob/main/PRIVACY_POLICY.md).

---

# Integritetspolicy — Mihrab: The Muslim Companion

**Gäller från:** 2026-12-03

## Om policyn

Den här policyn gäller appen **Mihrab: The Muslim Companion** ("Mihrab", "appen") för Android och iOS/iPadOS/macOS, och **Mihrab Web**, samma app i en webbläsare på [https://mihrabhq.github.io](https://mihrabhq.github.io) (se "Mihrab Web" nedan för det som skiljer sig).

| | |
|---|---|
| **Appens namn** | Mihrab: The Muslim Companion |
| **Android-paket** | `com.prayer_times` (Google Play) |
| **iOS-/macOS-bundle-ID** | `com.hassan.prayerapp` (App Store) |
| **Utvecklare / personuppgiftsansvarig** | Hassan El Ghamri, verksam under namnet Mihrab ("Mihrab team" på Google Play), Stockholm, Sverige |
| **Kontakt** | [mihrab@elghamri.se](mailto:mihrab@elghamri.se) |
| **Webbplats** | [https://mihrab.elghamri.se](https://mihrab.elghamri.se) |
| **Källkod och ärenden** | [https://github.com/MihrabHQ/Mihrab](https://github.com/MihrabHQ/Mihrab) |

Mihrab är gratis och öppen källkod. Appen har inga konton, ingen reklam, ingen analys, ingen kraschrapportering, inga köp i appen och ingen server som drivs av utvecklaren. **Utvecklaren tar inte emot, lagrar eller säljer några personuppgifter om dig.**

## Sammanfattning

- Allt du anger eller registrerar (bönelogg, fasta, dhikr, dagbok, Koranbokmärken, inställningar, plats) lagras **på din enhet**. Inget skickas till utvecklaren.
- Appen ansluter till internet för att hämta bönetider där de inte räknas ut på enheten, för att ta reda på ortens namn och söka platser, för att se efter uppdaterade beräkningsdata och rättelser av hijri-datumet, och för att ladda ned Korantypsnitt, tafsir eller recitationsljud som du ber om. Anropen går till tredjepartstjänsterna nedan, aldrig till utvecklaren.
- Synkronisering mellan dina egna enheter är valfri, förseglad från ände till ände och sker via en mapp du väljer, inte via någon Mihrab-server.

## Uppgifter som appen hanterar

**Plats (känslig).** Om du väljer enhetsplats läser appen din ungefärliga eller exakta plats (Android `ACCESS_COARSE_LOCATION` / `ACCESS_FINE_LOCATION`, iOS "När appen används") för att beräkna bönetider och Qibla-riktning. Du kan i stället ange eller söka en plats manuellt. Platsinställningar och sparade platser lagras på enheten, krypterade i vila via iOS Keychain eller Android EncryptedSharedPreferences (Android Keystore). Orterna appen har placerat dig i (som håller tiderna stadiga medan du rör dig inom en ort) ligger i appens vanliga lagring, liksom en notering om telefonens tidszon och, på Android, landet för det mobilnät den var ansluten till när den senast hittade dig: med enhetsplats jämför appen dem med de nuvarande, på enheten, för att märka att du har rest innan en position har hittats. De skickas ingenstans. Platsen skickas aldrig till utvecklaren. Den skickas (se Tredje parter) till AlAdhan, där AlAdhan är källan till dina bönetider — standard utanför de platser vars myndighets metod räknas ut på enheten — som de koordinater och det datum som behövs för uppslaget; och, med enhetsplats, till OpenStreetMap Nominatim för att ta reda på ortens namn, avrundad till två decimaler (ungefär en kilometer). Väljer du beräkning på enheten och anger platsen själv görs ingen av förfrågningarna. **I bakgrunden (valfritt; en förhandsversion på iPhone, iPad, Mac och i appen för Windows och Linux).** Bara om du slår på ”Uppdatera min plats i bakgrunden” under Inställningar → Plats och tillåter platsåtkomst ”alltid” (Android, `ACCESS_BACKGROUND_LOCATION`) eller ”Alltid” (iPhone) märker appen också en resa medan den är stängd, för att flytta dina böneaviseringar och widgetar till platsen där du är. Den spårar inte dina rörelser och sparar ingen historik över dem. På Android tar den emot de positioner telefonen redan har, kontrollerar med några timmars mellanrum om telefonens mobilnätsland eller tidszon har ändrats, och begär en position själv bara då, eller när telefonen inte har haft någon position alls på ett halvt dygn. På iPhone används bara iOS egna tjänster för betydande platsändringar och besök, där iOS självt meddelar appen att telefonen har förflyttat sig långt eller har kommit fram någonstans; appen begär ingen egen position där. På Mac, medan appen körs (med fönstret öppet eller stängt, inte när den är avslutad), ber den macOS om den här Macens position med några kilometers noggrannhet, och får besked bara när Macen har förflyttat sig en mil eller mer. I appen för Windows och Linux, medan den körs (i fönstret eller i systemfältet), ber den datorns platstjänst om en position när datorn vaknar ur viloläge, låses upp, ansluter till ett annat nätverk eller byter tidszon — högst en gång på tio minuter — och bara om datorn ger appar sin plats. När du har förflyttat dig ungefär två mil eller mer gör den samma två förfrågningar som ovan, för den nya platsen. Appen fungerar utan detta, och du kan stänga av det i appen eller i systemets inställningar när som helst.

**Rörelsesensorer.** Används enbart för att visa Qibla-kompassen. Sensorvärdena bearbetas på enheten och varken lagras eller skickas.

**Kamera.** Används enbart för att läsa parnings-QR-koden när du länkar två av dina egna enheter för synkronisering. Inget spelas in, sparas eller skickas.

**Bluetooth (Android).** Bara om du slår på inställningen för Garmin-klocka och trycker på "Hitta klockan": appen läser listan över enheter som är parade med telefonen för att välja klockans adress, med systemets Bluetooth-behörighet. Den söker inte, ansluter inte och skickar inget över Bluetooth; bönetiderna går till klockan via appen Gadgetbridge på telefonen, som du själv installerar och styr, tillsammans med två inställningar: om klockan visas med 12 eller 24 timmar, och om vädret visas i Fahrenheit, vilket appen räknar ut på telefonen utifrån platsens koordinater (koordinaterna skickas inte).

**Notiser och alarm.** Om du aktiverar bönenotiser schemaläggs de lokalt på enheten. Valfria helskärmsaviseringar använder Androids behörigheter för helskärmsnotis och exakta alarm, och på iOS 26+ systemets alarmtjänst (AlarmKit); allt schemaläggs och visas helt på enheten. Appen begär också åtkomst till Stör ej (Android `ACCESS_NOTIFICATION_POLICY`) bara för att en bönepåminnelse ska kunna ringa när du har bett om det. Inget om dina notiser skickas till utvecklaren.

**Din bönelogg och dina inställningar.** Bönelogg, fasta, dhikr, sunna-logg, dagboksinlägg, Koranbokmärken, stjärnmärkta verser, khatmah-planer, senast lästa plats, språk, utseende, beräkningsmetod och notisinställningar lagras lokalt. Känsliga poster (dagbok, fasta, dhikr, sunna) krypteras i vila med en enhetsbunden nyckel. På Android kan appens inställningar och poster följa med i Androids egen säkerhetskopia och flytt mellan enheter när du har dem påslagna i systemet; den säkerhetskopian är Googles, enligt inställningarna för ditt Google-konto, och utvecklaren har ingen åtkomst till den.

**Undantagna dagar (valfritt).** Om du slår på ”Undantagna dagar” i loggen kan du markera perioder då du inte bad, så att de varken räknas för eller emot din logg. Appen sparar bara när varje period började och slutade, som dag och bön, aldrig ett skäl. De sparas tillsammans med din bönelogg, krypterade i vila på samma sätt, och skickas ingenstans: de lämnar enheten läsbara bara i en synk eller säkerhetskopia från Mihrab som du själv ställer in, och inte ens då om du väljer ”Behåll bara på den här enheten”. (Androids egen säkerhetskopia, om du har den på, kan ta med dem så som de är sparade: krypterade, med en nyckel som stannar på den här enheten.) De ingår aldrig i en kraschrapport. Medan en period pågår får widgeten på hemskärmen veta från vilken bön loggningen är pausad, från i dag och framåt och aldrig varför, så att den slutar erbjuda de bönerna: den uppgiften ligger i widgetens egen lagring på enheten, som inte är krypterad och som Androids egen säkerhetskopia kan ta med, och den utelämnas från appens första uppdatering av widgeten efter dagen då perioden slutar. Stänger du av funktionen slutar de räknas; nollställer du böneloggen raderas de.

**Bilder och filer.** När du exporterar en månadsbild med bönetider eller en dataexport sparar appen den där du väljer (fotobibliotek eller fil). Appen lägger bara till den bild du exporterar och bläddrar inte i ditt fotobibliotek.

**Enhetssynk (valfritt).** Om du slår på synk slås en ögonblicksbild av de kategorier du valt samman mellan dina egna enheter. Ögonblicksbilden förseglas till den andra enhetens nyckel och skrivs till en mapp du väljer (t.ex. en mapp i din egen molnlagringsapp). Utvecklaren kan inte läsa den och har ingen åtkomst till mappen. En enhet läggs bara till bland dina när du skriver in dess kod, eller när du godkänner den på synkskärmen efter att den anmält sig där; dessförinnan delas inget med den. Du kan stänga av synk och glömma en enhet när som helst.

**Om säker lagring slutar fungera.** Dina poster och din plats sparas i enhetens krypterade lagring (Keychain på iOS, Keystore-baserad lagring på Android). Om den lagringen vägrar fungera sparar appen poster och plats i en okrypterad fil i sin egen privata mapp hellre än att förlora dem, undantar filen från systemets säkerhetskopior, säger till under Inställningar → Synk, och flyttar tillbaka dem så snart den krypterade lagringen fungerar igen. Synknyckeln och listan över parkopplade enheter sparas aldrig okrypterat: utan krypterad lagring är synk otillgänglig på den enheten.

**Widgetar och Live Activity.** Widgetar och iOS Live Activity visar de bönetider appen redan har. De använder ingen server och ingen pushtjänst.

**Urklipp.** Appen lägger bara text i urklipp när du trycker på en kopieringsåtgärd (t.ex. en parningskod).

## Mihrab Web

Mihrab Web är samma app i din webbläsare. Det här skiljer sig:

- **Var dina uppgifter lagras.** Dina inställningar, din plats, sparade platser, Koranbokmärken och poster sparas i webbläsarens lagring för webbplatsen (`localStorage` och IndexedDB), bara i den webbläsaren. Mihrab krypterar dem inte där, och det finns ingen enhetssynk. Rensar du webbplatsens data i webbläsaren tas de bort.
- **Värd.** Sidan och dess Koranfiler (typsnitt, riwayat, ordtidtabeller, ordbetydelser) levereras av **GitHub Pages** (`mihrabhq.github.io`), som ser din IP-adress och vilka filer som begärs, enligt GitHubs integritetspolicy.
- **Din första plats.** När du öppnar sidan första gången frågar den **GeoJS** (`get.geojs.io`), eller **ipapi.co** om GeoJS inte svarar, vilken stad din internetanslutning är registrerad i, och ställer det som en fråga. Skickas: bara själva förfrågan, som bär din IP-adress. Inget sparas om du inte bekräftar; du kan välja plats själv i stället. Enhetsplats i webbläsaren använder webbläsarens egen platsbehörighet.
- **Notiser.** Om du tillåter dem visas bönenotiser av webbläsaren, schemalagda i sidan och bara medan den är öppen. Ingen pushtjänst används.

## Tredje parter

När du använder dessa funktioner kontaktar din enhet tjänsten direkt. Tjänsten kan se tekniska uppgifter som din IP-adress, tidpunkt, begärd URL och appens namn och version (skickas med varje förfrågan som dess User-Agent), enligt sin egen integritetspolicy. Mihrab skickar inget kontoid, reklam-id eller enhets-id.

- **Bönetider.** Sveriges (Islamiska Förbundets), Diyanets, Marockos, Algeriets, Indonesiens, Tatarstans, Rysslands centrala muftiats, Albaniens, Bulgariens, Egyptens, Kuwaits, Qatars, Jordaniens, Kazakstans, Bruneis, Pakistans (Jamia Banuri Towns) och Förenade Arabemiratens tider räknas ut på enheten och kontaktar ingen bönetidstjänst. **Aladhan** (`api.aladhan.com`) är källan på andra platser om du inte väljer beräkning på enheten; den får dina koordinater, datumet och beräkningsinställningarna. Singapores, Malaysias, Londons, Kirgizistans, Tadzjikistans, Dagestans och Basjkiriens tabeller kommer från Mihrabs egna öppna dataset på GitHub (`raw.githubusercontent.com/MihrabHQ/Mihrab`), per ort; bara när en dag saknas där frågas myndighetens egen tjänst (`www.e-solat.gov.my`, med zonkod; `api-open.data.gov.sg`, utan något om dig) – för London, Kirgizistan och Tadzjikistan ingen: en dag som saknas räknas ut på enheten. För Türkiye Takvimi slås närmaste stad upp på enheten i en kartruta på cirka 50 mil som hämtas från GitHub; året hämtas från en GitHub-release i Mihrab-repot, eller, om det saknas där, från `www.namazvakti.com` med stadens id, aldrig dina koordinater.
- **Uppdateringar av beräkningar och kalender:** vid start och med några timmars mellanrum läser appen `certification.json` och korrigeringslistor från `raw.githubusercontent.com/MihrabHQ/mihrab-methods`, och aviserade rättelser av hijri-datumet från `raw.githubusercontent.com/MihrabHQ/Mihrab`. Skickas: inget utöver själva förfrågan.
- **Platssökning och ortens namn:** OpenStreetMap Nominatim (`nominatim.openstreetmap.org`), och Photon (`photon.komoot.io`) för sökning när Nominatim är upptagen. Skickas: din söktext; eller, med enhetsplats, dina koordinater avrundade till två decimaler (ungefär en kilometer), automatiskt när du har flyttat dig ungefär en kilometer.
- **Koraninnehåll, på begäran:** (Korantexten och fjorton översättningar följer med appen) tafsir (via `cdn.jsdelivr.net`, och `api.alquran.cloud` för tre Tanzil-utgåvor), ytterligare översättningar du väljer att läsa (`api.alquran.cloud`, `quranenc.com`), translittereringen under varje vers om du slår på den (`quran-json.risanb.com`, eller `api.alquran.cloud` för den turkiska), arabiska betydelser av svårare ord (QuranEnc, `quranenc.com`), ordens betydelser, rötter och grammatik (Quranic Arabic Corpus: från Mihrabs egen kopia, en GitHub-release i Mihrab-repot, eller, när den inte nås, från korpusens repo på GitHub, `raw.githubusercontent.com`), recitationsljud (`everyayah.com`, och `cdn.mp3quran.net` för recitationerna av hela suror), ytterligare riwayat- och mushaf-data (Quranpedia, `api.quranpedia.net`) och mushaf-typsnitt (GitHub-releaser för Mihrab-repot). Skickas: den fil eller sura som begärs.
- **Hadith, på begäran:** inga hadither följer med appen; haditherna på ditt språk (en nedladdning) och var och en av böckerna hämtas när du trycker för att ladda ner dem – från Mihrabs egen kopia (en GitHub-release i Mihrab-repot), eller, när den inte nås och alltid i webbappen (en webbläsare kan inte läsa en release), från originalkällorna: HadeethEnc (`hadeethenc.com`) för texter, översättningar och förklaringar, an-Nawawis fyrtio på arabiska via `cdn.jsdelivr.net`, och al-Bukharis och Muslims Sahih från Open-Hadith-Data på GitHub (`raw.githubusercontent.com/mhashim6/Open-Hadith-Data`); de fem övriga böckerna hämtas bara från Mihrabs egen kopia, som innehåller de hadither som deras granskare kallar sunda, och erbjuds inte i webbappen. Skickas: det paket, språk och den hadith som begärs. När du har laddat ner något kontrollerar appen också om Mihrabs kopia har rättats sedan dess – när du öppnar fliken Hadith, ungefär en gång per dygn, och tidigare bara när den förra kontrollen inte kunde slutföras: den läser en liten fillista (`manifest.json`) från samma GitHub-release och hämtar därifrån på nytt de filer som har ändrats, en fil över 2 MB (böckerna, och haditherna på de flesta språk) bara via wifi. Skickas: inget utöver själva förfrågningarna. Det du läser, bokmärker och antecknar stannar på enheten (krypterat) om du inte synkar det.
- **Öppna länkar:** Om du trycker på en länk (GitHub, webbplatsen, butikssidorna) öppnas den i webbläsaren eller butiksappen, enligt den webbplatsens policy.

Appen innehåller **inga** reklam-SDK:er, analys-SDK:er, spårning, kraschrapporteringstjänster eller datamäklare, och den spårar dig inte över appar eller webbplatser. Eftersom utvecklaren inte samlar in några uppgifter finns inget att dela eller sälja.

## Ändamål och rättslig grund (GDPR)

Behandlingen sker på din enhet för att tillhandahålla de funktioner du använder (bönetider, Qibla, notiser, widgetar, bönelogg, synk). Där platsen behövs är den rättsliga grunden ditt **samtycke** via systemets behörighetsfråga, som du när som helst kan återkalla. Utvecklaren är inte mottagare av dina uppgifter och behandlar inga personuppgifter på någon server.

## Dina rättigheter (EU/EES)

Eftersom utvecklaren inte har någon kopia av dina uppgifter ligger tillgång, rättelse och radering i dina egna händer: ändra eller återkalla behörigheter i systeminställningarna, ange en manuell plats, ta bort poster i appen, stäng av synk eller **avinstallera** appen för att ta bort all lokal data. Du kan också skriva till [mihrab@elghamri.se](mailto:mihrab@elghamri.se) med frågor om integritet, och du kan klaga hos Integritetsskyddsmyndigheten (IMY, [imy.se](https://www.imy.se)) eller din lokala tillsynsmyndighet.

## Barn

Mihrab riktar sig inte till barn under 13 år och samlar inte medvetet in personuppgifter från någon. Det finns inget konto och ingen central databas, så det finns inget för utvecklaren att radera för ett barns räkning; hör av dig om du har några frågor.

## Ändringar

Om appens datahantering ändras uppdateras denna policy och datumet. Aktuell version finns alltid på [https://github.com/MihrabHQ/Mihrab/blob/main/PRIVACY_POLICY.md](https://github.com/MihrabHQ/Mihrab/blob/main/PRIVACY_POLICY.md).
