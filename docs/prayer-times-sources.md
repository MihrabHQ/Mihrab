# Prayer-time sources: where the app gets its times

October 2026. Two rules. **An authority whose tables are not free to
republish is calculated, not served**: the phone computes its own method,
read off the authority's tables, with a small correction list (below).
And **every published table the app does serve comes from Mihrab's own
repo**, never from the authority's site or API directly — a
source can be down, slow, rate-limited, change shape or block a country,
and the phone should not notice. The scheduled workflows in
`.github/workflows/` fetch each source into the repo (or, where a source is
too large for git, into a release of this repo), the app reads that, and the
bundled seed carries a fresh install offline. (namazvakti.com's tables, ~55 MB a
year, are the one source kept as release assets rather than in git.)

Behind the repo, each source has a fallback, in this order:

1. **The repo's copy** (the CDN file, or the bundled seed).
2. **The source's own free API** — only for the sources that have one that
   can be used without problems (below), and only for a day the repo's copy
   lacks. Kept on the phone once answered; not asked again for six hours
   after a failure.
3. **Mihrab's own calculation** of the authority's method, fitted to its
   tables (`tools/verify-methods`), for the listed place — what fills any
   day nothing above has.

## The sources

### Calculated on the phone, nothing fetched

These are not mirrored tables. The app calculates each authority's times on
the phone, offline and for any date, with the authority's own method at the
point it computes each listed place, and a small correction list for the
few times its program rounds the other way (`src/providers/swedenCorrections.ts`
and `src/providers/data/*Corrections.json`). With the list, every time is
on the authority's printed minute over the tables checked:

| Authority | Method | By the method alone | Checked over |
|---|---|---|---|
| **Sweden** — Islamiska Förbundet (Diyanet's tables) | method 24, `congressMethod.ts`, 108 cities | 99.98 % | 2024–2027, 1.39 M times |
| **Diyanet** — Türkiye and worldwide | method 13, `diyanetMethod.ts`, 8,291 places (880 districts, 7,252 abroad, Sweden's 159) | 99.987 % | 2024–2027, 70.0 M times |
| **Morocco** — Habous | method 21, `moroccoMethod.ts`, 164 cities | 99.12 % | 27 Aug → 11 Nov 2026, 75,768 times |
| **Algeria** — Ministry of Religious Affairs | method 19, `algeriaMethod.ts`, 68 cities | 99.37 % | 1448 AH, 101,184 times |
| **Indonesia** — Kemenag | method 20, `indonesiaMethod.ts`, 521 regencies and cities | 99.97 % | Oct → Dec 2026, 266,772 times |

Sweden has two timetables, and they are two sources. Islamiska Förbundet's
(`islamiska_forbundet`, mihrab-methods' `sweden`) is its own 108 towns with
its own correction list, and is what Automatic takes in Sweden. The 159
places Diyanet itself lists in Sweden are Diyanet's (`diyanet`), with
Diyanet's list; a reader at one of them sees Diyanet marked as fitting too
in the list of sources. The two are one method at the same points, and
print the same minute where a town is on both.

Two more are computed the same way, from MihrabHQ/mihrab-methods, and are
not in the table above: **Tatarstan** — the Spiritual Administration of
Muslims of the Republic of Tatarstan (`tatarstanMethod.ts`, 44 towns and
district seats, inside the republic's outline), and **Russia's Central
Muftiate** — the Central Spiritual Administration of Muslims of Russia
(`cdumMethod.ts`, 18 cities, within 30 km of each). Both print one Asr, the Hanafi one. And two
more: **Albania** — the Muslim Community of Albania's calendar
(`albaniaMethod.ts`, Tirana and ten towns) and **Bulgaria** — the Grand
Mufti's Office's timetable (`bulgariaMethod.ts`, Sofia and 47 towns), each
one town's table with the sun taken once a day (`townTableMethod.ts`) and
served inside its country. And six more, each
served inside its country's outline: **Egypt** (the General Authority of
Survey, 77 cities), **Kuwait** (the Ministry of Awqaf, its areas),
**Qatar** (the Calendar House's table), **Jordan** (the Ministry of Awqaf,
16 zones), **Kazakhstan** (the Spiritual Administration of Muslims, 84
cities and the reader's own spot elsewhere) and **Brunei** (the Ministry of
Religious Affairs, four districts) — `ministryTimetables.ts`. And
**Pakistan** — Jamia Uloom-ul-Islamia, Banuri Town's own method
(`banuriTimetable.ts`, inside the country's outline): in one of the hundred
cities its page lists, that city's times; elsewhere in the country the same
method for the reader's own spot. Dhuhr is the minute after the zenith
(zawal) the page prints; the Hanafi Asr toggle applies. And the
**United Arab Emirates** — the General Authority of Islamic Affairs,
Endowments and Zakat's own method (`uaeTimetable.ts`): its forty-one
zones, each at its own point with its own horizons, the reader given the
zone of the nearest of its towns (`data/uaeAreas.json`); the two summits, Jebel Jais and Jebel
Hafeet, only on the mountain. And **Iran** — the University of Tehran's
Institute of Geophysics' own method (`tehranTimetable.ts`, inside the
country's outline): in one of the thirty-one province capitals its
Calendar Center prints a sheet for, that capital's times; elsewhere in the
country the same method for the reader's own spot. The sheets print no Asr
and no Isha; those are the method's (one shadow length, 14°). And the
**United Kingdom** outside London — Wifaqul Ulama (Britain)'s own method
(`wifaqTimetable.ts`): in one of the eighty-one towns it prints a timetable
for (within fifteen kilometres of the town's point), that town's times;
both its Asrs, by the Hanafi Asr setting, each held to its printed
column. Elsewhere in the country
Automatic is as before. And **Tunisia** — the Institut National de la
Météorologie's own method (`tunisiaTimetable.ts`): within twenty-five
kilometres of one of the 258 delegations it gives times for, that
delegation's times, with the horizon of its height. Further out (the open
desert of the far south) Automatic is as before: the country's method, by
AlAdhan. It gives no sunrise; the one shown is the method's.
And **Saudi Arabia** — the Umm al-Qura calendar's own method
(`saudiTimetable.ts`, inside the country): within twenty-five kilometres of
one of its 173 cities, that city's times; elsewhere in the country the same
method for the reader's own spot. Isha is ninety minutes after Maghrib, two
hours in Ramadan as the calendar dates it. And **Norway** — Islamsk Råd
Norge's own method (`norwayTimetable.ts`, inside the country's outline or
off its coast): within fifteen kilometres of one of its 358 municipalities'
points, that municipality's times; elsewhere in Norway the same method for
the reader's own spot. South of 63.5° N it is one method, north of it and
on Svalbard another; its one Asr is its own, so the Hanafi Asr setting is
not offered with it. And the **Maldives** — the Ministry of Islamic
Affairs' own method (`maldivesTimetable.ts`): the times of the nearest of
the 42 island groups its table is printed for, with that group's own
minutes; the table, and its correction list, are the same every year.
And **Oman** — the Ministry of Endowments and Religious Affairs' own
method (`omanTimetable.ts`, inside the country, Musandam included), the
arithmetic of the Ministry's app: within twenty-five kilometres of one of
the 86 places it publishes, that place's times; elsewhere in Oman the same
method for the reader's own spot. It is the Ministry's minute everywhere it
was checked, so it needs no correction list. Before it, Automatic in Oman
was AlAdhan's Dubai method (it still stands in where Oman's is not asked
for).
And **Sri Lanka** — the All Ceylon Jamiyyathul Ulama's table
(`srilankaTimetable.ts`): the nearest of its 13 zones anywhere on the
island, with that zone's own minutes; the table, and its correction list,
are the same every year, as the Maldives' are. Before it, Automatic in Sri
Lanka was Diyanet's table for its nearest listed place.
And **Austria** — IGGÖ (`iggo`): the Islamische Glaubensgemeinschaft in
Österreich's unified calendar is Diyanet's tables for its nine cities to
the minute (mihrab-methods' `iggo`), so it is Diyanet's method at the
nearest of the nine — Linz at Diyanet's Leonding — under the name Austria's
mosques print. Automatic picks it throughout the country, because a name
people know is the one they choose.
And **Cape Town** — the Muslim Judicial Council (`mjc`): the salaah times
it publishes for the city are the Muslim World League's convention with the
PrayTimes arithmetic, held to its own published times with a short
correction list (mihrab-methods' `mjc`). Automatic picks it within 60 km of
Cape Town; before it, Automatic there was AlAdhan's Muslim World League,
the same angles, so a time moves by a minute at most.
**Turkmenistan** has no
timetable of its own Muftiate's to follow; Automatic there is Diyanet's
method throughout (Diyanet prints tables for some thirty Turkmen towns),
for a listed town near the reader or the reader's own spot. In **South
Africa** Automatic asks AlAdhan for the Muslim World League's angles (the
Muslim Judicial Council's Cape Town timetable), and in **KwaZulu-Natal**
for 18° and 18°, the Jamiatul Ulama KwaZulu-Natal's Fajr and Isha — both
ahead of Diyanet's listed towns, Johannesburg and Cape Town as well as
Durban (`autoMethod.ts`). Wherever Automatic is AlAdhan, AlAdhan is asked
for the method the phone computes offline, by number — never its own
Automatic, which takes the method whose home is nearest (Tehran's for
Grozny, the Shia Leva Institute's for Erbil, JAKIM's for Vladivostok).
**Bahrain** is 18° and 18°, **Oman** Dubai's method and **Iraq**
Kuwait's, the nearest of AlAdhan's to the times each publishes. In the **United States and Canada** it asks for 15° and
15° (the Islamic Society of North America's, which the Fiqh Council of North
America suggests), likewise ahead of the places Diyanet lists there. The
certification of all of these is in mihrab-methods' `docs/status.md`.

Every time is within a minute by the method alone. Each list covers the
dates its tables do and is renewed as the authority publishes more; past
them the method alone is served. Where Islamiska Förbundet's own copy
differs from Diyanet's (a year served copied, Kiruna printed with Umeå's
table), the app follows Diyanet.

Source: [MihrabHQ/mihrab-methods](https://github.com/MihrabHQ/mihrab-methods),
where the methods, their correction lists and their check against the
timetables live; the app copies them.

Versions up to 2.31 read Sweden's, Morocco's and Algeria's times from
`data/prayer-times/v1`, `…/morocco/v1` and `…/algeria/v1`. Those files now
hold what the current app computes, in the shape those versions read, from
the first of the month to three months ahead (`tools/compat-feed/build.ts`,
`.github/workflows/compat-feed.yml`, daily; files change only when a day
does).

**IGMG** (`igmg`) is not a source of its own data: its prayer calendar is Diyanet's tables for its cities, and the app answers it with the Diyanet calculation (`isDiyanetSource`, `fetchPrayerTimes.ts`). Nothing is fetched from igmg.org.

### A timetable the reader loads

`own_timetable` is a mosque's own table, loaded from a file under *Settings ›
Prayer times › Your mosque's timetable* (`src/ownTimetable/`,
`src/settings/ownTimetable.ts`). The app writes the file and reads back that
one format: `year,month,day,fajr,sunrise,dhuhr,asr,maghrib,isha`, one row to a
day, none left out. A file is refused, with the rows named, where a date or a
time cannot be read, a day is missing, the times are out of order, or a time is
one the sun over the place does not allow; a time close to the app's own for
that day is always allowed, because far to the north a timetable leaves the sun
by convention. Each place may have one, eight in all: a
file loaded within 10 km of a table goes on from it or takes its place, and one
loaded further away is another place's. Automatic takes the nearest within
30 km, before any other source, unless it is switched off. A day it does not have, and every day
after its last, is what Automatic gives without it. Per-prayer offsets are not added to it. The tables are kept with the
location in the encrypted storage and travel with it in a backup or a sync.

### Free APIs, mirrored, the API as backup

| Source | Into the repo by | Phone's backup | Calculation behind it |
|---|---|---|---|
| **Malaysia** — JAKIM e-Solat, 69 zones | `tools/national-tables/jakim.ts` (weekly; daily in early January) | e-Solat's JSON for the zone (`nationalLive.ts`) | `malaysiaMethod.ts`, the zone's extreme over a few fitted points: 95 % on the minute, 99.9 % within one |
| **Singapore** — MUIS | `tools/national-tables/muis.ts` (weekly) | data.gov.sg's CSV (`nationalLive.ts`) | method 11 (fitted angles): within a minute, ~70 % on it |
| **London** — the London Unified Prayer Timetable (londonprayertimes.com, the East London Mosque) | `tools/national-tables/london.ts` (weekly; daily in early January), with the API key in the `LONDON_PRAYER_TIMES_KEY` secret | none: the API takes a key the phone does not carry | the Moonsighting Committee's method (15) as a stand-in past the published year — the timetable's Fajr and Isha are from observation and are no formula |
| **Kyrgyzstan** — the Spiritual Administration of Muslims (muftiyat.kg's documented public API), 115 places | `tools/national-tables/kmdb.ts` (weekly; a window of two months, moved on each run) | none: a missing day is calculated | the Muslim World League's angles with the Hanafi Asr as a stand-in — Fajr is the Administration's 18°, its Isha and margins are not read |
| **Tajikistan** — the Islamic Centre (shuroiulamo.tj): Dushanbe's table and eighteen towns as minutes from it | `tools/national-tables/shuro.ts` (weekly; as far as the site has published) | none: a missing day is calculated | the Muslim World League's angles with the Hanafi Asr as a stand-in — the Centre's table is set by hand each year (Dhuhr at 12:40 every day) and is no calculation |
| **Dagestan** — the Muftiate of the Republic of Dagestan ([islamdag.ru](https://islamdag.ru/vremya-namaza/mahachkala)), 27 towns and district seats | `tools/national-tables/dagestan.ts` (weekly; a window of four months, moved on each run — the table is the same every year) | none: a missing day is calculated | the Muslim World League's angles as a stand-in — the table's Dhuhr, sunrise, Maghrib and Isha follow a formula with margins, its Fajr and Asr are set at intervals and are no calculation |
| **Bashkortostan** — the Spiritual Administration of Muslims of the Republic of Bashkortostan ([dumrb.com](https://dumrb.com/namaz)), 63 towns and district seats | `tools/national-tables/bashkortostan.ts` (weekly; a window of three months, as far as the Administration has published) | none: a missing day is calculated | the Muslim World League's angles with the Hanafi Asr as a stand-in — the table's margins are set by hand and by season, its Dhuhr is a fixed clock time, and its sunrise is served as printed even where it is earlier than the sun's |
| **Türkiye Takvimi** — namazvakti.com | `tools/namazvakti-dataset/`: the city index into git (`build.ts`), every city's year into the `data-namazvakti-<year>` release (`years.ts`, daily) | the city's XML from the site | `namazvakti.ts`, at the city's point fitted from its year: 99.86 % on the minute |

Malaysia, Singapore and Türkiye Takvimi stay on their free sources while
those work; their calculations are the backstop, checked every week
against the tables (`tools/verify-methods`, `data/prayer-times/verification/`).
