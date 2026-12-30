/**
 * Find in Mihrab: one field over everything the app has, and — until
 * something is typed — the list of what it can do.
 *
 * The app's features live behind five tabs, a cog, two ⋯ sheets and an
 * ayah's panel, and many were met only by whoever happened on the right
 * one. Here each has a line and opens at a tap.
 *
 * What is found is `findIndex.ts`; nothing is sent or kept.
 */
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputInstance } from 'react-native';
import { StackActions, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Group } from '../../components/ui';
import { ROW_PADDING } from '../../components/ui/Group';
import { useAppPalette } from '../../hooks/useAppPalette';
import { afterInteractions } from '../../utils/afterInteractions';
import { useKeyboardInset } from '../../hooks/useKeyboardInset';
import { ownSideAlign } from '../../i18n/foreignText';
import { useLayoutRtl } from '../../i18n/useLayoutRtl';
import { TabBackButton } from '../../navigation/TabBackButton';
import { useSystemNavigationReserve } from '../../navigation/tabBarInset';
import type { RootStackParamList } from '../../navigation/types';
import { dailyAyahCardSubject } from '../../daily/entry';
import { getQuranState } from '../../quran/quranState';
import { resolveRiwayah } from '../../quran/riwayat';
import { isDesktop } from '../../responsive/breakpoints';
import { CenteredColumn } from '../../responsive/CenteredColumn';
import { inputChromeStyle } from '../../theme/chrome';
import { ChevronIcon, CloseIcon, SearchIcon } from '../../theme/icons';
import { RADIUS, SPACING } from '../../theme/tokens';
import { TYPE, typeStyle } from '../../theme/typography';
import { buildFindIndex, FIND_FEATURES, FIND_SECTIONS, findIn, loadFindWords, searchSoon, type FindEntry, type FindFeature, type FindTarget } from './findIndex';

const ARABIC = /[\u0600-\u06FF]/;

function FindRow({ title, sub, Icon, onPress, testID }: { title: string; sub?: string; Icon?: FindFeature['Icon']; onPress: () => void; testID: string }) {
  const { palette } = useAppPalette();
  const rtl = useLayoutRtl();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={sub ? `${title}. ${sub}` : title}
      testID={testID}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: palette.controlBg }]}>
      {Icon ? (
        <View style={styles.icon}>
          <Icon size={22} color={String(palette.accentSolid)} />
        </View>
      ) : null}
      <View style={styles.rowText}>
        <Text style={[typeStyle('headline'), { color: palette.text, textAlign: ownSideAlign(ARABIC.test(title), rtl) }]}>{title}</Text>
        {sub ? <Text style={[typeStyle('footnote'), { color: palette.muted }]}>{sub}</Text> : null}
      </View>
      <ChevronIcon size={16} color={palette.muted} />
    </Pressable>
  );
}

export function FindScreen() {
  const { t, i18n } = useTranslation();
  const { palette } = useAppPalette();
  const insets = useSafeAreaInsets();
  const bottom = useSystemNavigationReserve();
  const keyboard = useKeyboardInset();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const field = useRef<TextInputInstance>(null);
  const [query, setQuery] = useState('');
  const asked = useDeferredValue(query.trim());
  // In the page's language at the first letter; in all of them once that is
  // made, in the background from when the page stands (`searchSoon`).
  const asking = asked !== '';
  const own = useMemo(() => (asking ? buildFindIndex(key => t(key), i18n.language) : []), [t, i18n.language, asking]);
  const [everywhere, setEverywhere] = useState<{ language: string; index: FindEntry[] } | null>(null);
  useEffect(() => {
    let work: { cancel: () => void } | null = null;
    const language = i18n.language;
    const later = afterInteractions(() => {
      const index = buildFindIndex(key => t(key), language, loadFindWords());
      work = searchSoon(index, () => setEverywhere({ language, index }));
    });
    return () => {
      later.cancel();
      work?.cancel();
    };
  }, [t, i18n.language]);
  const index = everywhere?.language === i18n.language ? everywhere.index : own;
  const hits = useMemo(() => findIn(index, asked), [index, asked]);

  const open = (to: FindTarget) => {
    if ('card' in to) {
      navigation.navigate('CardEditor', { subject: dailyAyahCardSubject(resolveRiwayah(getQuranState().prefs.riwayah)) });
      return;
    }
    if ('tab' in to) navigation.dispatch(StackActions.popTo('Home', { screen: to.tab, params: to.params }));
    else navigation.dispatch(StackActions.push(to.screen, to.params));
  };

  return (
    <View style={[styles.root, { backgroundColor: palette.bg }]}>
      {/* Each column's own View: on a wide page the style given to
          CenteredColumn is its wrapper's, not that of what is in it. */}
      <CenteredColumn style={[styles.head, { paddingTop: insets.top + SPACING.md }]}>
        <View style={styles.bar}>
        <TabBackButton
          onPress={() => (navigation.canGoBack() ? navigation.goBack() : navigation.replace('Home'))}
          label={t('common.back', 'Back')}
        />
        <View style={[styles.field, inputChromeStyle(palette), { backgroundColor: palette.card }]}>
          <SearchIcon size={18} color={palette.mutedSolid} />
          <TextInput
            ref={field}
            testID="find-field"
            // The list is the page: on a phone the keyboard waits for a tap on the field. At a desk, type at once.
            autoFocus={isDesktop || Platform.OS === 'web'}
            value={query}
            onChangeText={setQuery}
            placeholder={t('find.placeholder')}
            placeholderTextColor={palette.muted}
            accessibilityLabel={t('find.placeholder')}
            autoCorrect={false}
            returnKeyType="search"
            onSubmitEditing={() => hits[0] && open(hits[0].to)}
            style={[styles.input, { color: palette.text }]}
          />
          {query ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common.clear')}
              hitSlop={12}
              onPress={() => {
                setQuery('');
                field.current?.focus();
              }}>
              <CloseIcon size={14} color={palette.muted} />
            </Pressable>
          ) : null}
        </View>
        </View>
      </CenteredColumn>
      <ScrollView
        // A new search from its top.
        key={asked ? 'found' : 'all'}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={[styles.content, { paddingBottom: SPACING.xl + Math.max(bottom, keyboard) }]}>
        <CenteredColumn>
          <View style={styles.column}>
          {asked ? (
            hits.length > 0 ? (
              <Group>
                {hits.map(h => (
                  <FindRow key={h.id} testID={`find-${h.id}`} title={h.title} sub={h.sub} Icon={h.Icon} onPress={() => open(h.to)} />
                ))}
              </Group>
            ) : !everywhere ? null : (
              <Text accessibilityLiveRegion="polite" style={[typeStyle('body'), styles.none, { color: palette.muted }]}>
                {t('find.none', { query: asked })}
              </Text>
            )
          ) : (
            FIND_SECTIONS.map(s => {
              const features = FIND_FEATURES.filter(f => f.section === s.id);
              return (
                <View key={s.id} style={styles.section}>
                  <Text accessibilityRole="header" style={[styles.heading, { color: palette.muted }]}>
                    {t(s.title)}
                  </Text>
                  <Group>
                    {features.map(f => (
                      <FindRow key={f.id} testID={`find-f:${f.id}`} title={t(f.title)} sub={t(f.blurb)} Icon={f.Icon} onPress={() => open(f.to)} />
                    ))}
                  </Group>
                </View>
              );
            })
          )}
          </View>
        </CenteredColumn>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  head: { paddingHorizontal: SPACING.lg, paddingBottom: SPACING.sm },
  bar: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  field: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, paddingHorizontal: SPACING.md, minHeight: 46, borderRadius: RADIUS.lg },
  input: { flex: 1, fontSize: TYPE.body.fontSize, paddingVertical: SPACING.sm },
  content: { paddingHorizontal: SPACING.lg, paddingTop: SPACING.sm },
  column: { gap: SPACING.xl },
  section: { gap: SPACING.sm },
  heading: { fontSize: TYPE.label.fontSize, marginStart: SPACING.xs },
  none: { textAlign: 'center', paddingVertical: SPACING.xxl },
  row: { ...ROW_PADDING, flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  icon: { width: 28, alignItems: 'center' },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
});
