/**
 * The language to write a date or a number in: the reader's, always with the
 * digits 0 to 9. Left to itself a phone writes an Arabic date with ٢٩ and a
 * Bengali one with ২৯, beside prayer times, pages and counts in 0 to 9 on the
 * same screen. The ayah numbers of a printed mushaf are its own.
 */
export const dateLocale = (language: string | undefined): string => {
  const l = language || 'en';
  return l.includes('-u-') ? l : `${l}-u-nu-latn`;
};
