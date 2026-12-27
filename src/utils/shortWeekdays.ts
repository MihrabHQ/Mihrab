/**
 * The weekdays' names for a table, in the reader's language and Sunday first:
 * whole, or short enough to stand before a day's number.
 *
 * Arabic has no short form of its own and is given the name without its
 * article ("جمعة 25"); the full stop some languages end a short name with
 * ("ven.") is left out.
 */
const ENGLISH = {
  short: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  long: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
};

const made = new Map<string, string[]>();

export function weekdayNames(language: string, form: 'short' | 'long'): string[] {
  if (language === 'en') return ENGLISH[form];
  const kept = made.get(`${language}|${form}`);
  if (kept) return kept;
  let days: string[];
  try {
    const name = new Intl.DateTimeFormat(language, { weekday: form, timeZone: 'UTC' });
    // 2024-01-07 was a Sunday.
    days = ENGLISH.short.map((_, i) => name.format(new Date(Date.UTC(2024, 0, 7 + i))).replace(/\.$/, ''));
    if (form === 'short') {
      // Bengali's Thursday is given whole; this is how it is shortened.
      if (language === 'bn') days = days.map(d => (d === 'বৃহস্পতি' ? 'বৃহঃ' : d));
      if (language === 'ar') days = days.map(d => d.replace(/^ال/, ''));
    }
  } catch {
    days = ENGLISH[form];
  }
  made.set(`${language}|${form}`, days);
  return days;
}
