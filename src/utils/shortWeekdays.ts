/**
 * The weekdays, short enough to stand before a day's number in a table, in the
 * reader's language and Sunday first. English keeps the two letters it had.
 *
 * Arabic has no short form of its own and is given the name without its
 * article ("جمعة 25"); the full stop some languages end a short name with
 * ("ven.") is left out.
 */
const ENGLISH = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

const made = new Map<string, string[]>();

export function shortWeekdays(language: string): string[] {
  if (language === 'en') return ENGLISH;
  let days = made.get(language);
  if (!days) {
    try {
      const name = new Intl.DateTimeFormat(language, { weekday: 'short', timeZone: 'UTC' });
      // 2024-01-07 was a Sunday.
      days = ENGLISH.map((_, i) => name.format(new Date(Date.UTC(2024, 0, 7 + i))).replace(/\.$/, ''));
      // Bengali's Thursday is given whole; this is how it is shortened.
      if (language === 'bn') days = days.map(d => (d === 'বৃহস্পতি' ? 'বৃহঃ' : d));
      if (language === 'ar') days = days.map(d => d.replace(/^ال/, ''));
    } catch {
      days = ENGLISH;
    }
    made.set(language, days);
  }
  return days;
}
