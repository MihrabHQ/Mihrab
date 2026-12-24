import { useEffect, useState } from 'react';
import { quranDownloadState, subscribeQuranDownload, type QuranDownloadState } from './quranDownloadManager';

/** Follow the download manager: what is running, how far, and how the last run ended. */
export function useQuranDownloadRun(): QuranDownloadState {
  const [run, setRun] = useState<QuranDownloadState>(quranDownloadState);
  useEffect(() => subscribeQuranDownload(setRun), []);
  return run;
}
