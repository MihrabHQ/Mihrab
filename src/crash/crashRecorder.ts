/**
 * ── WHAT WENT WRONG, KEPT ON THE PHONE ────────────────────────────────
 *
 * The app sends nothing anywhere by itself, so a crash is only ever known
 * in the shape a store chooses to show it. Play Console, November 2026:
 * "JavascriptException", fourteen people, and no message — Google strips
 * it. A morning of trying to reproduce it found nothing, because there
 * was nothing to aim at.
 *
 * So the app keeps its own note. When a fatal JavaScript error passes
 * through React Native's exception handler, this writes down what it was —
 * the message, the stack, the component stack, where the person was and
 * what led up to it — on the device, and lets the crash carry on exactly
 * as it would have. Nothing is sent. The next launch offers to put the
 * note into an email to the project, in the person's own mail app, where
 * they read it before they send it (CrashReportOffer.tsx, crashReport.ts).
 *
 * ── WHERE IT HOOKS IN ─────────────────────────────────────────────────
 *
 * Two doors lead to a fatal error and both end in
 * `ExceptionsManager.handleException(error, true)`:
 *
 *  - anything thrown from a timer, an event handler or a native callback
 *    goes through `ErrorUtils`' global handler, which React Native sets to
 *    a function that calls it (Libraries/Core/setUpErrorHandling.js);
 *  - anything thrown while rendering, with no boundary to catch it, goes
 *    through the renderer's `onUncaughtError`, which calls it directly and
 *    never touches ErrorUtils (src/private/renderer/errorhandling).
 *
 * Both are covered: the method is replaced on the module's own object, and
 * the ErrorUtils handler is wrapped as well in case a later React Native
 * stops routing through that object. The same error seen at both doors is
 * written once. `__tests__/crashRecorder.test.ts` holds React Native to
 * this shape, so an upgrade that moves the door fails a test instead of
 * silently recording nothing.
 *
 * ── WHY ITS OWN STORE ─────────────────────────────────────────────────
 *
 * The process is about to die: the write has to be finished when this
 * function returns. MMKV's `set` is synchronous; AsyncStorage's is a
 * promise the process will not live to see settle. It is a store of its
 * own (`mihrab.crash`) and not the app's (`appStorage.ts`), because that
 * one is only believed after its move from AsyncStorage has been checked,
 * which is a question a crash handler has no business asking — and because
 * what is in here must never ride along in a backup or a sync.
 *
 * Where there is no MMKV (the browser, Windows, Linux) the write goes
 * through the app's storage — AsyncStorage there — and is best effort;
 * there the page usually survives the error anyway.
 *
 * ── NOTHING HERE MAY THROW ────────────────────────────────────────────
 *
 * It runs inside the exception handler. Every step is in a try, and a
 * failure to record is silence: the crash it was recording still happens.
 */
import AsyncStorage from '../storage/appStorage';
import { recentQuiet } from '../utils/quiet';

/** One fatal JavaScript error, as written at the moment it happened. */
export type JsCrash = {
  v: 1;
  /** Epoch ms. */
  at: number;
  /** How long this run of the JavaScript had been going. */
  uptimeMs: number;
  /** "2.40.0 (303)" — the build that crashed, which a later launch may not be. */
  version: string;
  name: string;
  message: string;
  stack: string;
  /** React's, for an error thrown while rendering. */
  componentStack: string;
  /** `cause`'s message, where the error has one. */
  cause: string;
  /** What the app said about itself last: screen, app state, settings. */
  context: Record<string, string>;
  /** The last things that happened, oldest first. */
  trail: string[];
};

type SyncStore = {
  getString(key: string): string | undefined;
  set(key: string, value: string): void;
  remove(key: string): boolean;
  clearAll?: () => void;
};

const STORE_ID = 'mihrab.crash';
export const JS_CRASH_KEY = '@mihrab/crash/js.v1';
/** The `at` of the newest crash already put in front of the person. */
export const OFFERED_KEY = '@mihrab/crash/offered.v1';

const MAX_TRAIL = 40;
const MAX_TRAIL_LINE = 240;
const MAX_QUIET = 12;
const MAX_MESSAGE = 2000;
const MAX_STACK = 8000;
const MAX_COMPONENT_STACK = 3000;
/** A crash this soon after the JavaScript started is a crash at launch. */
export const LAUNCH_CRASH_MS = 15_000;
/** A note older than this is about a build long gone. */
export const CRASH_KEEP_MS = 14 * 24 * 3_600_000;

let opened: SyncStore | null | undefined;
function store(): SyncStore | null {
  if (opened !== undefined) return opened;
  try {
    const { Platform } = require('react-native') as typeof import('react-native');
    if (Platform.OS === 'web') return (opened = null);
    const { createMMKV } = require('react-native-mmkv') as typeof import('react-native-mmkv');
    opened = createMMKV({ id: STORE_ID });
  } catch {
    opened = null;
  }
  return opened;
}

function clip(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)}\n… (${text.length - max} more characters)` : text;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/**
 * A number with three or more decimals is, in this app, almost always a
 * coordinate — and where somebody lives is the one thing a report must not
 * carry. Warnings and error messages are written by us and by libraries
 * for a developer's console, not for an email; so every such number is
 * taken out of anything free-form before it is kept.
 */
export function scrub(value: string): string {
  return value.replace(/-?\d{1,3}[.,]\d{3,}/g, '‹n›');
}

function describe(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value instanceof Error) return `${value.name}: ${value.message}`;
  if (value === undefined) return 'undefined';
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}

const context: Record<string, string> = {};
const trail: string[] = [];
let startedAt = Date.now();
let installed = false;
let lastRecorded: unknown;

/**
 * Something the app knows about itself that a report should carry — the
 * screen, the settings in brief. `null` forgets it. Callers pass only what
 * may be read by a stranger: no coordinates, no place names, nothing typed.
 */
export function setCrashContext(key: string, value: string | null): void {
  if (value == null) delete context[key];
  else context[key] = scrub(value).slice(0, 600);
}

/** One line for the trail: what just happened, in a few words. */
export function noteCrashTrail(line: string): void {
  try {
    const secs = ((Date.now() - startedAt) / 1000).toFixed(1);
    trail.push(`+${secs}s ${scrub(line).slice(0, MAX_TRAIL_LINE)}`);
    if (trail.length > MAX_TRAIL) trail.splice(0, trail.length - MAX_TRAIL);
  } catch {
    // A trail is a help, never a requirement.
  }
}

type AnyState = { index?: unknown; routes?: unknown };
type AnyRoute = { name?: unknown; params?: unknown; state?: unknown };

/** The innermost focused route of a navigation state, as "Name {a: 1}". */
export function routeLabel(state: unknown): string | null {
  let at = state as AnyState | undefined;
  let route: AnyRoute | undefined;
  for (let depth = 0; depth < 6 && at && Array.isArray(at.routes); depth++) {
    const routes = at.routes as AnyRoute[];
    const index = typeof at.index === 'number' ? at.index : routes.length - 1;
    route = routes[index];
    at = route?.state as AnyState | undefined;
  }
  if (!route || typeof route.name !== 'string') return null;
  const params: string[] = [];
  if (route.params && typeof route.params === 'object') {
    for (const [key, value] of Object.entries(route.params as Record<string, unknown>)) {
      // Numbers, flags and short identifiers say which page; anything
      // longer is somebody's words.
      if (typeof value === 'number' || typeof value === 'boolean') params.push(`${key}: ${value}`);
      else if (typeof value === 'string' && value.length <= 24) params.push(`${key}: ${value}`);
    }
  }
  return params.length ? `${route.name} {${params.slice(0, 6).join(', ')}}` : route.name;
}

/** Called with every navigation state: the screen goes in the context and the trail. */
export function noteCrashRoute(state: unknown): void {
  try {
    const label = routeLabel(state);
    if (!label || context.screen === scrub(label)) return;
    setCrashContext('screen', label);
    noteCrashTrail(`screen ${label}`);
  } catch {
    // As above.
  }
}

function installedVersion(): string {
  try {
    const { getInstalledAppVersionLabel } = require('../appVersion') as typeof import('../appVersion');
    return getInstalledAppVersionLabel();
  } catch {
    return '';
  }
}

/** What was caught and passed over before it (utils/quiet.ts): often the first half of the story. */
function quietTrail(now: number): string[] {
  return recentQuiet()
    .slice(-MAX_QUIET)
    .map(q => scrub(`quiet ${Math.max(0, Math.round((now - q.at) / 1000))}s before: ${q.where}: ${q.message}`).slice(0, MAX_TRAIL_LINE));
}

/** Build the note for `error`. Exported for the tests; never throws. */
export function crashFrom(error: unknown, now: number = Date.now()): JsCrash {
  const e = (error ?? {}) as { name?: unknown; message?: unknown; stack?: unknown; componentStack?: unknown; cause?: unknown };
  const message = error instanceof Error || typeof e.message === 'string' ? text(e.message) : describe(error);
  return {
    v: 1,
    at: now,
    uptimeMs: Math.max(0, now - startedAt),
    version: installedVersion(),
    name: text(e.name) || (error instanceof Error ? 'Error' : typeof error),
    message: clip(scrub(message), MAX_MESSAGE),
    // The stack opens with the message again, so it is scrubbed as well.
    stack: clip(scrub(text(e.stack)), MAX_STACK),
    componentStack: clip(scrub(text(e.componentStack)).trim(), MAX_COMPONENT_STACK),
    cause: e.cause == null ? '' : clip(scrub(describe(e.cause)), 400),
    context: { ...context },
    trail: [...trail, ...quietTrail(now)],
  };
}

function record(error: unknown): void {
  try {
    // The same error arrives at both doors; one note.
    if (error != null && error === lastRecorded) return;
    lastRecorded = error;
    const json = JSON.stringify(crashFrom(error));
    const fast = store();
    if (fast) fast.set(JS_CRASH_KEY, json);
    else void AsyncStorage.setItem(JS_CRASH_KEY, json).catch(() => undefined);
  } catch {
    // Silence: the crash being recorded still happens.
  }
}

type Handler = (error: unknown, isFatal: boolean) => void;

/**
 * Start keeping the note. Called once, early in index.js (install.ts). In a
 * development build a fatal error is a red screen the developer is already
 * reading, and an offer to email it at the next launch would be noise —
 * so there it does nothing unless `force` says otherwise (the tests).
 */
export function installCrashRecorder(force = false): void {
  if (installed) return;
  if (typeof __DEV__ !== 'undefined' && __DEV__ && !force) return;
  installed = true;
  startedAt = Date.now();
  try {
    const manager = (require('react-native/Libraries/Core/ExceptionsManager') as { default?: { handleException?: Handler } }).default;
    const original = manager?.handleException;
    if (manager && typeof original === 'function') {
      manager.handleException = (error, isFatal) => {
        if (isFatal) record(error);
        original(error, isFatal);
      };
    }
  } catch {
    // The ErrorUtils door below still stands.
  }
  try {
    const utils = (globalThis as { ErrorUtils?: { getGlobalHandler?: () => Handler; setGlobalHandler?: (h: Handler) => void } }).ErrorUtils;
    const previous = utils?.getGlobalHandler?.();
    if (utils?.setGlobalHandler && typeof previous === 'function') {
      utils.setGlobalHandler((error, isFatal) => {
        if (isFatal) record(error);
        previous(error, isFatal);
      });
    }
  } catch {
    // Nothing to wrap: nothing recorded from this door.
  }
  // The last warnings are usually the story of the crash.
  for (const level of ['warn', 'error'] as const) {
    try {
      const original = console[level];
      console[level] = (...args: unknown[]) => {
        noteCrashTrail(`${level}: ${args.map(describe).join(' ')}`);
        original.apply(console, args);
      };
    } catch {
      // The console stays as it was.
    }
  }
  try {
    const { AppState } = require('react-native') as typeof import('react-native');
    setCrashContext('appState', AppState.currentState ?? 'unknown');
    AppState.addEventListener('change', state => {
      setCrashContext('appState', state);
      noteCrashTrail(`app ${state}`);
    });
  } catch {
    // Then the report says nothing of it.
  }
}

function parse(raw: string | null | undefined): JsCrash | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as JsCrash;
    return value && value.v === 1 && typeof value.at === 'number' ? value : null;
  } catch {
    return null;
  }
}

/** The note of the last fatal JavaScript error, or null. */
export async function readJsCrash(): Promise<JsCrash | null> {
  try {
    const fast = store();
    return parse(fast ? fast.getString(JS_CRASH_KEY) : await AsyncStorage.getItem(JS_CRASH_KEY));
  } catch {
    return null;
  }
}

export async function clearJsCrash(): Promise<void> {
  try {
    const fast = store();
    if (fast) {
      fast.remove(JS_CRASH_KEY);
      // MMKV appends: a deleted value stays in the file until the file is
      // rewritten. With the note gone nothing else in this store matters
      // (the "offered" mark is about a note that no longer exists), so the
      // store is asked to empty itself as well. (Its bytes may outlast
      // that until MMKV next rewrites the file; nothing reads them.)
      fast.clearAll?.();
    } else {
      await AsyncStorage.removeItem(JS_CRASH_KEY);
    }
  } catch {
    // It expires by age.
  }
}

/** The `at` of the newest crash the person has already been shown, or 0. */
export async function readOfferedAt(): Promise<number> {
  try {
    const fast = store();
    const raw = fast ? fast.getString(OFFERED_KEY) : await AsyncStorage.getItem(OFFERED_KEY);
    const at = Number(raw);
    return Number.isFinite(at) ? at : 0;
  } catch {
    return 0;
  }
}

export async function writeOfferedAt(at: number): Promise<void> {
  try {
    const fast = store();
    if (fast) fast.set(OFFERED_KEY, String(at));
    else await AsyncStorage.setItem(OFFERED_KEY, String(at));
  } catch {
    // Then it is offered once more.
  }
}

/**
 * A crash AT LAUNCH that nobody has been told of yet — asked without
 * waiting, at the root's first render (App.tsx).
 *
 * The ordinary offer comes a few seconds into a launch. An app that dies
 * two seconds in, every time, would never reach it: the people with the
 * worst crash of all would be the only ones who could not report it. So
 * when the last run ended within `LAUNCH_CRASH_MS` of starting, the report
 * is offered before anything of the app is drawn — once: asking marks it
 * offered, so a second launch goes straight to the app.
 *
 * Synchronous or not at all: it stands in front of the first frame. Where
 * there is no MMKV the answer is null and the ordinary offer stands.
 */
export function takeLaunchCrash(now: number = Date.now()): JsCrash | null {
  try {
    const fast = store();
    if (!fast) return null;
    const crash = parse(fast.getString(JS_CRASH_KEY));
    if (!crash || crash.uptimeMs >= LAUNCH_CRASH_MS) return null;
    if (now - crash.at > CRASH_KEEP_MS) return null;
    const offered = Number(fast.getString(OFFERED_KEY));
    if (Number.isFinite(offered) && offered >= crash.at) return null;
    fast.set(OFFERED_KEY, String(crash.at));
    return crash;
  } catch {
    return null;
  }
}

/** Test seam: forget everything this module holds in memory. */
export function _resetCrashRecorderForTests(): void {
  opened = undefined;
  installed = false;
  lastRecorded = undefined;
  trail.length = 0;
  for (const key of Object.keys(context)) delete context[key];
  startedAt = Date.now();
}
