/**
 * The āyah sheet's Words tab (docs/quran-word-study-plan.md §5.6). It is
 * there whether or not the set is downloaded: the one place a reader who
 * has never heard of the feature can find it.
 *
 *   Not downloaded: what it is, how big, and a button. Nothing is asked of
 *   the network before the button.
 *   Downloading: the progress, in place.
 *   Downloaded: the āyah's words in reading order, one row each — the word,
 *   its meaning (not in Arabic, as the card does not show it there) and its
 *   root. A tap selects the word for the card at the top; the selected
 *   word's row is marked. Under the list, on an āyah the treebank covers,
 *   its grammar: a line per relation, dependent first (`relations.ts`); a
 *   tap on a line selects the dependent. An āyah with no graph shows no
 *   section and says nothing about it. Grammar lives in the card, not here.
 */
import { useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppPalette } from '../../hooks/useAppPalette';
import { RADIUS, SPACING } from '../../theme/tokens';
import { TYPE, arabicTextStyle } from '../../theme/typography';
import { bundledSurahArabic } from '../quran';
import {
  quranDownloadState,
  startQuranDownload,
  subscribeQuranDownload,
} from '../quranDownloadManager';
import type { WordRecord } from './indexBuild';
import { isolate, labelKeys, spacedRoot, wordRoots } from './labels';
import { nodeText, relationLines, type WordPlace } from './relations';
import { bareWord } from './rootPage';
import { textWords } from './textWords';
import type { WordStudyView } from './useWordStudy';
import { WORD_STUDY_CREDIT_URL } from './WordCard';
import { wordStudyAyahCached } from './wordStudyStore';

export function WordsPanel({
  view,
  surah = 0,
  ayah = 0,
  arabic = '',
  selected = null,
  onSelect,
}: {
  view: WordStudyView;
  surah?: number;
  ayah?: number;
  /** The āyah's text, as the sheet holds it: the words the rows are written with. */
  arabic?: string;
  /** The card's word, by position. */
  selected?: number | null;
  onSelect?: (position: number) => void;
}) {
  const { t, i18n } = useTranslation();
  const { palette } = useAppPalette();
  const arabicUi = i18n.language === 'ar';
  const [dl, setDl] = useState(quranDownloadState);
  useEffect(() => subscribeQuranDownload(setDl), []);
  const running = dl.running?.kind === 'wordStudy';
  const pct = running && dl.progress.total > 0 ? Math.round((dl.progress.done / dl.progress.total) * 100) : 0;
  const lastFailed =
    !running && dl.last?.job.kind === 'wordStudy' && !dl.last.complete && !dl.last.cancelled ? dl.last : null;

  const ready = view.state === 'ready';
  /**
   * Each āyah's words as the text writes them — this āyah's, and those of any
   * āyah its graphs reach — cut once; an āyah whose text or words are not in
   * memory has none, and its words are shown by their place.
   */
  const cutWords = useMemo(() => {
    const out = new Map<string, readonly string[]>();
    const places = new Set<string>([`${surah}:${ayah}`]);
    for (const g of view.graphs) for (const n of g.nodes) if (Array.isArray(n)) places.add(`${n[0]}:${n[1]}`);
    for (const key of places) {
      const [s = NaN, a = NaN] = key.split(':').map(Number);
      const here = s === surah && a === ayah;
      const text = here ? arabic : bundledSurahArabic(s)?.[a - 1] ?? '';
      const count = here ? view.words.length : wordStudyAyahCached(s, a)?.words.length ?? 0;
      const words = text && count > 0 ? textWords(s, a, text, count) : null;
      // The word alone: a pause mark the text sets after it is the āyah's, not the word's.
      if (words) out.set(key, words.map(w => bareWord(w.text)));
    }
    return out;
  }, [surah, ayah, arabic, view.words, view.graphs]);
  const wordText = (at: WordPlace): string | null => cutWords.get(`${at.surah}:${at.ayah}`)?.[at.position - 1] ?? null;
  const lines = useMemo(() => {
    if (!ready || view.graphs.length === 0) return [];
    const record = (at: WordPlace): WordRecord | undefined =>
      at.surah === surah && at.ayah === ayah
        ? view.words[at.position - 1]
        : wordStudyAyahCached(at.surah, at.ayah)?.words[at.position - 1];
    return relationLines(view.graphs, { surah, ayah }, record);
  }, [ready, view.graphs, view.words, surah, ayah]);

  if (ready) {
    // Arabic set inside a line of another direction keeps its own run.
    const shown = (at: WordPlace) => {
      const w = wordText(at);
      return w == null ? null : arabicUi ? w : isolate(w);
    };
    return (
      <View style={styles.ready}>
        <Text style={[styles.body, { color: palette.muted }]}>
          {t('wordStudy.tapAWord', 'Tap a word of the āyah above to see its meaning, root and grammar.')}
        </Text>
        <View>
          {view.words.map((w, i) => {
            const position = i + 1;
            const on = selected === position;
            const root = wordRoots(w.s)[0];
            const word = wordText({ surah, ayah, position });
            return (
              <Pressable
                key={position}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={[word, arabicUi ? '' : w.m, root ? spacedRoot(root) : ''].filter(Boolean).join(' — ')}
                disabled={!onSelect}
                onPress={() => onSelect?.(position)}
                style={({ pressed }) => [
                  styles.row,
                  on ? { backgroundColor: `${palette.accentSolid}22` } : null,
                  pressed ? styles.dim : null,
                ]}>
                <Text style={[styles.word, { color: palette.text }]}>{word ?? '·'}</Text>
                <Text style={[styles.meaning, { color: palette.text }]} numberOfLines={2}>
                  {arabicUi ? '' : w.m}
                </Text>
                {root ? <Text style={[styles.root, { color: palette.muted }]}>{spacedRoot(root)}</Text> : null}
              </Pressable>
            );
          })}
        </View>
        {lines.length > 0 ? (
          <View style={styles.relations}>
            <Text style={[styles.heading, { color: palette.muted }]}>
              {t('wordStudy.relations', 'Grammar (iʿrāb)')}
            </Text>
            {lines.map((line, i) => {
              const text = t('wordStudy.relationLine', {
                dep: nodeText(t, line.dep, shown),
                rel: t(labelKeys.rel(line.label)),
                head: nodeText(t, line.head, shown),
                defaultValue: '{{dep}} — {{rel}} → {{head}}',
                interpolation: { escapeValue: false },
              });
              const select = line.select;
              return select != null && onSelect ? (
                <Pressable
                  key={i}
                  accessibilityRole="button"
                  onPress={() => onSelect(select)}
                  style={({ pressed }) => [
                    styles.line,
                    selected === select ? { backgroundColor: `${palette.accentSolid}22` } : null,
                    pressed ? styles.dim : null,
                  ]}>
                  <Text style={[styles.lineText, { color: palette.text }]}>{text}</Text>
                </Pressable>
              ) : (
                <View key={i} style={styles.line}>
                  <Text style={[styles.lineText, { color: palette.text }]}>{text}</Text>
                </View>
              );
            })}
          </View>
        ) : null}
        <Text
          accessibilityRole="link"
          onPress={() => void Linking.openURL(WORD_STUDY_CREDIT_URL)}
          style={[styles.credit, { color: palette.muted }]}>
          {t('wordStudy.credit', 'Quranic Arabic Corpus')}
        </Text>
      </View>
    );
  }
  if (view.state === 'loading' && !running) return null;

  return (
    <View style={styles.offer}>
      <Text style={[styles.body, { color: palette.text }]}>
        {t('wordStudy.offerBody', 'The meaning, root and grammar of every word, from the Quranic Arabic Corpus. About 5 MB.')}
      </Text>
      {running ? (
        <Text style={[styles.body, { color: palette.muted }]}>
          {t('quran.tafsirDownloadStrip', {
            defaultValue: 'Downloading {{name}} · {{pct}}%',
            name: t('downloads.wordStudy', 'Word meanings and grammar'),
            pct,
          })}
        </Text>
      ) : (
        <>
          {lastFailed?.error ? (
            <Text style={[styles.body, { color: palette.danger }]}>
              {t(lastFailed.error.key, { defaultValue: lastFailed.error.fallback, ...lastFailed.error.params })}
            </Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            disabled={dl.running != null}
            onPress={() => startQuranDownload({ kind: 'wordStudy' })}
            style={({ pressed }) => [
              styles.button,
              { backgroundColor: palette.accentSolid },
              (pressed || dl.running != null) && styles.dim,
            ]}>
            <Text style={[styles.buttonLabel, { color: palette.onAccent }]}>
              {lastFailed ? t('common.tryAgain', 'Try again') : t('downloads.riwayahDownload', 'Download')}
            </Text>
          </Pressable>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  offer: { gap: SPACING.sm },
  ready: { gap: SPACING.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    minHeight: 44,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADIUS.sm,
  },
  // The Qur'an's face, with room for its stacked marks, as the root page has it.
  word: { minWidth: 72, fontSize: TYPE.title3.fontSize, lineHeight: 40, ...arabicTextStyle('quran') },
  meaning: { flex: 1, fontSize: TYPE.footnote.fontSize, lineHeight: 19 },
  root: { fontSize: TYPE.footnote.fontSize },
  relations: { gap: SPACING.xs, marginTop: SPACING.sm },
  heading: { fontSize: TYPE.footnote.fontSize, fontWeight: '600' },
  line: { paddingVertical: SPACING.xs, paddingHorizontal: SPACING.sm, borderRadius: RADIUS.sm },
  lineText: { fontSize: TYPE.footnote.fontSize, lineHeight: 22 },
  credit: { fontSize: TYPE.caption.fontSize, textDecorationLine: 'underline' },
  body: { fontSize: TYPE.footnote.fontSize, lineHeight: 19 },
  button: {
    alignSelf: 'flex-start',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.full,
  },
  buttonLabel: { fontSize: TYPE.footnote.fontSize, fontWeight: '600' },
  dim: { opacity: 0.6 },
});
