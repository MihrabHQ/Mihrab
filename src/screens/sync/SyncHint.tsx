// hover-ok: a list-row style pressable, matching the cards it sits among.
import { useCallback, useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import AsyncStorage from '../../storage/appStorage';
import { useAppPalette } from '../../hooks/useAppPalette';
import { useConst } from '../../hooks/useConst';
import { useReduceMotion } from '../../hooks/useReduceMotion';
import { useSheetSides } from '../../responsive/sheetSides';
import { usePlaybackStatus } from '../../quran/audio/playback';
import { SPACING } from '../../theme/tokens';
import type { RootStackParamList } from '../../navigation/types';
import { hasFolderPicker } from '../../sync/folderAccess';
import { syncIsReady } from '../../sync/runSync';
import { noticeStyles } from '../home/PermissionBanners';
import { hasSecureRandom } from '../../sync/secureRandom';
import { CloseIcon } from '../../theme/icons';

/**
 * "Your record can live on more than one device" — said once, where it is
 * relevant, and then never again.
 *
 * ── WHY IT IS HERE AND NOT ONLY IN SETTINGS ───────────────────────────
 *
 * Sync is the kind of feature nobody goes looking for, because the problem
 * it solves — reading on the phone and losing your place on the tablet —
 * does not feel like something an app could fix. It has to be mentioned at
 * the moment the user is looking at the data that would travel. That is the
 * Quran index and the Log, and nowhere else: a pointer on every screen
 * would be an advertisement.
 *
 * ── AND WHY IT DISAPPEARS BY ITSELF ───────────────────────────────────
 *
 * Three ways out, and the user only has to take one of them:
 *
 *   1. They set sync up. The hint is gone because it is answered.
 *   2. They dismiss it. Permanently, per screen, no "are you sure".
 *   3. This build cannot do sync at all — no folder module, or no secure
 *      randomness for an identity. Then it never appears, because pointing
 *      someone at a screen that cannot help them is worse than silence.
 *
 * "Set up" means a folder AND a paired device, which is the honest test:
 * either one alone syncs nothing, so the hint is still telling the truth
 * and still has somewhere useful to send them.
 *
 * ── IT RE-CHECKS ON FOCUS ─────────────────────────────────────────────
 *
 * The obvious path is Log → hint → Sync screen → set it up → back. If this
 * only read its state on mount, the user would return to the very hint they
 * had just acted on, which reads as the app not having noticed.
 */

/** How long the page is on show before the question comes down over it. */
const SETTLED_MS = 900;

/** Taken up during this run of the app: not asked again until the next. */
const takenUp = new Set<SyncHintPlace>();

/** Which screens the user has waved away. Small, plaintext, device-local. */
const DISMISSED_KEY = 'mihrab.syncHint.dismissed.v1';

export type SyncHintPlace = 'quran' | 'log';

async function dismissedPlaces(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(DISMISSED_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed)
      ? parsed.filter((v): v is string => typeof v === 'string')
      : [];
  } catch {
    return [];
  }
}

/**
 * Whether the hint has anything useful to say on `place`.
 *
 * Exported so a test can ask the question without a renderer, and so the
 * rule lives in one place rather than being re-derived by each caller.
 */
export async function shouldShowSyncHint(
  place: SyncHintPlace,
): Promise<boolean> {
  if (!hasSecureRandom() || !hasFolderPicker()) return false;
  if ((await dismissedPlaces()).includes(place)) return false;
  // The hint and the header button are two halves of one question, so it is
  // asked in one place — see `syncIsReady`.
  return !(await syncIsReady());
}

export async function dismissSyncHint(place: SyncHintPlace): Promise<void> {
  try {
    const places = await dismissedPlaces();
    if (places.includes(place)) return;
    await AsyncStorage.setItem(DISMISSED_KEY, JSON.stringify([...places, place]));
  } catch {
    // Lost on the next launch, which shows the hint once more. Annoying;
    // not worth failing the tap over.
  }
}

/** For tests, and for a future "show me the tips again". */
export async function resetSyncHints(): Promise<void> {
  try {
    await AsyncStorage.removeItem(DISMISSED_KEY);
  } catch {
    // Nothing to undo.
  }
}

type Props = {
  place: SyncHintPlace;
  /** Whether there is anything here yet that would travel. Until then it is not asked. */
  when: boolean;
};

/**
 * ASKED AS TODAY ASKS (Ramadan's question, Eid's): a card that comes down
 * over the top of the page, a line with its answer beside it. It was a card
 * of the page's own, three lines of it between the reader and the surahs for
 * as long as it stood. Touched, it says the rest; ✕ is the last of it.
 */
export function SyncHint({ place, when }: Props) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const insets = useSafeAreaInsets();
  const sides = useSheetSides();
  const reduceMotion = useReduceMotion();
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [visible, setVisible] = useState(false);
  const [open, setOpen] = useState(false);
  // The player's own card stands in the same place, and what is playing
  // comes before a question. (Asked here, not by the page: the page would be
  // drawn again with every ayah.)
  const listening = usePlaybackStatus().active != null;
  const down = useConst(() => new Animated.Value(0));

  useFocusEffect(
    useCallback(() => {
      if (!when) return undefined;
      let alive = true;
      let timer: ReturnType<typeof setTimeout> | null = null;
      void shouldShowSyncHint(place).then(show => {
        if (!alive) return;
        if (!show || takenUp.has(place)) {
          setVisible(false);
          return;
        }
        // Once the page has been seen, not with it.
        timer = setTimeout(() => {
          if (alive) setVisible(true);
        }, SETTLED_MS);
      });
      return () => {
        alive = false;
        if (timer) clearTimeout(timer);
      };
    }, [place, when]),
  );
  useEffect(() => {
    if (!visible) {
      down.setValue(0);
      return undefined;
    }
    const move = Animated.timing(down, {
      toValue: 1,
      duration: reduceMotion ? 0 : 260,
      useNativeDriver: true,
    });
    move.start();
    return () => move.stop();
  }, [visible, down, reduceMotion]);

  if (!visible || !when || listening) return null;

  const title = t(`sync.hint.${place}Title`);
  const setUp = () => {
    // Taken up is not waved away: left half set up, it is asked again, but
    // not on the way back from the page it led to.
    takenUp.add(place);
    setVisible(false);
    navigation.navigate('SettingsDevices');
  };
  const onDismiss = () => {
    // Hidden first, saved after. The tap should feel instant, and a failed
    // write costs one more sighting rather than a card that will not go away.
    setVisible(false);
    void dismissSyncHint(place);
  };

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.over,
        {
          top: insets.top + SPACING.xs,
          left: SPACING.md + sides.left, // rtl-safe: physical edges
          right: SPACING.md + sides.right, // rtl-safe: physical edges
          opacity: down,
          transform: [{ translateY: down.interpolate({ inputRange: [0, 1], outputRange: [-72, 0] }) }],
        },
      ]}>
      <View
        accessibilityLiveRegion="polite"
        style={[
          noticeStyles.banner,
          noticeStyles.card,
          styles.card,
          { backgroundColor: palette.card, borderColor: palette.border, shadowColor: palette.text },
        ]}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={title}
          testID={`sync-hint-${place}`}
          onPress={() => setOpen(o => !o)}
          style={noticeStyles.grow}>
          <Text style={[noticeStyles.text, noticeStyles.textFloating, { color: palette.text }]} numberOfLines={open ? undefined : 2}>
            {title}
          </Text>
          {open ? (
            <Text style={[noticeStyles.text, noticeStyles.textFloating, { color: palette.muted }]}>
              {t(`sync.hint.${place}Body`)}
            </Text>
          ) : null}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('log.setUpSync', 'Set up sync')}
          accessibilityHint={t('sync.hint.openHint')}
          testID={`sync-hint-set-up-${place}`}
          hitSlop={8}
          onPress={setUp}>
          <Text style={[noticeStyles.action, { color: palette.accent }]}>{t('log.setUpSync', 'Set up sync')}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('sync.hint.dismiss')}
          testID={`sync-hint-dismiss-${place}`}
          onPress={onDismiss}
          hitSlop={10}>
          <CloseIcon size={15} color={palette.muted} />
        </Pressable>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  over: { position: 'absolute', zIndex: 30, elevation: 30 },
  card: { width: '100%', maxWidth: 520, alignSelf: 'center' },
});
