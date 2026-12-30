import type { PrayerDataProviderId } from './types';

/**
 * Served by Diyanet's method on the phone: Diyanet itself, IGMG, whose
 * prayer calendar is Diyanet's tables for its cities, and IGGÖ, whose
 * unified Austrian calendar is Diyanet's tables for its nine cities.
 */
export function isDiyanetSource(id: PrayerDataProviderId | null | undefined): boolean {
  return id === 'diyanet' || id === 'igmg' || id === 'iggo';
}

/** Calculation-method picker does not apply (provider uses fixed rules/tables). */
export function providerHidesCalculationMethod(
  id: PrayerDataProviderId,
): boolean {
  return (
    id === 'islamiska_forbundet' ||
    id === 'habous' ||
    id === 'marw' ||
    id === 'muis' ||
    id === 'jakim' ||
    id === 'kemenag' ||
    // London's timetable is its own; the Hanafi toggle picks its second Asr.
    id === 'london' ||
    id === 'kmdb' ||
    id === 'shuro' ||
    id === 'dagestan' ||
    id === 'bashkortostan' ||
    id === 'dumrt' ||
    id === 'cdum' ||
    // Albania's and Bulgaria's are their own methods; the Hanafi Asr toggle still applies.
    id === 'kmsh' ||
    id === 'grandmufti' ||
    id === 'egypt' ||
    id === 'kuwait' ||
    id === 'qatar' ||
    id === 'jordan' ||
    id === 'kazakhstan' ||
    id === 'brunei' ||
    // Jamia Banuri Town's is its own method; the Hanafi Asr toggle still applies.
    id === 'banuri' ||
    id === 'uae' ||
    id === 'tehran' ||
    // Wifaqul Ulama prints both Asrs; the toggle picks between them.
    id === 'wifaq' ||
    id === 'tunisia' ||
    id === 'saudi' ||
    id === 'norway' ||
    id === 'maldives' ||
    id === 'srilanka' ||
    id === 'mjc' ||
    id === 'oman' ||
    id === 'own_timetable' ||
    // The calendar is its own method; the Hanafi Asr toggle still applies
    // (it picks the calendar's Asr-ı sânî).
    id === 'namazvakti' ||
    // Diyanet's method is fixed; its Asr-ı sânî is the Hanafi toggle.
    id === 'diyanet' ||
    // IGMG's and IGGÖ's calendars are Diyanet's tables: the same method, the same toggle.
    id === 'igmg' ||
    id === 'iggo'
  );
}

/**
 * Hanafi Asr toggle is hidden: the authority publishes a single schedule, with
 * one (Shafi'i) Asr, and the source serves it as printed — Settings says so
 * where the reader's school is Hanafi. Sweden's, Morocco's and Algeria's are
 * computed on the phone, but each reproduces a ministry's printed table, and
 * every path of those sources (the listed city, and the stand-in beyond it)
 * keeps the printed, standard Asr on purpose. Kemenag is not among them: its
 * times are the ministry's method computed on the phone, which takes the
 * Hanafi shadow as Diyanet's does. Nor London's: its timetable prints both
 * Asr times, and the toggle picks the second.
 */
export function providerHidesHanafiAsr(id: PrayerDataProviderId): boolean {
  return (
    id === 'islamiska_forbundet' ||
    id === 'habous' ||
    id === 'marw' ||
    id === 'muis' ||
    id === 'jakim' ||
    // Kyrgyzstan's and Tajikistan's print one Asr too — the Hanafi one (`providerPrintsHanafiAsrOnly`).
    id === 'kmdb' ||
    id === 'shuro' ||
    // Dagestan's prints one Asr, the first.
    id === 'dagestan' ||
    // Bashkortostan's prints one Asr, the Hanafi one; so do Tatarstan's and the Central Muftiate's.
    id === 'bashkortostan' ||
    id === 'dumrt' ||
    id === 'cdum' ||
    // Kazakhstan's too.
    id === 'kazakhstan' ||
    // Norway's calendar has one Asr of its own: one shadow in summer time and two in winter in the south, half-way to sunset in the north.
    id === 'norway' ||
    // The one Asr the reader's mosque prints.
    id === 'own_timetable'
  );
}

/**
 * The one Asr the source prints is the Hanafi one (two shadow lengths):
 * Kyrgyzstan's, Tajikistan's, Bashkortostan's, Tatarstan's and the Central
 * Muftiate of Russia's. The screens then say "Hanafi Asr" whatever the reader's
 * school is set to, and Settings tells a reader of another school so.
 */
export function providerPrintsHanafiAsrOnly(id: PrayerDataProviderId | null | undefined): boolean {
  return id === 'kmdb' || id === 'shuro' || id === 'bashkortostan' || id === 'dumrt' || id === 'cdum' || id === 'kazakhstan';
}
