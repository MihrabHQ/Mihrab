/**
 * The small notice a log is answered with: "✓ Help me to remember You", no
 * wider than the start of what it has to say, with an arrow at its foot. A
 * press opens it DOWNWARDS into the dua, or the reward, whole.
 *
 * It stands under the card over the page (TopActivity), which mounts it, so a
 * recitation or a download keeps its place and this comes below it. Closed
 * it goes by itself after a few seconds. Opened it stays: a dua is read at
 * the reader's own pace, and closing it is a press or a flick up.
 *
 * What it says and in what order is `moments.ts`; which of several is
 * `momentStore.ts`.
 */
import { memo, useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { sourceInArabic } from '../duas/duaSourceAr';
import { duaSourceLink, hadithLink } from '../duas/duaSource';
import { sourceParts } from '../duas/duaSourceParts';
import { findDua } from '../duas/duas';
import { useAppPalette } from '../hooks/useAppPalette';
import { useEnterExit } from '../hooks/useEnterExit';
import { useReadingText } from '../hooks/useReadingText';
import { useReduceMotion } from '../hooks/useReduceMotion';
import { foreignText, ownSideAlign } from '../i18n/foreignText';
import { keyUnder } from '../i18n/textKey';
import { useLayoutRtl } from '../i18n/useLayoutRtl';
import type { RootStackParamList } from '../navigation/types';
import { useWindowSize } from '../responsive/windowSize';
import { cardEdgeStyle } from '../theme/chrome';
import { CheckIcon, ChevronIcon, CloseIcon } from '../theme/icons';
import { DURATION, EASING_BEZIERS } from '../theme/motion';
import { READING_BASE_DUA } from '../theme/readingText';
import { CARD_SHADOW, RADIUS, SPACING } from '../theme/tokens';
import { TYPE, typeStyle } from '../theme/typography';
import type { Card, Logged } from './moments';
import { MOMENT_MS, MOMENT_READER_MS, closeMoment, companionOf, openMoment, turnMoment, useShownMoment } from './momentStore';
import { REWARDS, type RewardId } from './rewards';

/** As wide as the start of what it says, and never more. */
const PILL_MAX = 232;
const NATIVE = Platform.OS !== 'web';

type T = TFunction<'translation', undefined>;

function nameOf(what: Logged, t: T): string {
  switch (what) {
    case 'sunnah':
      return t('sunnah.short');
    case 'duha':
      return t('sunnah.duha');
    case 'witr':
      return t('sunnah.witr');
    case 'qiyam':
      return t('sunnah.qiyam');
    case 'congregation':
      return t('moments.congregation');
    case 'fast':
      return t('moments.fast');
    default:
      return t(keyUnder('prayer', what));
  }
}

/** The line of a closed notice: a dua by its name, a reward by its first words. */
function startOf(card: Card, t: T): string {
  if (card.kind === 'reward') return t(keyUnder('moments.reward', card.id as RewardId));
  const dua = findDua(card.id);
  return dua ? t(`duas.${dua.id}.title`, { defaultValue: dua.titleEn }) : '';
}

/** The one last said aloud: every copy on the screens hears of it, and one says it. */
let told: number | undefined;

function MomentNoticeImpl({ readerOn }: { readerOn: boolean }) {
  const now = useShownMoment();
  const { drawn: shown, leaving, t: here } = useEnterExit(now);
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const reduceMotion = useReduceMotion();
  const { height } = useWindowSize();
  const key = shown?.key;
  const open = shown?.open ?? false;
  const lead = shown?.cards[shown.at];
  const says = !shown || !lead ? '' : shown.moment.complete && shown.at === 0 ? t('moments.complete') : startOf(lead, t);
  const named = shown?.moment.logged.map(w => nameOf(w, t)).join(' · ') ?? '';

  // It goes by itself while it is closed.
  useEffect(() => {
    if (key == null || open || leaving) return undefined;
    const timer = setTimeout(() => closeMoment(key), readerOn ? MOMENT_READER_MS : MOMENT_MS);
    return () => clearTimeout(timer);
  }, [key, open, leaving, readerOn]);

  // Said, for a reader who will not see it come.
  useEffect(() => {
    if (key == null || told === key) return;
    told = key;
    if (readerOn) AccessibilityInfo.announceForAccessibility(`${named}. ${says}`);
  }, [key, readerOn, named, says]);

  const [enter] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (key == null || reduceMotion) return;
    enter.setValue(0);
    Animated.timing(enter, {
      toValue: 1,
      duration: DURATION.quick,
      easing: Easing.bezier(...EASING_BEZIERS.decelerated),
      useNativeDriver: NATIVE,
    }).start();
  }, [key, open, reduceMotion, enter]);

  const flick = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dy) > 8 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderRelease: (_e, g) => (g.dy < 0 ? closeMoment() : openMoment()),
      }),
    [],
  );

  if (!shown || !lead) return null;
  const reward = shown.moment.tone === 'reward';
  const beside = companionOf(shown);
  const move = {
    opacity: Animated.multiply(enter, here),
    transform: [{ translateY: Animated.multiply(enter, here).interpolate({ inputRange: [0, 1], outputRange: [-10, 0] }) }],
  };

  if (!open) {
    return (
      <Animated.View {...flick.panHandlers} pointerEvents={leaving ? 'none' : 'auto'} style={[styles.pillWrap, move]}>
        <Pressable
          testID="moment-pill"
          accessibilityRole="button"
          accessibilityState={{ expanded: false }}
          accessibilityLabel={`${named}. ${says}`}
          accessibilityHint={t('moments.open')}
          onPress={openMoment}
          hitSlop={{ top: 4, bottom: 10, left: 12, right: 12 }} // rtl-safe: the same on both sides
          style={({ pressed }) => [
            styles.pill,
            { backgroundColor: palette.card },
            cardEdgeStyle(palette),
            CARD_SHADOW,
            pressed && styles.pressed,
          ]}>
          <View style={styles.pillLine}>
            {shown.moment.tone === 'quiet' ? null : (
              <View style={styles.tick}>
                <CheckIcon size={14} color={palette.accentSolid} />
              </View>
            )}
            <Text style={[styles.pillText, { color: reward ? palette.accentSolid : palette.text }]} numberOfLines={1} maxFontSizeMultiplier={1.4}>
              {says}
            </Text>
          </View>
          <ChevronIcon size={12} color={palette.muted} to="down" />
        </Pressable>
      </Animated.View>
    );
  }

  return (
    <Animated.View pointerEvents={leaving ? 'none' : 'auto'} style={[styles.cardWrap, move]}>
      <View style={[styles.lifted, { backgroundColor: palette.card }, CARD_SHADOW]} testID="moment-card">
        <View style={[styles.card, { backgroundColor: palette.card }, cardEdgeStyle(palette)]}>
          <View {...flick.panHandlers} style={styles.head}>
            <Text style={[typeStyle('label'), styles.named, { color: palette.muted }]} numberOfLines={2}>
              {named}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
              onPress={() => closeMoment()}
              hitSlop={12}
              style={({ pressed }) => pressed && styles.pressed}>
              <CloseIcon size={16} color={palette.muted} />
            </Pressable>
          </View>
          <ScrollView
            style={{ maxHeight: Math.round(height * 0.52) }}
            contentContainerStyle={styles.body}
            showsVerticalScrollIndicator={false}>
            {shown.moment.complete && shown.at === 0 ? (
              <Text style={[typeStyle('headline'), { color: palette.accentSolid }]}>{t('moments.complete')}</Text>
            ) : null}
            <CardText card={lead} />
            {beside ? <CardText card={beside} /> : null}
            {shown.tip && shown.at === 0 ? (
              <Text style={[typeStyle('footnote'), { color: palette.muted }]}>{t('moments.holdTip')}</Text>
            ) : null}
          </ScrollView>
          {shown.cards.length > (beside ? 2 : 1) ? (
            <Pressable
              accessibilityRole="button"
              onPress={turnMoment}
              style={({ pressed }) => [styles.another, { borderTopColor: palette.border }, pressed && { backgroundColor: palette.controlBg }]}>
              <Text style={[typeStyle('footnote'), { color: palette.accentSolid }]}>{t('moments.another')}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </Animated.View>
  );
}

export const MomentNotice = memo(MomentNoticeImpl);

/** One dua, or one reward, whole: the Arabic, how it is said, what it means, where it is from. */
function CardText({ card }: { card: Card }) {
  const { t, i18n } = useTranslation();
  const { palette } = useAppPalette();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const reading = useReadingText();
  const rtl = useLayoutRtl();
  const inArabic = i18n.language.startsWith('ar');
  const latin = foreignText('en', i18n.language);
  const arabicText = reading.style(READING_BASE_DUA);
  const reward = card.kind === 'reward';
  const dua = reward ? undefined : findDua(card.id);
  if (!reward && !dua) return null;

  const arabic = dua ? dua.arabic : REWARDS[card.id as RewardId].arabic;
  const meaning = dua
    ? t(`duas.${dua.id}.translation`, { defaultValue: dua.translation })
    : t(keyUnder('moments.reward', card.id as RewardId));
  const { from, note } = sourceParts(dua ? dua.source : REWARDS[card.id as RewardId].source);

  // The hadith it is from, or the ayah: pressed, it opens there, and the card
  // leaves with the page it was read on (`leaveMoment`).
  const link = dua ? duaSourceLink(dua) : hadithLink(REWARDS[card.id as RewardId].hadith, REWARDS[card.id as RewardId].source);
  const openSource = () => {
    if (link?.kind === 'ayah') navigation.navigate('QuranSurah', { surahNumber: link.verse.surah, scrollToAyah: link.verse.from });
    else if (link) navigation.navigate('HadithReader', { id: link.id, cited: link.cited || undefined });
  };
  const sourceLine = (
    <Text style={[typeStyle('caption'), styles.sourceText, { color: link ? palette.accentSolid : palette.muted }]}>
      {inArabic ? sourceInArabic(from) : `${latin.open}${from}${latin.close}`}
      {note && !inArabic ? ` · ${latin.open}${note}${latin.close}` : ''}
    </Text>
  );

  return (
    <View style={[styles.text, reward && styles.reward, reward && { backgroundColor: palette.accentBg }]}>
      <Text style={[typeStyle('footnote'), styles.strong, { color: reward ? palette.accentSolid : palette.text }]}>
        {dua ? t(`duas.${dua.id}.title`, { defaultValue: dua.titleEn }) : t('four' in REWARDS[card.id as RewardId] ? 'moments.rewardFour' : 'moments.rewardTitle')}
        {dua?.repeat && dua.repeat > 1 ? `  ×${dua.repeat}` : ''}
      </Text>
      <Text
        style={[
          styles.arabic,
          // A step under the Duas page: this is a notice, not the page.
          { fontSize: arabicText.fontSize * 0.86, lineHeight: (arabicText.lineHeight ?? arabicText.fontSize * 2) * 0.86, paddingBottom: arabicText.fontSize / 4 },
          { color: palette.text, textAlign: ownSideAlign(true, rtl) },
        ]}>
        {arabic}
      </Text>
      {dua && !inArabic ? (
        <Text style={[typeStyle('footnote'), styles.say, latin.style, { color: palette.muted }]}>
          {latin.open}
          {dua.transliteration}
          {latin.close}
        </Text>
      ) : null}
      {inArabic ? null : <Text style={[typeStyle('callout'), { color: palette.text }]}>{meaning}</Text>}
      {link ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={t('duas.openSource', { source: from })}
          hitSlop={12}
          onPress={openSource}
          style={({ pressed }) => [styles.source, pressed && styles.pressed]}
          testID="moment-source">
          {sourceLine}
          <ChevronIcon size={10} color={palette.accentSolid} />
        </Pressable>
      ) : (
        sourceLine
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  pillWrap: { marginTop: SPACING.xs, alignItems: 'center' },
  pill: {
    maxWidth: PILL_MAX,
    alignItems: 'center',
    borderRadius: RADIUS.lg,
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.xs + 2,
    paddingBottom: 2,
  },
  // No wider than the pill: a browser lets a centred row grow past it.
  pillLine: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs, maxWidth: '100%' },
  tick: { flexShrink: 0 },
  source: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs, alignSelf: 'flex-start' },
  sourceText: { flexShrink: 1 },
  pillText: { fontSize: TYPE.footnote.fontSize, fontWeight: '500', flexShrink: 1, minWidth: 0 },
  pressed: { opacity: 0.55 },
  cardWrap: { marginTop: SPACING.xs, width: '100%', maxWidth: 480, paddingHorizontal: SPACING.sm },
  lifted: { borderRadius: RADIUS.lg },
  card: { borderRadius: RADIUS.lg, overflow: 'hidden' },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.xs,
  },
  named: { flex: 1 },
  body: { paddingHorizontal: SPACING.lg, paddingBottom: SPACING.md, gap: SPACING.md },
  text: { gap: SPACING.xs },
  reward: { borderRadius: RADIUS.md, padding: SPACING.md },
  strong: { fontWeight: '600' },
  arabic: { writingDirection: 'rtl' },
  say: { fontStyle: 'italic' },
  another: { minHeight: 40, alignItems: 'center', justifyContent: 'center', borderTopWidth: StyleSheet.hairlineWidth },
});
