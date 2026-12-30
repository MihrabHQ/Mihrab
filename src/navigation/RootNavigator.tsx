import { useSplit } from '../responsive/wideLayout';
import { useNavigation, useTheme } from '@react-navigation/native';
import { IS_WEB_APP } from '../config/webApp';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MainTabs } from './MainTabs';
// Every screen but the tabs is `getComponent`, required at its first
// open: a `component` prop reads the import, and the stack is rendered
// from the first frame, so every screen's module graph — the compass, the
// surah list, the backup page — loaded at every launch for a screen
// nobody had opened (docs/first-frame-plan.md).
import { useVerticalBarInsets } from '../native/VerticalBar';
import { TopActivity } from './TopActivity';
import { spacedRoot } from '../quran/wordStudy/labels';
import { usePrayerSettings } from '../context/PrayerSettingsContext';
import { arabicI18n, arabicUiOver, useArabicUiAsked } from '../i18n/ArabicUiScope';
import { isDesktop } from '../responsive/breakpoints';
import { trailingBackOptions } from './trailingBackOptions';
import { SETTINGS_STACK_PAGES } from '../screens/settings/subpages';
import type { RootStackParamList } from './types';
import { desktopSize, IS_MAC_CATALYST } from '../responsive/desktop';
import { useBookPanePadding } from '../native/FoldPosture';
import { useWindowSize } from '../responsive/windowSize';
import { HoldWhileHidden } from './HoldWhileHidden';

const Stack = createNativeStackNavigator<RootStackParamList>();

const isIOS = Platform.OS === 'ios';

/** The wrapper the playback bar and the screen share. */
const SCREEN = { flex: 1 } as const;


// Home header controls now live in ../navigation/HomeHeaderControls so the
// HomeScreen can render the same row as content on Mac Catalyst, where the
// transparent navigation bar sits in the window's title-bar drag region and
// clicks on header buttons were intermittently swallowed as window drags.

/**
 * Auto-routes to Onboarding on first run when `onboardingComplete` is
 * still false — task #60. Uses a one-shot ref so the auto-route fires
 * exactly once per app launch and doesn't fight the user if they pop back.
 */
function useOnboardingAutoRoute() {
  const { settings, hydrated } = usePrayerSettings('onboardingComplete');
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const firedRef = useRef(false);

  useEffect(() => {
    if (firedRef.current) return;
    if (!hydrated) return;
    if (settings.onboardingComplete) return;
    firedRef.current = true;
    navigation.navigate('Onboarding');
  }, [hydrated, navigation, settings.onboardingComplete]);
}

function TabsRoot() {
  // The onboarding auto-route effect lives on the landing route so it has a
  // navigation prop without pulling a one-shot effect into
  // AppNavigationRoot's tree. The landing route is the tab navigator now.
  useOnboardingAutoRoute();
  return (
    <HoldWhileHidden>
      <MainTabs />
    </HoldWhileHidden>
  );
}

export function RootNavigator() {
  const { t, i18n } = useTranslation();
  // A Qur'an page's title is drawn here, outside the page: in Arabic when
  // those pages are (`i18n/ArabicUiScope.tsx`).
  const quranArabic = arabicUiOver(useArabicUiAsked('quran'), i18n.language);
  // The Arabic instance is made once and never replaced: asked for inside
  // the memo, which is the list the compiler keeps to.
  const quranT = useMemo(() => (quranArabic ? arabicI18n().t : t), [quranArabic, t]);
  const theme = useTheme();
  // Bottom safe-area inset. RN 0.83 draws edge-to-edge on Android (targetSdk 36
  // can't opt out), so without this the screen content renders *under* the
  // system navigation bar — most visible with 3-button navigation, where the
  // taller bar hides bottom buttons (Tasbih controls, Month "Share image") and
  // list footers. Applied globally via the native-stack contentStyle so every
  // screen's content clears the nav bar (scroll viewports shorten, fixed bottom
  // bars push up). No colour seam because theme.colors.background === palette.bg.
  const insets = useSafeAreaInsets();
  // RTL-aware title rendering — task #142.
  //
  // iOS native-stack `headerLargeTitle` is a UIKit `UINavigationBar` large
  // title. It does NOT do Unicode bidi reshaping of Arabic/Urdu/Hebrew text
  // — letters render in visual L-to-R order, producing the bug the user
  // reported: "أوقات الصلاة" → "ةلصلا تاقوأ" (letters reversed AND not
  // joined). `writingDirection: 'rtl'` on the style does NOT fix this; the
  // bug is below the RN style layer.
  //
  // The robust fix is to disable `headerLargeTitle` for RTL locales and use
  // the regular (compact) navigation bar instead. The compact title goes
  // through a different UIKit code path that DOES shape Arabic correctly,
  // matching what the user sees on the small header chip in screenshot 3.
  const isRtlLocale = ['ar', 'ur', 'he', 'fa'].includes(
    (i18n.language || '').slice(0, 2),
  );
  const titleWritingDirection: 'rtl' | 'ltr' = isRtlLocale ? 'rtl' : 'ltr';
  /**
   * For pushed pages that run to the bottom edge and pad their own end
   * (src/navigation/pageBottom.ts). The default `contentStyle` below
   * reserves the bottom safe area and paints it the page colour — a band
   * that a scrolling page slid under. Kept as the default only for the
   * muṣḥaf reader and onboarding, which lay out against it.
   */
  const edgeToEdge = { backgroundColor: theme.colors.background, paddingBottom: 0 };
  // iPhone Duo: pushed pages and onboarding keep clear of the vertical bar's
  // column; the tabs ("Home") and the muṣḥaf reader lay out around it
  // themselves (MainTabs, MushafPhoneReader).
  const columnPad = useVerticalBarInsets();
  // A foldable half open as a book: pushed pages keep to one page of it,
  // off the crease (`FoldPosture.ts`). The muṣḥaf lays out across both.
  const bookPad = useBookPanePadding(useWindowSize().width);
  const split = useSplit();
  return (
    <Stack.Navigator
      /**
       * The same card the tabs carry (what is playing, what is downloading),
       * on the pushed screens too: settings pages, the month table. It knows
       * the route it is on, and leaves out what that page says itself.
       */
      screenLayout={({ route, children }) => (
        <View
          style={[
            SCREEN,
            // The muṣḥaf reader keeps clear of it itself: its page stays
            // centred, with the larger side inset on both sides, and its
            // colour runs under the column (MushafPhoneReader `sideInset`).
            columnPad && route.name !== 'Home' && route.name !== 'QuranSurah'
              ? [columnPad, { backgroundColor: theme.colors.background }]
              : null,
            bookPad && route.name !== 'Home' && route.name !== 'QuranSurah'
              ? [bookPad, { backgroundColor: theme.colors.background }]
              : null,
          ]}>
          {children}
          {/* After the page, so it lies over it — and so a scroll view stays
              the first thing in the screen, which is how iOS finds the one
              its large title follows. */}
          <TopActivity underTransparentHeader={isIOS} />
        </View>
      )}
      screenOptions={({ navigation }) => ({
        /**
         * Every pushed page with a native header: in a right-to-left app
         * on iOS the back chevron sits on the right, where the settings
         * pages and the Duas bar have it (see trailingBackOptions). The
         * muṣḥaf reader opts out below and keeps its own header.
         */
        ...trailingBackOptions(navigation, isRtlLocale),
        // Large title only on iOS AND only for LTR locales — RTL locales fall
        // back to the compact title to avoid the Arabic-letters-reversed bug.
        headerLargeTitle: isIOS && !isRtlLocale,
        headerLargeTitleShadowVisible: false,
        headerShadowVisible: false,
        headerBlurEffect: theme.dark ? 'dark' : 'light',
        headerTransparent: isIOS,
        /**
         * Centred on both platforms, not just on iOS.
         *
         * This is one of the few places the app took a platform default
         * without deciding anything: native-stack centres a title on iOS
         * and left-aligns it on Android, so the same subpage — Notifications,
         * Attributions, Daily reminders — read as two different designs
         * depending on the phone it was opened on. Every other piece of
         * chrome here is chosen rather than inherited; this one is now too.
         *
         * Only the pushed subpages. The tabs keep their own alignment
         * (see MainTabs), where the title sits beside a large-title layout
         * that is a different shape altogether.
         */
        // Held as a book, a centred title sits on the crease: in a left-to-
        // right language it moves left, over the page the content keeps to.
        // (The header offers no right alignment for the other direction.)
        headerTitleAlign: bookPad?.paddingRight != null ? 'left' : 'center', // rtl-safe: the book's first page is on the left
        /**
         * The chevron alone, never the previous screen's title. Pushed from
         * the tabs, that title is the root route's name — "Home" — which
         * is not a word anywhere else in the app, and the settings pages
         * and the Duas category bar (TabBackButton) draw a bare chevron.
         * iOS only in effect; Android's toolbar has no back title.
         */
        headerBackButtonDisplayMode: 'minimal',
        headerStyle: { backgroundColor: isIOS ? 'transparent' : theme.colors.background },
        headerLargeStyle: { backgroundColor: 'transparent' },
        // Keep content above the system navigation bar (edge-to-edge bottom inset).
        contentStyle: { paddingBottom: insets.bottom, backgroundColor: theme.colors.background },
        // writingDirection is a valid RN TextStyle prop (needed for the RTL
        // title fix) but react-navigation types the title style as a narrower
        // Pick<TextStyle, …> that omits it; cast past the type to keep the
        // runtime behavior.
        // `fontSize` on Catalyst only: UIKit sizes the navigation bar for a
        // tablet held at arm's length, and Catalyst then scales the whole
        // canvas down ~23% for the Mac. The compounded result is a 13pt
        // title on a desktop display. See responsive/desktop.ts.
        headerTitleStyle: {
          color: theme.colors.text,
          writingDirection: titleWritingDirection,
          ...(IS_MAC_CATALYST ? { fontSize: desktopSize(17) } : null),
        } as any,
        headerLargeTitleStyle: {
          color: theme.colors.text,
          writingDirection: titleWritingDirection,
          ...(IS_MAC_CATALYST ? { fontSize: desktopSize(34) } : null),
        } as any,
        // Default portrait everywhere; the Quran mushaf-fullscreen mode
        // overrides this to 'all' via navigation.setOptions so the user
        // can rotate the phone for landscape reading. The activity's
        // android:screenOrientation is now 'unspecified' so this option
        // takes effect.
        orientation: 'portrait',
      })}>
      {/* The five tabs are the app. Everything below is
          pushed ON TOP of them: sub-pages, readers and one-off flows. */}
      <Stack.Screen
        name="Home"
        component={TabsRoot}
        options={{
          headerShown: false,
          // The stack's default `contentStyle` reserves the bottom safe
          // area for PUSHED pages, which have nothing else down there.
          // The tabs do: the tab bar reserves that inset itself, so
          // inheriting it as well left the bar floating a safe-area's
          // worth above the bottom edge with a band of dead background
          // beneath it (visible on iPad, where the inset is 20pt).
          contentStyle: { backgroundColor: theme.colors.background },
        }}
      />
      {/* Subpages: inherit screenOptions defaults (transparent header on
          iOS for the blur effect, opaque on Android via headerStyle), only
          override `headerLargeTitle: false` to keep the compact navbar
          look. The previously-stacked `headerBackground` view + per-screen
          `headerTransparent: false` was creating a double-offset / extra
          gap below the title bar (#91). */}
      <Stack.Screen
        name="MonthTimes"
        getComponent={() => (require('../screens/MonthTimesScreen') as typeof import('../screens/MonthTimesScreen')).MonthTimesScreen}
        options={{ title: t('nav.month'), headerLargeTitle: false, contentStyle: edgeToEdge }}
      />
      <Stack.Screen
        name="CardEditor"
        getComponent={() => (require('../daily/card/CardEditorScreen') as typeof import('../daily/card/CardEditorScreen')).CardEditorScreen}
        options={{ title: t('dailyCard.editorTitle'), headerLargeTitle: false }}
      />
      {__DEV__ ? (
        <Stack.Screen
          name="DevCardSpike"
          getComponent={() => (require('../dev/cardSpike/CardSpikeScreen') as typeof import('../dev/cardSpike/CardSpikeScreen')).CardSpikeScreen}
          options={{ title: 'Card spike', headerLargeTitle: false }}
        />
      ) : null}
      {__DEV__ ? (
        <Stack.Screen
          name="DevCardPreview"
          getComponent={() => (require('../dev/cardSpike/CardPreviewScreen') as typeof import('../dev/cardSpike/CardPreviewScreen')).CardPreviewScreen}
          options={{ title: 'Card preview', headerLargeTitle: false }}
        />
      ) : null}
      {__DEV__ ? (
        <Stack.Screen
          name="DevVideoSpike"
          getComponent={() => (require('../dev/videoSpike/VideoSpikeScreen') as typeof import('../dev/videoSpike/VideoSpikeScreen')).VideoSpikeScreen}
          options={{ title: 'Video spike', headerLargeTitle: false }}
        />
      ) : null}
      {__DEV__ ? (
        <Stack.Screen
          name="DevFitSweep"
          getComponent={() => (require('../dev/CardFitSweep') as typeof import('../dev/CardFitSweep')).CardFitSweep}
          options={{ title: 'Fit sweep', headerLargeTitle: false }}
        />
      ) : null}
      <Stack.Screen
        name="ShareMonth"
        getComponent={() => (require('../screens/ShareMonthScreen') as typeof import('../screens/ShareMonthScreen')).ShareMonthScreen}
        options={{ title: t('nav.shareMonth'), headerLargeTitle: false, contentStyle: edgeToEdge }}
      />
      {/* Not on a Mac. There is no magnetometer in one, so the dial has
          nothing to point with — it would sit at a fixed heading and look
          broken, which is worse than the feature being absent. The HERO
          CHIP still shows the bearing there: that number is trigonometry
          on two coordinates, not a sensor reading.

          Unregistering rather than rendering a "not supported" screen so
          that `navigate('Compass')` cannot half-work, and so the `qibla`
          deep link 404s honestly instead of opening a dead room. */}
      {isDesktop ? null : (
        <Stack.Screen
          name="Compass"
          getComponent={() => (require('../screens/CompassScreen') as typeof import('../screens/CompassScreen')).CompassScreen}
          options={{ title: t('nav.compass'), headerLargeTitle: false, contentStyle: edgeToEdge }}
        />
      )}
      <Stack.Screen
        name="QuranSurah"
        getComponent={() => (require('../screens/QuranSurahScreen') as typeof import('../screens/QuranSurahScreen')).QuranSurahScreen}
        options={{
          title: '',
          headerLargeTitle: false,
          // The muṣḥaf keeps its back arrow on the left, with the riwayah
          // beside it — its own headerLeft/headerRight, set by the screen.
          headerBackVisible: undefined,
          headerLeft: undefined,
          headerRight: undefined,
        }}
      />
      <Stack.Screen
        name="QuranListen"
        getComponent={() => (require('../screens/quran/TilawahScreen') as typeof import('../screens/quran/TilawahScreen')).TilawahScreen}
        options={() => ({
          title: quranT('quran.listenTitle', 'Tilawah'),
          headerLargeTitle: false,
          // The list runs to the bottom edge and pads itself (see
          // TilawahScreen `listBottom`): the default reserve was a band of
          // page colour across the bottom of the screen that rows
          // scrolled under and vanished behind.
          contentStyle: edgeToEdge,
        })}
      />
      <Stack.Screen
        name="HifzTest"
        getComponent={() => (require('../screens/quran/HifzTestScreen') as typeof import('../screens/quran/HifzTestScreen')).HifzTestScreen}
        options={() => ({
          title: quranT('recite.testMe', 'Test me'),
          headerLargeTitle: false,
          contentStyle: edgeToEdge,
        })}
      />
      <Stack.Screen
        name="Hifz"
        getComponent={() => (require('../screens/quran/HifzScreen') as typeof import('../screens/quran/HifzScreen')).HifzScreen}
        options={() => ({
          title: quranT('hifz.title', 'Hifz'),
          headerLargeTitle: false,
          contentStyle: edgeToEdge,
        })}
      />
      <Stack.Screen
        name="QuranRoot"
        getComponent={() => (require('../screens/quran/QuranRootScreen') as typeof import('../screens/quran/QuranRootScreen')).QuranRootScreen}
        options={({ route }) => ({
          // The root itself, spaced (ر ح م): there is no better name for it.
          title: spacedRoot(route.params.root),
          headerLargeTitle: false,
          // The list pads its own end (QuranRootScreen `bottom`).
          contentStyle: edgeToEdge,
        })}
      />
      <Stack.Screen
        name="QuranTajweed"
        getComponent={() => (require('../quran/tajweed/TajweedGuideScreen') as typeof import('../quran/tajweed/TajweedGuideScreen')).TajweedGuideScreen}
        options={() => ({
          title: quranT('tajweed.guideTitle', 'Reading the colours'),
          headerLargeTitle: false,
          // Pads its own end (TajweedGuideScreen); the stack's reserve
          // was a band across the bottom the cards slid under.
          contentStyle: edgeToEdge,
        })}
      />
      {/* A modal, not a pushed card, and no gesture.

          It used to be an ordinary push with a header, so the back arrow
          and the swipe both dropped the user out mid-flow onto a Home
          that may be nothing but a full-screen location wall. Leaving
          should be a decision — Skip, Not now, or Start — not a gesture.
          Android's hardware back is intercepted inside the flow, where it
          steps back one screen. See docs/design/onboarding-remake.md §6.5.

          `fullScreenModal`, not `modal`: on iOS the latter is a page
          sheet, which leaves a sliver of Home showing above the flow and
          insets the whole thing under a card edge. First launch should
          not have a half-built Home peeking over its shoulder. */}
      <Stack.Screen
        name="Onboarding"
        getComponent={() => (require('../screens/OnboardingScreen') as typeof import('../screens/OnboardingScreen')).OnboardingScreen}
        options={{
          title: '',
          headerShown: false,
          headerLargeTitle: false,
          presentation: 'fullScreenModal',
          gestureEnabled: false,
          // iOS asks a page presented over the whole window for the status
          // bar's ink, and not the app's <StatusBar> (MihrabRootViewController).
          ...(Platform.OS === 'ios' ? { statusBarStyle: theme.dark ? ('light' as const) : ('dark' as const) } : null),
        }}
      />
      {/* No Backup on Mihrab Web: see AboutCard. */}
      {IS_WEB_APP ? null : (
        <Stack.Screen
          name="Backup"
          getComponent={() => (require('../screens/BackupScreen') as typeof import('../screens/BackupScreen')).BackupScreen}
          options={{ title: t('nav.backup'), headerLargeTitle: false, contentStyle: edgeToEdge }}
        />
      )}
      {/* The sunnah calendar, the day-before reminder and the full history —
          reference material, reached from the Log's fasting card rather
          than owning a destination of its own. */}
      <Stack.Screen
        name="Fasting"
        getComponent={() => (require('../screens/FastingScreen') as typeof import('../screens/FastingScreen')).FastingScreen}
        options={{ title: t('nav.fasting'), headerLargeTitle: false, contentStyle: edgeToEdge }}
      />

      {/* One hadith, and a list of them (a topic, a set, a book): pushed
          over the Hadith tab, in their own pinned bar like the settings
          pages, so the native header is off. */}
      <Stack.Screen
        name="HadithReader"
        getComponent={() => (require('../screens/hadith/HadithReaderScreen') as typeof import('../screens/hadith/HadithReaderScreen')).HadithReaderScreen}
        options={{ title: t('nav.hadith'), headerShown: false, contentStyle: { backgroundColor: theme.colors.background, paddingBottom: 0 } }}
      />
      <Stack.Screen
        name="HadithList"
        getComponent={() => (require('../screens/hadith/HadithListScreen') as typeof import('../screens/hadith/HadithListScreen')).HadithListScreen}
        options={{ title: t('nav.hadith'), headerShown: false, contentStyle: { backgroundColor: theme.colors.background, paddingBottom: 0 } }}
      />
      <Stack.Screen
        name="LibraryBook"
        getComponent={() => (require('../screens/hadith/LibraryBookScreen') as typeof import('../screens/hadith/LibraryBookScreen')).LibraryBookScreen}
        // A book is read with the phone held either way: a printed page is wider across the long side, and a
        // long line of text is easier there. 'default' as the muṣḥaf has it: the phone's own rotation lock is
        // kept. Leaving the book, the app is upright again.
        options={{ title: t('nav.hadith'), headerShown: false, orientation: 'default', contentStyle: { backgroundColor: theme.colors.background, paddingBottom: 0 } }}
      />
      {/* Every feature and a search over the app, in its own bar: its field is the bar. */}
      <Stack.Screen
        name="Find"
        getComponent={() => (require('../screens/find/FindScreen') as typeof import('../screens/find/FindScreen')).FindScreen}
        options={{
          title: t('find.title'),
          headerShown: false,
          contentStyle: { backgroundColor: theme.colors.background, paddingBottom: 0 },
        }}
      />
      {/* The Settings index, pushed from Today's cog. Drawn in SettingsPage's
          own bar, like the sections below. */}
      <Stack.Screen
        name="Settings"
        getComponent={() => (require('../screens/SettingsScreen') as typeof import('../screens/SettingsScreen')).SettingsScreen}
        options={{
          title: t('nav.settings'),
          headerShown: false,
          contentStyle: { backgroundColor: theme.colors.background, paddingBottom: 0 },
        }}
      />
      {/* The settings subpages.
       *
       * Native header is hidden: SettingsPage draws the same pinned bar as
       * the Duas category view (opaque `palette.bg`, TabBackButton, bold
       * title) so the bar is the page colour rather than Material/UIKit
       * chrome that drifts from it. Swipe-back still works on the stack.
       *
       * `paddingBottom: 0` — the stack's default reserves `insets.bottom`
       * and paints it as a dead stripe behind the gesture handle / under
       * the three-button bar. Duas (a tab) never gets that stripe because
       * the Home route overrides contentStyle the same way; SettingsPage
       * owns the bottom reserve itself and publishes the page colour to
       * SystemNavigationScrim so three-button nav matches Verdant. */}
      {SETTINGS_STACK_PAGES.map(page => (
        <Stack.Screen
          key={page.route}
          name={page.route}
          getComponent={page.getComponent}
          options={
            page.nativeHeader
              ? {
                  title: t(page.titleKey),
                  headerLargeTitle: false,
                  headerBackTitle: t(page.backTitleKey),
                  contentStyle: edgeToEdge,
                }
              : {
                  title: t(page.titleKey),
                  headerShown: false,
                  // From section to section only the page beside the index changes.
                  animation: split.on ? 'none' : 'default',
                  headerBackTitle: t(page.backTitleKey),
                  contentStyle: {
                    backgroundColor: theme.colors.background,
                    paddingBottom: 0,
                  },
                }
          }
        />
      ))}
    </Stack.Navigator>
  );
}
