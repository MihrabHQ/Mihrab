/**
 * Where a `mihrab://` link lands.
 *
 * Widgets were the only sender, and notifications are the second — see
 * `notificationRoute`, and #27, where every tapped reminder left you
 * wherever you happened to be. Before this existed a widget tap opened the
 * app on whatever screen it was last on, which is fine for a prayer table —
 * the answer is on the widget already — and useless for the ones whose whole
 * promise is a destination: Continue Reading means page 3 of Al-Baqarah, and
 * a streak card means the Log.
 *
 * Declared rather than hand-rolled: React Navigation's own linking config
 * knows how to build the nested state for "the Quran surah screen, pushed on
 * top of the Quran tab", which a manual `navigate()` from a URL listener has
 * to reconstruct by hand and gets wrong on a cold start.
 *
 * The scheme is app-private. Nothing outside the app is expected to send one,
 * and nothing a link can ask for is destructive — the worst a forged
 * `mihrab://` does is change which tab is showing.
 */
import { isDesktop } from '../responsive/breakpoints';
import {
  getPathFromState as defaultGetPathFromState,
  getStateFromPath as defaultGetStateFromPath,
  type LinkingOptions,
} from '@react-navigation/native';
import { WEB_BASE_PATH } from '../config/webApp';
import { cardSubjectFromPath, cardSubjectToPath } from '../daily/cardPath';
import type { CardSubject } from '../daily/types';
import notifee, { EventType } from '../native/Alerts';
import { Linking, Platform } from 'react-native';

import { notificationRoute } from '../notifications/notificationRoute';
import type { RootStackParamList } from './types';

export const MIHRAB_SCHEME = 'mihrab://';

/** The month's prayer times, opened on the sheet that is shared and printed. */
export const MONTH_SHARE_LINK = `${MIHRAB_SCHEME}month?share=1`;

/** A link's boolean: present and `1` is true, anything else is not. */
function flag(value: string): boolean {
  return value === '1';
}

/** Only a positive integer is a surah, a page or an ayah. */
function positiveInt(value: string): number | undefined {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : undefined;
}

/**
 * A tapped notification, turned into a link — all three ways a tap arrives.
 *
 * Overriding `getInitialURL` and `subscribe` REPLACES React Navigation's
 * own, so both have to keep doing what the defaults did (`Linking`) as
 * well as the new thing. Getting that wrong breaks every widget on the
 * home screen, which is the more used half of this file.
 *
 * The three cases are genuinely three:
 *
 *   • app running       — notifee's foreground PRESS event;
 *   • app in the background — the same event, once the press brings it
 *     forward;
 *   • app not running   — `getInitialNotification`, and this is the case
 *     that is usually forgotten and is the ordinary one for a reminder
 *     that arrives hours after the app was last opened.
 */
/**
 * A settings page opened by a link has Settings under it.
 *
 * React Navigation builds a link's state from the path alone, so
 * mihrab://downloads on a cold start — the "download stopped"
 * notification, tapped hours later — produced a stack of one: the page,
 * with nothing to go back to. Its back control then did nothing and
 * Android's back left the app. Every `Settings…` page is pushed over the
 * Settings index, which is pushed over Today, so those two are put under
 * it, and back lands where it would have had the page been reached by
 * hand.
 *
 * ONLY for the link the app was launched with. A link that arrives while
 * the app is running is pushed onto the stack the reader already has, and
 * back returns them there; a two-route state would instead be turned into
 * a RESET by React Navigation, throwing away whatever they had open.
 */
/**
 * …and every other page opened by a link has its tab under it.
 *
 * The same stack of one, met in the muṣḥaf: the khatmah reminder or a
 * widget tapped with the app closed opened the reader with nothing under
 * it, so its header had no back arrow at all (the arrow is drawn only
 * when there is somewhere to go back to) and Android's back closed the
 * app. A reader belongs to the Qur'an tab, the day's pages to Today, and
 * pairing and backups to Settings, where they are reached by hand.
 */
const TAB_UNDER: Readonly<Record<string, string>> = {
  QuranSurah: 'QuranTab',
  QuranListen: 'QuranTab',
  Hifz: 'QuranTab',
  QuranTajweed: 'QuranTab',
  MonthTimes: 'TodayTab',
  ShareMonth: 'TodayTab',
  Compass: 'TodayTab',
  Fasting: 'LogTab',
  HadithReader: 'HadithTab',
  HadithList: 'HadithTab',
  LibraryBook: 'HadithTab',
  CardEditor: 'QuranTab',
  // Settings is opened from Today's cog.
  Settings: 'TodayTab',
  Find: 'TodayTab',
  Backup: 'TodayTab',
};

/** Pages of Settings: opened by hand, they are pushed over its index. */
export function isUnderSettings(name: string): boolean {
  return name === 'Backup' || (name.startsWith('Settings') && name !== 'Settings');
}

export function tabUnder(name: string): string | null {
  if (isUnderSettings(name)) return 'TodayTab';
  return TAB_UNDER[name] ?? null;
}

export function withSettingsUnder<S extends { routes: Array<{ name: string }> }>(
  state: S | undefined,
): S | undefined {
  if (!state || state.routes.length !== 1) return state;
  const only = state.routes[0];
  if (!only) return state;
  const tab = tabUnder(only.name);
  if (!tab) return state;
  const home = { name: 'Home', state: { index: 0, routes: [{ name: tab }] } };
  const routes = isUnderSettings(only.name) ? [home, { name: 'Settings' }, only] : [home, only];
  return { ...state, index: routes.length - 1, routes } as unknown as S;
}

/**
 * mihrab://khatmah — the sheet that starts a plan, over the Qur'an tab; with
 * a plan running, the tab, where its card is. (A khatmah reminder does NOT
 * land here: see `notificationRoute`.)
 */
export function withKhatmahAlias(path: string): string {
  return path.replace(/^(\/?)khatmah\/?(?=$|[?#])[^#]*/, '$1quran?khatmah=start');
}

/**
 * Paths from before the Dhikr tab, still sent: the Tasbih widget's
 * mihrab://tasbih, and the adhkār reminders' mihrab://duas/<category>.
 * Both are pages of Dhikr now.
 */
export function withDhikrAliases(path: string): string {
  return path.replace(/^(\/?)(tasbih|duas)(?=$|[/?#])/, '$1dhikr/$2');
}

/**
 * The navigation's link listener while it is subscribed — for a press the
 * background handler receives.
 *
 * A notification tapped while the app is in the background (alive, not
 * closed) is reported to `onBackgroundEvent`, not to the foreground
 * listener below, so its destination was never read: the app came to the
 * front where it was. That handler runs in the same runtime as the app
 * then, and hands the press here (`routePressedInBackground`). With the app
 * closed nothing is subscribed and this does nothing; the launch reads the
 * press itself (`getInitialURL`).
 */
let pressListener: ((url: string) => void) | null = null;

export async function routePressedInBackground(
  notification: Parameters<typeof notificationRoute>[0],
): Promise<void> {
  if (!pressListener) return;
  const url = await notificationRoute(notification);
  if (url && pressListener) pressListener(url);
}

/** Set while the launch link has not yet been turned into a state. */
let launchLinkPending = false;

/**
 * Mihrab Web is served under a path of its own (`WEB_BASE_PATH`),
 * and on the web the address bar IS the link: without this the app read
 * `/<base>/` as a route it did not know, and wrote `/quran` over it —
 * a reload then asked the server for a page that is not there. Empty, and
 * so a no-op, in every app build.
 */
function withoutBase(path: string): string {
  if (!WEB_BASE_PATH || !path.startsWith(WEB_BASE_PATH)) return path;
  const rest = path.slice(WEB_BASE_PATH.length);
  return rest.startsWith('/') ? rest : `/${rest}`;
}

/**
 * What the app was opened with. In this order: the first waits for the window
 * where there is none yet, and the notification is read from that window.
 */
async function readLaunchLink(): Promise<string | null> {
  const url = await Linking.getInitialURL();
  if (url) return url;
  const initial = await notifee.getInitialNotification();
  return initial ? await notificationRoute(initial.notification) : null;
}

/** The launch link, on its way to being a state. */
function handOver(url: string | null): string | null {
  launchLinkPending = url != null;
  return url;
}

let launchAsk: { promise: Promise<string | null>; answer?: string | null } | null = null;

/**
 * Ask now, as the bundle starts, for the container that mounts a moment later.
 * Once: a notification is handed over once, and a later window asks for itself.
 */
export function askLaunchLink(): void {
  const ask: NonNullable<typeof launchAsk> = { promise: readLaunchLink() };
  launchAsk = ask;
  ask.promise.then(
    url => {
      ask.answer = url;
    },
    () => {
      ask.answer = null;
    },
  );
}

export const linking: LinkingOptions<RootStackParamList> = {
  prefixes: [MIHRAB_SCHEME],
  ...(WEB_BASE_PATH
    ? {
        getPathFromState: (state, options) =>
          `${WEB_BASE_PATH}${defaultGetPathFromState(state, options)}`,
      }
    : null),
  getStateFromPath(rawPath, options) {
    const path = withKhatmahAlias(withDhikrAliases(withoutBase(rawPath)));
    const state = defaultGetStateFromPath(path, options);
    if (!launchLinkPending) return state;
    launchLinkPending = false;
    return withSettingsUnder(state);
  },
  getInitialURL() {
    const asked = launchAsk;
    launchAsk = null;
    if (!asked) return readLaunchLink().then(handOver);
    // Answered already: said at once, so the container draws its screens in
    // its first render rather than nothing, and then its screens.
    return asked.answer !== undefined ? handOver(asked.answer) : asked.promise.then(handOver);
  },
  subscribe(listener) {
    // The container is up. What it did not ask for (a restart that goes back
    // to where the reader was) is not a later window's link.
    launchAsk = null;
    const link = Linking.addEventListener('url', ({ url }) => listener(url));
    pressListener = listener;
    const press = notifee.onForegroundEvent(({ type, detail }) => {
      if (type !== EventType.PRESS) return;
      void notificationRoute(detail.notification).then(url => {
        if (url) listener(url);
      });
    });
    return () => {
      link.remove();
      press();
      if (pressListener === listener) pressListener = null;
    };
  },
  config: {
    /**
     * In a browser a page can be reloaded or opened at /read/2 directly; with
     * nothing under the reader it would have no way back. Native deep links
     * keep their own stack.
     */
    ...(Platform.OS === 'web' ? { initialRouteName: 'Home' as const } : {}),
    screens: {
      Home: {
        screens: {
          TodayTab: 'today',
          QuranTab: 'quran',
          HadithTab: 'hadith',
          /**
           * mihrab://dhikr — the counter; mihrab://dhikr/duas — the dua
           * index; mihrab://dhikr/duas/evening — that category, opened
           * (#39). The older mihrab://tasbih and mihrab://duas/… are
           * rewritten to these (`withDhikrAliases`).
           *
           * The names are checked by the screens rather than here: a
           * `parse` that cannot say "not a category" has to invent a
           * value, and the honest answer to an unknown name is the
           * index, which is what the screen does with one.
           */
          DhikrTab: 'dhikr/:view?/:category?',
          LogTab: 'log',
        },
      },
      /** mihrab://settings — the Settings index, over Today. */
      Settings: 'settings',
      Find: 'find',
      /** mihrab://hadith/read/<id> — one hadith. */
      HadithReader: 'hadith/read/:id',
      /**
       * mihrab://read/2?initialPage=3&scrollToAyah=5
       *
       * The query keys are the ROUTE PARAM names, spelled exactly as in
       * `parse` below — React Navigation matches on those, so a link
       * written with a friendlier `?ayah=5` parses to nothing at all and
       * opens the surah at the top with no error anywhere. This comment
       * said `?page=3&ayah=5` for a long time and cost an afternoon.
       *
       * `initialPage` drives the mushaf, `scrollToAyah` the translation reader, and the
       * screen already decides between them from what it is given — which is
       * why the widget sends whichever the user last had open rather than
       * this table trying to pick.
       *
       * `playFromAyah` is neither: it says begin reciting here, and it is
       * sent alongside whichever of the two positions the reader needs
       * (issue #25). A link without it opens silently, as every link did
       * before it existed.
       *
       * `tafsirAyah` opens that āyah's sheet on the Tafsir tab, over either
       * reader — the ayah of the day's notification sends it (#154).
       *
       * `sessionKhatmah=1` says the link IS the khatmah's door — the
       * widget's reading card and the khatmah reminder both offer the
       * plan's own page, and the reader has to know that to draw the
       * plan's done-marks and to keep the reading marker out of it (see
       * `quran/readingSession`). Without it those two doors would land on
       * the same page as the home card and behave differently.
       */
      QuranSurah: {
        path: 'read/:surahNumber',
        parse: {
          surahNumber: positiveInt as (v: string) => number,
          initialPage: positiveInt as (v: string) => number,
          scrollToAyah: positiveInt as (v: string) => number,
          tafsirAyah: positiveInt as (v: string) => number,
          playFromAyah: positiveInt as (v: string) => number,
          sessionKhatmah: flag as (v: string) => boolean,
        },
      },
      /**
       * mihrab://sync
       *
       * Pairing is the one settings destination worth reaching directly:
       * it is what a "sync could not finish" notice would link to, and it
       * is the screen someone is sent to when they are standing next to
       * the other device with its code on screen.
       */
      /** mihrab://hifz — the Hifz page (#121); the hifz reminder lands here. */
      Hifz: 'hifz',
      /** mihrab://tilawah — the listening page; the Tilawah widget's card opens it. */
      QuranListen: 'tilawah',
      SettingsDevices: 'sync',
      /**
       * mihrab://downloads — Settings → Downloads.
       *
       * Where a download that stopped is picked up again (#55), and so
       * where the "download stopped" notification lands.
       */
      SettingsDownloads: 'downloads',
      /** mihrab://widgets — Settings → Widgets (Android). */
      SettingsWidgets: 'widgets',
      QuranTajweed: 'tajweed',
      /**
       * mihrab://month — the month's table; mihrab://month?share=1 — the
       * same screen already on its shareable sheet (`MONTH_SHARE_LINK`),
       * with the share buttons under it. The sheet is the app's one
       * thing worth handing to someone without the app, so it gets a
       * door of its own rather than a toggle behind the table.
       */
      MonthTimes: {
        path: 'month',
        parse: { share: flag as (v: string) => boolean },
      },
      /** mihrab://help — Settings → About → Help Mihrab. */
      SettingsHelpMihrab: 'help',
      /**
       * Absent on a Mac, where `RootNavigator` does not register the
       * screen. A path that maps to a route the navigator has never
       * heard of is not a no-op — React Navigation warns and the link
       * dies somewhere unhelpful — so the map has to agree with the
       * navigator about what exists.
       */
      ...(isDesktop ? {} : { Compass: 'qibla' as const }),
      Fasting: 'fasting',
      /**
       * mihrab://card/2-255, /card/2-255-257, /card/h:5351 — the card editor
       * on those ayat or that hadith (`cardSubjectToPath`).
       */
      CardEditor: {
        path: 'card/:subject',
        parse: { subject: cardSubjectFromPath },
        stringify: { subject: (v: unknown) => cardSubjectToPath(v as CardSubject) },
      },
      /** Dev builds only (src/dev/cardSpike): mihrab://dev/card-spike. */
      ...(__DEV__
        ? {
            DevCardSpike: 'dev/card-spike',
            DevCardPreview: 'dev/card-preview',
            DevVideoSpike: 'dev/video-spike',
            DevFitSweep: 'dev/fit-sweep',
          }
        : {}),
    },
    // Asserted, not inferred: `Home` holds the tab navigator, and its
    // param type (`undefined`, navigation/types.ts) does not say so. React
    // Navigation's types (7.22 on) refuse nested `screens` under a route
    // typed without them; the map itself is what `linking.test.ts` checks.
  } as LinkingOptions<RootStackParamList>['config'],
};
