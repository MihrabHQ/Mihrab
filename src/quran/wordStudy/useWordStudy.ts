/**
 * One āyah's word study, for every surface that shows it
 * (docs/quran-word-study-plan.md §5): its words — meaning and segments —
 * and the grammar graphs it has words in. None of those surfaces touches
 * the file system or the network; they read through this.
 *
 * `absent` means there is no current index on the device: never
 * downloaded, deleted, or (in the browser) not offered. When the four
 * files are on the device but the index is not — the app was updated to a
 * newer index version, or a build was cut short — the index is rebuilt
 * from them, once per launch, through the download manager, which fetches
 * nothing that is already there.
 */
import { useEffect, useState } from 'react';
import { IS_WEB_APP } from '../../config/webApp';
import { quranDownloadState, queueQuranDownload } from '../quranDownloadManager';
import type { WordRecord } from './indexBuild';
import type { Graph } from './parse';
import {
  hasWordStudy,
  hasWordStudyFiles,
  subscribeWordStudy,
  wordStudyAyah,
  wordStudyAyahCached,
} from './wordStudyStore';
import { quiet } from '../../utils/quiet';

export type WordStudyView = {
  state: 'absent' | 'loading' | 'ready';
  words: WordRecord[];
  graphs: Graph[];
};

const EMPTY: WordRecord[] = [];
const NO_GRAPHS: Graph[] = [];

let rebuildAsked = false;

/** For tests. */
export function _resetWordStudyRebuild(): void {
  rebuildAsked = false;
}

/**
 * Rebuild the index from files already on the device, once per launch.
 * Not while another download runs: the manager would only queue it behind
 * that one, which is fine, but not when a word-study run is already the
 * one running or queued.
 */
export async function rebuildWordStudyIfNeeded(): Promise<boolean> {
  if (IS_WEB_APP || rebuildAsked) return false;
  if (await hasWordStudy()) return false;
  if (!(await hasWordStudyFiles())) return false;
  if (quranDownloadState().running?.kind === 'wordStudy') return false;
  rebuildAsked = true;
  queueQuranDownload({ kind: 'wordStudy' });
  return true;
}

function fromCache(surah: number, ayah: number): WordStudyView {
  const hit = wordStudyAyahCached(surah, ayah);
  if (hit) return { state: 'ready', words: hit.words, graphs: hit.graphs };
  return { state: hit === null ? 'absent' : 'loading', words: EMPTY, graphs: NO_GRAPHS };
}

export function useWordStudy(surah: number, ayah: number): WordStudyView {
  // From memory where the surah is already read: a list row draws its
  // blocks on its first frame instead of growing into them.
  const [view, setView] = useState<WordStudyView>(() => fromCache(surah, ayah));
  const [generation, setGeneration] = useState(0);

  useEffect(() => subscribeWordStudy(() => setGeneration(g => g + 1)), []);

  useEffect(() => {
    let live = true;
    const cached = fromCache(surah, ayah);
    setView(v => (cached.state !== 'loading' ? cached : v.state === 'ready' ? cached : v));
    (async () => {
      try {
        const entry = await wordStudyAyah(surah, ayah);
        if (!live) return;
        if (!entry) {
          setView({ state: 'absent', words: EMPTY, graphs: NO_GRAPHS });
          void rebuildWordStudyIfNeeded();
          return;
        }
        setView({ state: 'ready', words: entry.words, graphs: entry.graphs });
      } catch (e) {
        quiet('quran/wordStudy/useWordStudy', e);
        if (live) setView({ state: 'absent', words: EMPTY, graphs: NO_GRAPHS });
      }
    })();
    return () => {
      live = false;
    };
  }, [surah, ayah, generation]);

  return view;
}
