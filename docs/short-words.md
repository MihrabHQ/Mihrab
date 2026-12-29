# Short words, and what they mean here

For whoever translates or checks a language of the app. A word on its own
does not say what it means: "Manual" became a handbook in German, "Light"
became not heavy, "Off" in the 24-hour field became absent. These are the
short texts of the app that can be read two ways. Before changing one in
`src/i18n/locales/`, read its line; the English in the table is held to
`en.json` by `__tests__/wording.test.ts`.

| Where | English | What it means |
|---|---|---|
| `settings.themeLight` | Light | the light colours, not "not heavy" |
| `quran.lightShort` | Light | the light page, beside Sepia and Night |
| `settings.widgetText_light` | Light | light text on a dark background |
| `settings.manual` | Manual | set by hand; not a handbook |
| `settings.prePrayerReminderOff` | Off | switched off |
| `iqamah.off` | Off | switched off |
| `sync.freqOff` | Off | never by itself; switched off |
| `quran.listenSleepOff` | Off | no sleep timer |
| `settings.alertModeNotification` | Alert | a short sound, not the whole adhan |
| `settings.alertModeSilent` | Silent | shown without a sound |
| `settings.madhab` | School | a school of law (madhhab), not a place of teaching |
| `settings.heroLookTrack` | Track | the line the sun moves along, not a song |
| `home.trackLabelHorizon` | Horizon | where the sun meets the earth |
| `settings.laDesignMarkers` | Markers | the dots on the day’s line |
| `settings.accentPickerHue` | Hue | which colour, as on a colour wheel |
| `settings.silenceLead` | Start | how long before the prayer the silence begins |
| `settings.silenceDuration` | Length | how long it lasts |
| `nav.compass` | Qibla | the direction of Makkah |
| `nav.dhikr` | Dhikr | remembrance of Allah |
| `prayer.Asr` | Asr | the afternoon prayer (salah), never any act of worship |
| `prayer.Sunrise_abbr` | Sun | sunrise, cut to fit; not Sunday |
| `prayer.Midnight_abbr` | Mid | the middle of the night |
| `log.title` | Log | the record of prayers kept day by day; not signing in |
| `sunnah.logIt` | Log | write it in that record |
| `log.fastRow` | Fast | a day of fasting; not quick |
| `ramadan.fastCheck` | Fast | a day of fasting; not quick |
| `excused.end` | End | when the excused days end |
| `hijri.month_2` | Safar | the month Safar |
| `duas.part.bowing` | Bowing | ruku, in the prayer |
| `duas.part.prostrating` | Prostrating | sujud, in the prayer |
| `duas.cat.lavatory` | Lavatory | going in and coming out |
| `duas.cat.asking` | General | duas for asking, for no one occasion |
| `quran.tabMarks` | Marks | bookmarks and stars together |
| `quran.pinSet` | Set | put the marker here |
| `quran.newBookmarksFollow` | Follow | the bookmark moves on as you read |
| `quran.playModeRange` | Range | from one ayah to another |
| `quran.reading` | reading | the reading place; also the tradition of reading elsewhere: here it is the place |
| `quran.goCta` | Go | open what was typed |
| `hifz.gradeFine` | Fine | recited with a slip or two; the middle answer |
| `hifz.sheetMark` | Mark | note it as memorised |
| `hifz.suggested` | Suggested | the app proposes it |
| `hadith.memo.title` | Memorising | learning by heart |
| `hadith.library.subject.letters` | Literature | literature and poetry, not the alphabet or post |
| `hadith.filter.grade` | Grade | how sound a hadith is |
| `sync.addCta` | Pair | join two devices |
| `sync.accept` | Accept | yes to what the other device sends |
| `recite.eyeShowShort` | Show | uncover the ayah |
| `recite.stop` | Stop | stop listening |
| `liveActivity.atWord` | At | a time of day follows: "at 15:20" |
| `liveActivity.inWord` | In | a length of time follows: "in 2 hours" |
| `dailyCard.still` | Still | a picture, not a video |
| `dailyCard.dim` | Dim | darken the background |
| `dailyCard.catAll` | All | every background |
| `wordStudy.lineRoot` | Root | the three letters a word comes from |
| `compass.north` | N | one letter, as on a compass |

How the app speaks, in every language:

- To one person, plainly: *du* in German and Swedish.
- British spelling in English.
- Islamic words in plain letters: Quran, mushaf, ayah, Asr, Shafi'i,
  tafsir, dhikr. No ʿ, no dots under letters. The transliteration of a dua
  or an ayah is another thing, and keeps its signs.
- The digits 0–9 in dates, times and counts, in Arabic and Urdu too. The
  ayah's own number inside the mushaf is as it is printed.
