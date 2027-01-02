/**
 * Nothing may go missing — enforced against the source, not against memory.
 *
 * The risk with export/import is not the code that exists; it is the store
 * somebody adds in six months. A new `prayerapp.tasbih.v2` would be written,
 * read, shown on a screen, and silently left out of every backup — and the
 * person who discovers it will be the one restoring onto a new phone after
 * losing the old one.
 *
 * So this test reads every storage key the app declares and requires each
 * one to be in exactly one of two lists: it travels with the user, or it is
 * device-local and named here with a reason. Adding a store without deciding
 * which fails the build. That is the point.
 */
import * as fs from 'fs';
import * as path from 'path';

const SRC = path.join(__dirname, '..', 'src');

/** Every `*_KEY = 'literal'` / `STORAGE_KEY = 'literal'` in the source. */
function declaredKeys(): Map<string, string[]> {
  const found = new Map<string, string[]>();
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(p);
        continue;
      }
      if (!/\.tsx?$/.test(entry.name)) continue;
      const text = fs.readFileSync(p, 'utf8');
      /**
       * Matches: const FOO_KEY = 'value';  export const KEY = "value";
       *
       * The bare names are in the pattern deliberately. It used to insist
       * on a character BEFORE the word — `[A-Z][A-Z0-9_]*(?:KEY|PREFIX)` —
       * so a store called plainly `KEY`, which is the commonest name a
       * single-key module gives it, walked straight past this whole file.
       * Found by writing one (issue #56) and noticing it was never asked
       * about.
       */
      const re =
        /(?:export\s+)?const\s+[A-Z0-9_]*(?:KEY|PREFIX)[A-Z0-9_]*\s*(?::\s*string\s*)?=\s*['"]([^'"]+)['"]/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(text))) {
        const key = m[1];
        found.set(key, [...(found.get(key) ?? []), path.relative(SRC, p)]);
      }
    }
  };
  walk(SRC);
  return found;
}

/**
 * Carried by export / import. Must match `snapshotStore.ts` exactly — if
 * these drift, one of the two is wrong and this is where it shows.
 */
const TRAVELS = new Set([
  'prayerapp.journal.v1',
  'prayerapp.fasting.v1',
  'prayerapp.dhikr.v1',
  'prayerapp.sunnah.v1',
  'mihrab.quran.v1',
  'prayerapp.settings.v1',
  'prayerapp.location.v1',
  'prayerapp.hadith.v1',
  // Carried with the prayers, unless kept on this device only (§4.6).
  'prayerapp.excused.v1',
]);

/**
 * Deliberately left behind, each with the reason it would be wrong to carry.
 *
 * "Derived" means the device rebuilds it for itself; "describes this phone"
 * means copying it would make a claim about a device that never did the
 * thing; "too large" means it is content, not record, and re-downloadable.
 */
const STAYS: Record<string, string> = {
  'prayerapp.moments.seen.v1':
    'which duas and rewards this device has shown after a log, so that it shows another next time — turns taken on a screen, not a setting or a record (moments/momentStore.ts)',
  'mihrab.carRecents.v1':
    'the last few things chosen from the car\'s screen, listed there again — what a hand reached for in this car, like the range last played from the ayah sheet (car/carRecents.ts)',
  'mihrab.recite.memorise.v1':
    'where a reader is in memorising a new portion by ear, on this phone — a place a hand was, offered to be continued; marking it writes the Hifz record, which travels (quran/recite/memorise.tsx)',
  'mihrab.recite.reviewMic.v1':
    'whether this reader last checked a review with the microphone on, on this phone — a habit of this device, like where a hand was (quran/recite/useReviewRecite.tsx)',
  'mihrab.hifz.unconfirmed.v1':
    'a recitation heard today and not yet graded, kept until its reader says how it went; confirming it writes the Hifz record, which travels (quran/recite/hifzSittings.ts)',
  'mihrab.recite.capability.v1':
    'how fast this phone runs the recitation model, measured once per app version — it describes this phone, not the reader (quran/recite/reciteStore.ts)',
  'mihrab.quran.playChoice.v1':
    'the range last played in each surah from the ayah sheet, offered again on this device — where a hand was last, not a setting or a record (quran/audio/playChoice.ts)',
  'mihrab.library.reading.v1':
    'the paragraph a reader is at in each Library book, on this device — a place in a text, like the chapter place before it (hadith/libraryShelf.ts)',
  'mihrab.library.bookmarks.v1':
    'where Library bookmarks were kept for a day before they moved into the hadith record, which travels; read once to move them, then removed (hadith/libraryShelf.ts)',
  'mihrab.library.pdfTone.v1':
    'the colour a reader has a PDF\'s paper on this device — about this screen and the room it is read in (hadith/libraryPdfView.ts)',
  'mihrab.library.pdfZoom.v1':
    'the zoom each PDF book was left at on this device — it depends on this screen\'s width, and is lost with nothing else (hadith/libraryPdfView.ts)',
  'mihrab.library.place.v1':
    'the chapter last opened in each Library book, on this device — a place in a text, kept like the Hadith tab\'s page and not a record of reading (hadith/libraryShelf.ts)',
  'mihrab.hadith.recentSearches.v1':
    'the last few searches in the Hadith tab that led to a hadith, offered again on this device — what was typed here, not a record to carry (hadith/recentSearches.ts)',
  'mihrab.duas.progress.v1':
    'where today’s adhkar were left on THIS phone — the counts and the dua, dropped after twelve hours; a group read to its end is recorded as dhikr, which travels (duas/duaProgress.ts)',
  'mihrab.hadith.isnadShown':
    'whether the hadith reader unfolds the chain of narrators — how a screen is drawn on this device (hadith/isnad.ts)',
  'mihrab.hadith.mode':
    'which half of the Hadith tab (Learn or Browse) was on show — a view on this screen, not a record of reading (screens/HadithScreen.tsx)',
  '@mihrab/resume/v1':
    'device-local, and half an hour old at most — where THIS phone was left, for a start after the system closed the app (navigation/resumeWhereLeft.ts)',
  '@mihrab/crash/js.v1':
    'the note of this phone’s last crash, for the person to email or not — about one device, kept a fortnight, and never to travel anywhere by itself (crash/crashRecorder.ts)',
  '@mihrab/ramadan/asked.v1':
    'which Ramadan questions and screens THIS phone has already shown (the Imsak choice, the Eid screen) — about this screen having asked, not the record; the answers themselves travel in settings (ramadan/ramadanAsked.ts)',
  '@mihrab/crash/offered.v1':
    'which crash this phone has already asked about — meaningless on any other (crash/crashRecorder.ts)',
  coveredUntil:
    "not a store — a key in a prayer alert's own data, saying where its schedule ends (notifications/alertCoverage.ts)",
  'mihrab.voiceHint.dismissed':
    'a hint put away on THIS phone — "keep this voice" for a reading; a new phone may as well be told once',
  'log.graph': 'a view, not a record — which of the two graphs the Log draws on THIS phone',
  'mihrab.listenProgress.v1':
    'device-local — where a listen on THIS phone stopped; the reading marker is what travels',
  'prayer_times_cache.v2': 'derived — recomputed from coordinates and method',
  '@mihrab/logTiming/v1':
    "derived — this phone's prayer windows and a copy of a setting, rewritten by Today (#74)",
  '@mihrab/skyTheme/v1':
    'derived — the last sky the hero drew, kept for the moment before it draws again; the next phone draws its own',
  '@mihrab/todayLayout/v1':
    "derived — the sizes Today settled on for this phone's window and text size; the next phone measures its own",
  '@mihrab/dayWords/v1':
    "derived — the day bar's weekday and date in the reader's language, as the formatter gave them; the next phone formats its own",
  prayer_times_cache: 'derived — the legacy cache, migrated then deleted',
  'mihrab.alertsWrittenForVersion':
    'describes this INSTALL — the build whose first start wrote the prayer alerts ' +
    'again (src/notifications/afterUpdate.ts); another device’s would skip or repeat it',
  'prayer_times_cache.schema':
    'describes this phone — which cache schema its launch sweep last cleared up after',
  'prayerapp.prayer.v1': 'dead — named in resetAppData but written nowhere',
  'mihrab.cityRegistry.v1': 'describes this phone — where it has been',
  'mihrab.locationAnchor.v1': 'describes this phone — its time zone and network country at its last position',
  'mihrab.backgroundLocation.v1': 'a permission of this phone (location "all the time") — a second phone is asked for itself',
  'mihrab.dataStatus.v1': 'derived — diagnostics about the last fetch',
  'prayerapp.providerHealth.v1': 'describes this phone — which host failed here',
  'islamiska_forbundet.reverse.v1': 'derived cache, and holds coordinates',
  'ifis.dataset.v1.city.': 'derived — a per-city timetable cache',
  'namazvakti.tile.v1.': 'derived — a cached city-index tile',
  'namazvakti.city.v1.': 'derived — a per-city yearly timetable cache',
  'namazvakti.fit.v1.': 'derived — a city’s point fitted from its cached year',
  'namazvakti.noTable.v1': 'derived — cities the site was found to publish nothing for',
  'muis.dataset.v1.city.': 'derived — Singapore’s published timetable, re-downloadable',
  'jakim.dataset.v1.city.': 'derived — a JAKIM zone’s published timetable, re-downloadable',
  'kemenag.dataset.v1.city.': 'derived — a regency’s published timetable, re-downloadable',
  'habous.dataset.v1.city.':
    'derived — the ministry’s published timetable for one city, re-downloadable',
  'hijri.overrides.v1':
    'derived — the announced Hijri month starts, re-downloadable from the server',
  'hijri.overrides.v1.checkedAt': 'describes this phone — when it last asked the server',
  'hijri.calendars.v1':
    'derived — the authorities\' Hijri calendars, re-downloadable from mihrab-methods\' feed',
  'hijri.calendars.v1.checkedAt': 'describes this phone — when it last asked the feed',
  'hijri.announcements.v1':
    'derived — the Ramadan and Eid announcements, re-downloadable from the server; the authority followed is a setting and travels',
  'hijri.announcements.v1.checkedAt': 'describes this phone — when it last asked the server',
  'methods.certification.v1':
    'derived — the methods’ certification, re-downloadable from MihrabHQ/mihrab-methods',
  'methods.certification.v1.checkedAt': 'describes this phone — when it last asked for the certification',
  'methods.certification.v1.builtWith': 'describes this phone — the lists and revisions of the build that last read the certification',
  'hadith.packs.v1.nextCheck':
    'describes this phone — when it next asks whether a downloaded Hadith pack was corrected',
  'clock.skew.v1': 'describes this phone — how far its clock was from the server’s, and when',
  'methods.corrections.v1.':
    'derived — a newer correction list for a method this build computes, re-downloadable',
  'methods.packs.v1.state':
    'describes this phone — which newer methods it took from the feed, and that each gave its own answers on this phone’s engine; another phone fetches and tests them itself',
  'methods.packs.v1.loading': 'describes this phone — the pack it was loading when it last stopped',
  'methods.packs.v1.pack.': 'derived — a newer revision of a method, re-downloadable, and used only where it was tested',
  'methods.packs.v1.list.': 'derived — the correction list of a method pack’s revision, re-downloadable',
  'methods.packs.v1.allowed':
    'describes this phone — whether its owner lets it take downloaded methods; a yes on one phone is never a yes on another (F-Droid’s build asks for it)',
  my: 'not a store — the key "My location" has in settings.locationProviders',
  manual: 'not a store — the key an unsaved picked place has in settings.locationProviders',
  'home.methodNote.dismissed.v1': 'describes this phone — the calculation note last dismissed on its Today',
  'home.zoneNote.dismissed.v1':
    'describes this phone — its zone data, and the note about it dismissed on its Today (#82)',
  'marw.dataset.v1.city.':
    'derived — the Algerian ministry’s published timetable for one city, re-downloadable',
  'mihrab.first_seen_day':
    'describes this phone — the Log’s backfill uses it as the earliest ' +
    'day it may offer, so importing another device’s would let this one ' +
    'claim days it never saw',
  'mihrab.muted_next_adhan': 'describes this phone — a one-off alert flag',
  'mihrab.tasbih.v1':
    'a sitting, not a record — it holds which dhikr is on screen and how ' +
    'far into the current round you are, and a sitting ends rather than ' +
    'migrating. The part that IS a record, the completed sets per day, is ' +
    'prayerapp.dhikr.v1 and that does travel, so nothing about someone’s ' +
    'dhikr history is lost by leaving this behind',
  'mihrab.lastSeenVersion':
    'describes this INSTALL — the app version this phone last ran, which is ' +
    'what decides whether to show release notes. Importing another device’s ' +
    'would either hide what changed or announce it twice. It replaced ' +
    'mihrab.featureTour.v1, which was device-local for the same reason',
  'mihrab.featureTour.v1':
    'describes this phone — the retired feature tour’s seen-flag, no longer ' +
    'written, read once to tell an install that predates release notes ' +
    'from a fresh one (src/polish/ChangelogSheet.tsx, LEGACY_TOUR_KEY)',
  'mihrab.syncHint.dismissed.v1':
    'describes this phone — which one-off pointers the user has waved away, ' +
    'the same kind of thing as the what’s-new version stamp',
  'mihrab.homeFeaturesOffer.v1':
    'describes this phone — whether the home screen has asked, once, about ' +
    'the full-screen alert, silencing the phone and the Live Activity ' +
    '(src/home/HomeFeaturesOffer.tsx). The answers are settings, which ' +
    'travel; a new phone with them on is never asked, and one without may ' +
    'as well be asked once',
  'mihrab.fullScreenAsked.v1':
    'describes this phone — that the first-run walkthrough offered the ' +
    'full-screen alert here, so the home screen does not ask again',
  'mihrab.skyAsked.v1':
    'describes this phone — that the first-run walkthrough showed the Sky ' +
    'theme here, so the home screen does not offer it again',
  'mihrab.webBookmarkOffer.v1':
    'describes this browser — whether Mihrab Web has said how to keep the ' +
    'page close (src/home/WebBookmarkOffer.tsx); sync never runs there.',
  'mihrab.skyThemeOffer.v1':
    'describes this phone — whether the home screen has offered the Sky ' +
    'theme, once, to somebody from before it (src/home/SkyThemeOffer.tsx). ' +
    'The theme itself is a setting, which travels; a new phone with Sky on ' +
    'is never asked, and one without may as well be asked once',
  'mihrab.instagramOffer.v1':
    'describes this phone — whether it has said, once, that Mihrab is on ' +
    'Instagram (src/home/InstagramOffer.tsx, or the line in the alerts ' +
    'offer). Nothing of the user’s; a second phone may as well say it once',
  'mihrab.instagramOffer.newSince.v1':
    'describes this phone — when the first-run walkthrough finished here, ' +
    'so a new install is invited a week later and in other words ' +
    '(src/home/instagramTurn.ts)',
  'mihrab.offers.notBefore.v1':
    'describes this phone — when the last one-time sheet was shown here, ' +
    'so that the next waits three days (src/home/offerGap.ts)',
  'mihrab.homeFeaturesOffer.notBefore.v1':
    'describes this phone — a day’s hold after the walkthrough finished, ' +
    'so the offer is not a second welcome',
  'mihrab.quran.touchLockExplained.v1':
    'describes this phone — that the reading lock has explained itself ' +
    'here once (src/quran/MushafPhoneReader.tsx). The lock itself is a ' +
    'Quran pref, which travels',
  'mihrab.quran.featuresOffer.v1':
    'describes this phone — whether the muṣḥaf has asked, once, about its ' +
    'two off-by-default features (src/quran/QuranFeaturesOffer.tsx). The ' +
    'answer itself is in the Quran prefs, which travel; a new phone that ' +
    'already has both switched on is never asked anyway, and one that does ' +
    'not may as well be asked once more',

  'quran/riwayat/v1':
    'content, not record — a muṣḥaf the reader obtained from its publisher ' +
    'and can obtain again. It is a few megabytes of scripture per riwayah, ' +
    'it is identical on every device that has it, and Mihrab has no right ' +
    'to redistribute it (src/quran/riwayahStore.ts) — which an export ' +
    'mailed to somebody else would be doing. Manage downloads lists it ' +
    'with its size and removes it; the PREFERENCE for which riwayah to ' +
    'read does travel, inside the Quran state, and resolves back to Hafs ' +
    'on a device that has no data for it',
  'mushaf.assets.v3.complete': 'derived — a download completion marker',
  'mushaf.assets.v2.complete': 'derived — legacy download marker',
  'mushaf.assets.v1.complete': 'derived — legacy download marker',
  'prayerapp.location.fallback.v1':
    'a plaintext mirror of prayerapp.location.v1, written only when the ' +
    'Keychain write fails — exporting both would duplicate the coordinates',
  // Not storage keys, but they match the naming pattern.
  //
  // The resync gates (src/utils/resyncGate.ts) are in-memory Map keys naming
  // a piece of foreground work — "have the inputs to this changed since it
  // last ran". They are not written anywhere, they are meaningless on
  // another device, and they are meaningless in this process a second after
  // it restarts, which is exactly the behaviour wanted: a cold start should
  // do the work unconditionally.
  'root.dailyReschedules': 'a resync gate key, not a store',
  'prayerDay.foreground': 'a resync gate key, not a store',
  'home.prayerNotifications': 'a resync gate key, not a store',
  'home.endOfDayReminders': 'a resync gate key, not a store',
  'home.duaReminders': 'a resync gate key, not a store',
  'home.ramadanAlerts': 'a resync gate key, not a store',
  'home.prayerSilence': 'a resync gate key, not a store',
  'journal-log-prayer': 'a notification action id, not a store',
  'journal-log-sunnah': 'a notification action id, not a store',
  'log-day-all': 'a notification action id, not a store',
  'adhan-snooze-': 'a notification id prefix, not a store',
  'pt-': 'a notification id prefix, not a store',
  'ayah-day-': 'a notification id prefix, not a store',
  'eod-log-': 'a notification id prefix, not a store',
  'ram-': 'a notification id prefix, not a store',
  'exc-': 'a notification id prefix (the excused check-in), not a store',
  'carried-fast': 'a row key on the times sheet, not a store',
  'dua-adhkar-': 'a notification id prefix, not a store',
  'fast-rem-': 'a notification id prefix, not a store',
  'khatmah-rem-': 'a notification id prefix, not a store',
  'hifz-rem-': 'a notification id prefix, not a store',
  'hadith-day-': 'a notification id prefix, not a store',
  'hadith-plan-': 'a notification id prefix, not a store',
  'surah-kahf-': 'a notification id prefix, not a store',
  'surah-mulk-': 'a notification id prefix, not a store',
  'dhikr-rem-': 'a notification id prefix, not a store',
  'mihrab.snapshot': 'the export format tag, not a store',
  'prayerapp.sync.secret.v1':
    'this device’s X25519 secret half, and the one key in the app that ' +
    'must NEVER travel. Carrying it would give every paired device the ' +
    'same identity, so a phone that was lost could not be removed from ' +
    'the set without re-keying all of them — and the whole point of a ' +
    'per-device keypair is that losing one costs one. The PUBLIC half ' +
    'travels, by hand, as the pairing code',
  'prayerapp.sync.peers.v1':
    'the paired-device list, and it must not travel for a reason separate ' +
    'from the secret key: carrying it would make pairing transitive. ' +
    'Snapshots get exported to files and files get sent to people, so a ' +
    'friend who imported your export to look at the format would join your ' +
    'device set, and the next sync would seal your journal to their key. ' +
    'Pairing is a decision someone makes by carrying a code, once, per ' +
    'device — nothing else may create it',
  'prayerapp.sync.removed.v1':
    'devices the user has removed. It DOES travel — but only in the sealed ' +
    'body of a sync envelope, put there by folderSync, never in a snapshot ' +
    'and so never in an export. That distinction is the whole design: a ' +
    'removal must reach the other devices or "remove this tablet" means ' +
    'nothing anywhere but here, while a backup mailed to a friend must not ' +
    'be able to unpair the friend’s phones. The peer LIST cannot travel at ' +
    'all (see above) because it creates pairings; a removal only destroys ' +
    'one, and a code makes it again',
  'mihrab.sync.deviceName.v1':
    'describes this phone — the label it shows to other devices. Carrying ' +
    'it would rename every device in the set to whatever the last import ' +
    'came from',
  'prayerapp.sync.settings.v1':
    'describes this phone — the folder handle is a Storage Access Framework ' +
    'URI or an iOS security-scoped bookmark, and both are meaningless on ' +
    'any other device. Carrying it would point a phone at a directory it ' +
    'has no permission for, or at somebody else’s',
  'mihrab.prayer.utcOffset.v1':
    'the UTC offset this DEVICE was on when it last stored prayer times ' +
    '(issue #56). It describes one phone’s clock, and its whole job is to ' +
    'be compared against that same phone a moment later. Carried, a Mac in ' +
    'Stockholm would hand a phone in Casablanca the wrong idea of what it ' +
    'was last on — inventing a shift that never happened, or worse, ' +
    'matching the phone’s new offset and suppressing the real one, which ' +
    'is the exact failure the file exists to prevent',
  'mihrab.quran.download.pending':
    'names a download this PHONE stopped part way through, so the app can ' +
    'offer to pick it up (issue #55). It is a fact about one device’s ' +
    'disk: the files it refers to are here and nowhere else, and carried ' +
    'to a tablet it would offer to resume a reciter that tablet has never ' +
    'downloaded a byte of — a gigabyte fetched because another device ' +
    'lost its wifi',
  MHRB: 'the pairing code prefix, not a store',
  'mihrab-': 'the sync filename prefix, not a store',
  'prayerapp.unprotected.':
    'a prefix, not a store — it namespaces the plaintext copy durableWrite ' +
    'falls back to on a build with no Keychain. Whatever sits under it is ' +
    'the same value as the real key, so the decision that matters was ' +
    'already made against that key. Carrying the prefix itself would mean ' +
    'sending another device a copy of a secret the Keychain exists to keep ' +
    'off the wire',
  'prayerapp.witness.':
    'a prefix, not a store — under it durableWrite keeps one plaintext bit ' +
    'per encrypted key saying the key has been written on THIS device, so a ' +
    'read that fails can be told apart from a first launch (issue #38). It ' +
    'is a fact about this device\'s store, not about the user, and it must ' +
    'not travel: carried to a new phone it would say the journal exists ' +
    'there before anything had been written, and every strict read on a ' +
    'wedged store would then refuse rather than start fresh',
};

describe('every store is either carried or deliberately left', () => {
  const keys = declaredKeys();

  it('finds the stores it is supposed to be checking', () => {
    // A regex that silently matched nothing would make this whole file a
    // green light that guards nothing.
    expect(keys.size).toBeGreaterThan(15);
    for (const k of TRAVELS) expect(keys.has(k)).toBe(true);
  });

  it('has a decision recorded for every declared key', () => {
    const undecided: string[] = [];
    for (const [key, files] of keys) {
      if (TRAVELS.has(key)) continue;
      if (Object.prototype.hasOwnProperty.call(STAYS, key)) continue;
      undecided.push(`${key}  (${files.join(', ')})`);
    }
    // If this fails you have added a store. Decide: add it to the snapshot
    // in src/sync/snapshotStore.ts and to TRAVELS, or add it to STAYS with
    // the reason it should not follow the user to a new phone.
    expect(undecided).toEqual([]);
  });

  it('carries exactly the nine the snapshot layer knows about', () => {
    // The other direction: something in TRAVELS that snapshotStore forgot
    // would look decided here while never actually being written.
    const store = fs.readFileSync(
      path.join(SRC, 'sync', 'snapshotStore.ts'),
      'utf8',
    );
    const referenced = [
      'JOURNAL_KEY',
      'FASTING_KEY',
      'DHIKR_KEY',
      'SUNNAH_KEY',
      'QURAN_STORAGE_KEY',
      'SETTINGS_KEY',
      'LOCATION_KEY',
      'HADITH_KEY',
      'EXCUSED_KEY',
    ];
    for (const name of referenced) {
      // Once to read it, once to write it.
      const uses = store.split(name).length - 1;
      expect(uses).toBeGreaterThanOrEqual(2);
    }
    expect(TRAVELS.size).toBe(referenced.length);
  });

  it('never lets a device-local key slip into the carried set', () => {
    for (const key of Object.keys(STAYS)) {
      expect(TRAVELS.has(key)).toBe(false);
    }
  });
});
