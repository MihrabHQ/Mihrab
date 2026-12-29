/**
 * The printed pages (the muṣḥaf's own fonts, one to a page): whether they are
 * on the device, and fetching them. The reader draws the pages; until they
 * are here a surah is read as text, which is in the app (QuranSurahScreen).
 */
import { useEffect, useState } from 'react';
import { deleteLegacyImageStore } from './mushafDownload';
import { fontStoreKnownComplete, fontStoreStats } from './mushafFontStore';
import { MUSHAF_TOTAL_PAGES } from './mushafImages';
import { fontSetOf, quranDownloadState, startQuranDownload, subscribeQuranDownload } from './quranDownloadManager';

/** The complete Ḥafṣ font set, as the download button says it. */
export const FONT_SET_MB = 180;

/**
 * Out with the old first: an updated app may still carry the page images the
 * fonts replaced, larger than what is about to be fetched. Before the download
 * rather than after, so the peak disk use is never both.
 */
export function startMushafPagesDownload(): Promise<number> {
  const freed = deleteLegacyImageStore();
  // The manager owns it from here: it goes on when the screen is gone, and
  // tells whoever is listening how it ended.
  startQuranDownload({ kind: 'fonts' });
  return freed;
}

const arriving = (): boolean => {
  const running = quranDownloadState().running;
  return running?.kind === 'fonts' && fontSetOf(running) === 'v2';
};

/**
 * `here` once every page is, or while they are on their way: a page is drawn
 * as its font lands. For `needed` false (a muṣḥaf whose text and face are in
 * the build) there is nothing to have.
 */
export function useMushafPages(needed: boolean): 'checking' | 'missing' | 'here' {
  const [state, setState] = useState<'checking' | 'missing' | 'here'>(() =>
    !needed || fontStoreKnownComplete() || arriving() ? 'here' : 'checking',
  );
  useEffect(() => {
    if (!needed || fontStoreKnownComplete() || arriving()) {
      setState('here');
      return undefined;
    }
    let live = true;
    void fontStoreStats().then(
      stats => {
        if (live) setState(now => (now === 'here' || stats.pages >= MUSHAF_TOTAL_PAGES ? 'here' : 'missing'));
      },
      // Not to be told: the reader has its own way of asking for them.
      () => {
        if (live) setState('here');
      },
    );
    const off = subscribeQuranDownload(() => {
      if (arriving()) setState('here');
    });
    return () => {
      live = false;
      off();
    };
  }, [needed]);
  return state;
}
