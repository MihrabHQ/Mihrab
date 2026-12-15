/**
 * The QuranEnc version each edition was checked against when it was added
 * (2026-11-05): the same text the app reads live, since the API serves its
 * current revision. QuranEnc asks that the version read be named, in
 * Settings → About and on anything shared outside the app (a daily card,
 * docs/daily-cards-plan.md §3). One list, so the two never disagree.
 */
export const QURANENC_VERSIONS: Readonly<Record<string, string>> = {
  english_rwwad: '1.0.20',
  swedish_rwwad: '1.0.2',
  hindi_omari: '1.1.5',
  french_rashid: '1.0.3',
  spanish_montada_eu: '1.0.1',
  german_rwwad: '1.0.16',
  indonesian_affairs: '1.0.1',
  indonesian_complex: '1.0.1',
  chinese_makin: '1.0.2',
};
