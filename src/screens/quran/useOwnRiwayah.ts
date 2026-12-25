import type { QuranState } from '../../quran/quranTypes';
import { useEffect, useMemo, useState } from 'react';
import { loadSurah } from '../../quran/quran';
import { useRiwayahAvailability } from '../../quran/riwayahData';
import { resolveRiwayah, riwayahTextFontFamily, riwayahById } from '../../quran/riwayat';
import { type RiwayahRow, riwayahRows } from '../../quran/riwayahRows';
import { tajweedColoursShown } from '../../quran/tajweed/tajweedSupport';
import { loadWarshSurah } from '../../quran/tajweed/warshTajweed';
import { getSurahTranslation } from '../../quran/translations';
import type { Props } from './TranslationSurahScreen';
import type { AyahRow } from './translationSurahParts';

/** The surah in the reader's own riwayah: its rows, its font, its colours. */
export function useOwnRiwayah({
  setRows,
  surahNumber,
  quran,
  rows,
  hifzReview,
  setTranslations,
  edition,
}: {
  setRows: React.Dispatch<React.SetStateAction<AyahRow[] | null>>;
  surahNumber: number;
  quran: QuranState;
  rows: AyahRow[] | null;
  hifzReview: Props['hifzReview'];
  setTranslations: React.Dispatch<React.SetStateAction<string[] | null>>;
  edition: string;
}) {
  // Left as written, as the screen it was part of is (babel.reactCompiler.js).
  'use no memo';
  useEffect(() => {
    let cancelled = false;
    setRows(null);
    void loadSurah(surahNumber).then(loaded => {
      if (cancelled || !loaded) return;
      setRows(
        loaded.arabic.map((arabic, i) => ({ ayah: i + 1, arabic })),
      );
    });
    return () => {
      cancelled = true;
    };
  }, [surahNumber, setRows]);

  /**
   * THE READER'S OWN RIWAYAH, WHILE REVISING (#138).
   *
   * Reciting from memory is reciting in the riwayah one memorised: a Warsh
   * reader checked against the Ḥafṣ wording was checked against the wrong
   * text (مَلِكِ for مَالِكِ, and every hamza and imāla). So under a review
   * each row carries the riwayah's ayah(s) for that Ḥafṣ ayah — placed by
   * the Ḥafṣ ayahs it is recited in, never by its number (`riwayahRows`) —
   * in the riwayah's font, and with Warsh's tajwīd colours when they are
   * on. Only under a review: the reading view is the Ḥafṣ text its
   * translation, recitations and word timing are cut to.
   */
  useRiwayahAvailability();
  const shownRiwayah = resolveRiwayah(quran.prefs.riwayah);
  const rowCount = rows?.length ?? 0;
  const reviewing = hifzReview != null;
  const ownRows = useMemo<RiwayahRow[] | null>(
    () => (reviewing && rowCount > 0 ? riwayahRows(shownRiwayah, surahNumber, rowCount) : null),
    [reviewing, rowCount, shownRiwayah, surahNumber],
  );
  const ownFont = ownRows ? riwayahTextFontFamily(shownRiwayah) : null;
  // Ḥafṣ's colours are in its page fonts (a `glyph` riwayah); Warsh's are
  // spans over its own text, below.
  const hafsColours =
    riwayahById(shownRiwayah).render === 'glyph' &&
    tajweedColoursShown(shownRiwayah, quran.prefs.tajweedColours);
  const warshColours =
    ownRows != null &&
    shownRiwayah === 'warsh' &&
    tajweedColoursShown(shownRiwayah, quran.prefs.tajweedColours);
  const [warshData, setWarshData] = useState<Awaited<ReturnType<typeof loadWarshSurah>>>(null);
  useEffect(() => {
    if (!warshColours) {
      setWarshData(null);
      return;
    }
    let alive = true;
    void loadWarshSurah(surahNumber).then(data => {
      if (alive) setWarshData(data);
    });
    return () => {
      alive = false;
    };
  }, [warshColours, surahNumber]);

  useEffect(() => {
    let cancelled = false;
    setTranslations(null);
    // Defer the (potentially first-time) 1–2 MB edition read until after
    // the transition/paint. The timeout stays now that the read is off
    // the bundle and onto the disk: it is what keeps the first frame of
    // the screen from waiting on it at all.
    const timer = setTimeout(() => {
      if (cancelled) return;
      getSurahTranslation(edition, surahNumber)
        .then(texts => {
          if (!cancelled) setTranslations(texts);
        })
        .catch(() => {
          if (!cancelled) setTranslations([]);
        });
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [edition, surahNumber, setTranslations]);
  return { shownRiwayah, ownRows, ownFont, hafsColours, warshData };
}
