import { type QuranSearchResult, searchQuran } from '../../quran/search';
import type { RiwayahId } from '../../quran/riwayat';
import { useRef, useEffect, useState } from 'react';
import { IS_WEB_APP } from '../../config/webApp';
import { wordStudyRoots } from '../../quran/wordStudy/wordStudyStore';
import { rootForQuery } from '../../quran/wordStudy/rootPage';

/** What a search finds. */
export function useQuranTabTexts({
  query,
  setResults,
  edition,
  listRiwayah,
}: {
  query: string;
  setResults: React.Dispatch<React.SetStateAction<QuranSearchResult[] | null>>;
  edition: string;
  listRiwayah: RiwayahId;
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

  return { rootHit };
}
