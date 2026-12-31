/**
 * The hadith of a dua, on its card: why it is said, and what is promised for
 * it. HadeethEnc's entries, in the reader's hadith language (English where it
 * has no other), with who reported it and its grade in the source's words.
 *
 * Which hadith is a dua's is in `duaEntries.json`, each pair read before it
 * was written there; `scripts/hadith/check-dua-entries.ts` holds them to the packs.
 * A dua with none there has no such button: its source line is still the way
 * to the hadith it is quoted from.
 */
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { hadithLangIsRtl, hencPackKey, packLangs, WHOLE_PACK } from '../../hadith/catalog';
import { loadItem, type HadithItem } from '../../hadith/library';
import { usePacksReadyKey, usePacksScanned, usePackStatuses } from '../../hadith/packs';
import { summarisePacks, useAppLang, type PackSummary } from '../../hadith/useHadith';
import { useAppPalette } from '../../hooks/useAppPalette';
import { useReadingText } from '../../hooks/useReadingText';
import { foreignText } from '../../i18n/foreignText';
import { PackGate } from './PackGate';
import { ChevronIcon } from '../../theme/icons';
import { READING_BASE } from '../../theme/readingText';
import { RADIUS, SPACING } from '../../theme/tokens';
import { TYPE } from '../../theme/typography';
import DUA_ENTRIES from '../../duas/duaEntries.json';

/** The hadith entries of a dua, the one that says most of it first. */
export const duaEntries = (id: string): readonly string[] => (DUA_ENTRIES as Record<string, string[]>)[id] ?? [];

/** The download the hadith are read from, or null: they are here, or not looked for yet. */
export function useDuaHadithMissing(): PackSummary | null {
  const lang = useAppLang();
  const statuses = usePackStatuses();
  const scanned = usePacksScanned();
  const packs = summarisePacks(packLangs(lang).map(l => hencPackKey(WHOLE_PACK, l)), statuses);
  return scanned && packs.missing.length > 0 ? packs : null;
}

/** What stands in their place until they are fetched. */
export function DuaHadithGate({ packs }: { packs: PackSummary }) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  return (
    <View style={[styles.box, { backgroundColor: palette.controlBg }]} testID="dua-hadith-gate">
      <PackGate packs={packs} body={t('duas.needsHadith')} />
    </View>
  );
}

/** Shown on every dua, a hadith is its first lines until it is tapped: some are the length of a page. */
const BRIEF_LINES = 5;

type Props = { ids: readonly string[]; brief?: boolean; onOpen?: (id: string) => void };

export function DuaHadith({ ids, brief = false, onOpen }: Props) {
  const [whole, setWhole] = useState(false);
  const { t, i18n } = useTranslation();
  const { palette } = useAppPalette();
  const readingText = useReadingText();
  const lang = useAppLang();
  const here = usePacksReadyKey();
  const [items, setItems] = useState<HadithItem[]>([]);
  useEffect(() => {
    let live = true;
    void Promise.all(ids.map(id => loadItem(`h:${id}`, lang))).then(found => {
      if (live) setItems(found.flatMap(x => x ?? []));
    });
    return () => {
      live = false;
    };
  }, [ids, lang, here]);
  const texts = useMemo(
    () =>
      items.map(item => ({
        item,
        words: item.text ?? item.arabic,
        side: foreignText(!item.text || hadithLangIsRtl(item.textLang) ? 'ar' : 'en', i18n.language),
      })),
    [items, i18n.language],
  );
  return (
    <>
      {texts.map(({ item, words, side }) => (
        <View key={item.id} style={[styles.box, styles.hadith, { backgroundColor: palette.controlBg }]} testID={`dua-hadith-${item.id}`}>
          <Text
            numberOfLines={brief && !whole ? BRIEF_LINES : undefined}
            onPress={brief ? () => setWhole(w => !w) : undefined}
            style={[readingText.style(READING_BASE), side.style, { color: palette.text }]}
          >
            {side.open}
            {words}
            {side.close}
          </Text>
          <Text style={[styles.cite, side.style, { color: palette.muted }]}>
            {side.open}
            {[item.attribution, item.grade].filter(Boolean).join(' · ')}
            {side.close}
          </Text>
          {onOpen ? (
            <Pressable
              accessibilityRole="link"
              onPress={() => onOpen(item.id)}
              hitSlop={10}
              style={({ pressed }) => [styles.open, { opacity: pressed ? 0.6 : 1 }]}
              testID={`dua-hadith-open-${item.id}`}
            >
              <Text style={[styles.openText, { color: palette.accentSolid }]}>{t('hadith.explanation')}</Text>
              <ChevronIcon size={11} color={palette.accentSolid} />
            </Pressable>
          ) : null}
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: RADIUS.md },
  hadith: { padding: SPACING.md, gap: SPACING.sm },
  cite: { fontSize: TYPE.label.fontSize },
  open: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs },
  openText: { fontSize: TYPE.label.fontSize, fontWeight: '500' },
});
