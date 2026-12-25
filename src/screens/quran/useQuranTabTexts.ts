import { type QuranSearchResult, searchQuran } from '../../quran/search';
import type { RiwayahId } from '../../quran/riwayat';
import type { QuranState } from '../../quran/quranTypes';
import { useRef, useEffect, useState } from 'react';
import { IS_WEB_APP } from '../../config/webApp';
import { wordStudyRoots } from '../../quran/wordStudy/wordStudyStore';
import { rootForQuery } from '../../quran/wordStudy/rootPage';
import { useVerseOfTheDay } from '../../quran/useVerseOfTheDay';
import { loadSurah } from '../../quran/quran';
import { getAyahTranslation } from '../../quran/translations';

/** What the tab reads: a search's hits, and the verse of the day. */
export function useQuranTabTexts({
  query,
  setResults,
  edition,
  listRiwayah,
  quran,
}: {
  query: string;
  setResults: React.Dispatch<React.SetStateAction<QuranSearchResult[] | null>>;
  edition: string;
  listRiwayah: RiwayahId;
  quran: QuranState;
}) {
  // Left as written, as the screen it was part of is (babel.reactCompiler.js).
  'use no memo';
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Debounced full-text search (QR-22).
  useEffect(() => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    const q = query.trim();
    if (q.length < 2) {
      setResults(null);
      return;
    }
    searchTimer.current = setTimeout(() => {
      void searchQuran(q, edition, 50).then(setResults);
    }, 300);
    return () => {
      if (searchTimer.current) clearTimeout(searchTimer.current);
    };
  }, [query, edition, setResults]);

  // A root typed as three or four Arabic letters (word study, #147): a row
  // above the text results that opens its page. Only with the set on the
  // device and the muṣḥaf in Ḥafṣ, whose words the set describes; Latin,
  // or anything else, changes nothing.
  const [rootHit, setRootHit] = useState<{ root: string; n: number } | null>(null);
  useEffect(() => {
    let live = true;
    const q = query.trim();
    if (IS_WEB_APP || listRiwayah !== 'hafs' || !/[\u0621-\u064A]/.test(q)) {
      setRootHit(null);
      return;
    }
    void wordStudyRoots().then(
      index => {
        if (!live) return;
        const root = index ? rootForQuery(q, index) : null;
        const entry = root && index ? index[root] : undefined;
        setRootHit(root && entry ? { root, n: entry.n } : null);
      },
      () => {
        if (live) setRootHit(null);
      },
    );
    return () => {
      live = false;
    };
  }, [query, listRiwayah]);

  // Verse of the day (QR-23). The hook re-reads the date at midnight and on
  // resume, so the card and the daily notification — which now schedules the
  // same date-seeded verse — never show different ayahs.
  const votdRef = useVerseOfTheDay();
  // A setting now (Settings → Quran), off unless asked for: the card is
  // one more thing above the surah list, and most readers never opened
  // it. Off, nothing below is fetched either.
  const votdOn = quran.prefs.verseOfDay;
  const [votdArabic, setVotdArabic] = useState('');
  useEffect(() => {
    if (!votdOn) return;
    let cancelled = false;
    void loadSurah(votdRef.surah).then(loaded => {
      if (cancelled || !loaded) return;
      setVotdArabic(loaded.arabic[votdRef.ayah - 1] ?? '');
    });
    return () => {
      cancelled = true;
    };
  }, [votdRef, votdOn]);
  // Fetched, not read: the editions live on disk now rather than in the
  // JS bundle. Empty for the first frame, which the card already handles
  // — it falls back to the reference alone.
  const [votdTranslation, setVotdTranslation] = useState('');
  useEffect(() => {
    if (!votdOn) return;
    let cancelled = false;
    getAyahTranslation(edition, votdRef.surah, votdRef.ayah)
      .then(text => {
        if (!cancelled) setVotdTranslation(text);
      })
      .catch(() => {
        if (!cancelled) setVotdTranslation('');
      });
    return () => {
      cancelled = true;
    };
  }, [edition, votdRef, votdOn]);
  return { rootHit, votdRef, votdOn, votdArabic, votdTranslation };
}
