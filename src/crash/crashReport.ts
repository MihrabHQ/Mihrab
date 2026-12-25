/**
 * The crash report: what was kept (crashRecorder.ts, and on Android
 * CrashRecorder.kt), read back at the next launch and laid out as an email
 * to the project.
 *
 * The app sends nothing. `sendCrashReport` opens the person's own mail app
 * with the report already written, addressed to the project; they read it,
 * add what they were doing if they care to, and send it or do not — from
 * their own address, which is then theirs to share. Where no mail app
 * answers, the same text goes to the system's share sheet.
 *
 * WHAT IS IN IT, and it is everything needed to find the line and nothing
 * about the person: the build (version, build number, channel), the system
 * and the device model, the app's language and the zone, the screen, a
 * short list of settings that change what code runs (settingsSummary.ts),
 * the error with its stack, and the last things that happened before it.
 * Never coordinates, never a place name, never anything typed or recorded
 * in the app. Numbers that look like coordinates are taken out of every
 * free-form line before it is kept (`scrub`).
 *
 * READING THE STACK. A release build's stack is positions in the bundle
 * (`index.android.bundle:1:1482910`) and, for native frames outside our
 * own package, names R8 has shortened. `scripts/symbolicate-crash.ts`
 * turns both back into files and lines from the maps kept at each release
 * (docs/DISTRIBUTION.md, "Crash reports").
 */
import { Linking, Platform, Share } from 'react-native';
import { MIHRAB_CONTACT } from '../config/links';
import { getInstalledAppVersionLabel } from '../appVersion';
import {
  CRASH_KEEP_MS,
  LAUNCH_CRASH_MS,
  clearJsCrash,
  readJsCrash,
  readOfferedAt,
  scrub,
  writeOfferedAt,
  type JsCrash,
} from './crashRecorder';

/** An uncaught exception on a native thread (Android), from CrashRecorder.kt. */
export type NativeCrash = {
  at: number;
  thread: string;
  process: string;
  version: string;
  type: string;
  trace: string;
};

/** What the system says ended a process (Android 11+), from CrashRecorder.kt. */
export type ExitRecord = {
  at: number;
  reason: string;
  description: string;
  process: string;
  importance: number;
  status: number;
  pssKb: number;
  rssKb: number;
  trace?: string;
};

export type PendingCrash = {
  js: JsCrash | null;
  native: NativeCrash | null;
  exits: ExitRecord[];
  /** When the newest of them happened. */
  at: number;
  /** The person has already been asked about this one. */
  offered: boolean;
};

/** What the report says of the phone, gathered when it is written. */
export type CrashEnv = {
  version: string;
  channel: string;
  os: string;
  osVersion: string;
  device: string;
  language: string;
  zone: string;
};

/** A mail app's patience with a `mailto:` body; the stack comes first. */
const MAX_BODY = 14_000;
const MAX_NATIVE_TRACE = 6_000;
const MAX_EXIT_TRACE = 3_000;
/** A native record this close to the JavaScript one is the same crash. */
const SAME_CRASH_MS = 15_000;

type Fs = {
  dirs: { DocumentDir: string };
  exists(path: string): Promise<boolean>;
  readFile(path: string, encoding: 'utf8'): Promise<string>;
  unlink(path: string): Promise<void>;
};

function fs(): Fs | null {
  if (Platform.OS !== 'android') return null;
  try {
    const module = require('react-native-blob-util') as { default?: { fs?: Fs }; fs?: Fs };
    return module.default?.fs ?? module.fs ?? null;
  } catch {
    return null;
  }
}

const nativeFile = (files: Fs, name: string) => `${files.dirs.DocumentDir}/crash/${name}`;

async function readJson<T>(files: Fs, name: string): Promise<T | null> {
  try {
    const path = nativeFile(files, name);
    if (!(await files.exists(path))) return null;
    return JSON.parse(await files.readFile(path, 'utf8')) as T;
  } catch {
    return null;
  }
}

/** Everything kept about the last crash, or null when there is nothing. */
export async function loadPendingCrash(now: number = Date.now()): Promise<PendingCrash | null> {
  const fresh = (at: unknown): at is number => typeof at === 'number' && now - at <= CRASH_KEEP_MS;
  const files = fs();
  const [jsRaw, nativeRaw, exitsRaw, offeredAt] = await Promise.all([
    readJsCrash(),
    files ? readJson<NativeCrash>(files, 'last.json') : null,
    files ? readJson<ExitRecord[]>(files, 'exits.json') : null,
    readOfferedAt(),
  ]);
  const js = jsRaw && fresh(jsRaw.at) ? jsRaw : null;
  const native = nativeRaw && fresh(nativeRaw.at) ? nativeRaw : null;
  const exits = (Array.isArray(exitsRaw) ? exitsRaw : []).filter(e => e && fresh(e.at));
  if (!js && !native && exits.length === 0) return null;
  const at = Math.max(js?.at ?? 0, native?.at ?? 0, ...exits.map(e => e.at));
  return { js, native, exits, at, offered: offeredAt >= at };
}

/** The JavaScript error is the newest thing here (and not an older one beside a later native crash). */
function jsIsNewest(crash: PendingCrash): boolean {
  return !!crash.js && crash.js.at >= crash.at - SAME_CRASH_MS;
}

/** A crash within moments of the JavaScript starting. */
export function isLaunchCrash(crash: PendingCrash): boolean {
  return jsIsNewest(crash) && (crash.js as JsCrash).uptimeMs < LAUNCH_CRASH_MS;
}

/** The person has seen the offer for this crash; it is not raised again. */
export async function markCrashOffered(crash: PendingCrash): Promise<void> {
  await writeOfferedAt(crash.at);
}

/** Forget the report: sent, or not wanted. */
export async function clearCrash(): Promise<void> {
  await clearJsCrash();
  const files = fs();
  if (!files) return;
  for (const name of ['last.json', 'exits.json']) {
    await files.unlink(nativeFile(files, name)).catch(() => undefined);
  }
}

export function crashEnv(language: string): CrashEnv {
  let channel = '';
  let device = '';
  let osVersion = String(Platform.Version ?? '');
  try {
    const constants = (Platform.constants ?? {}) as Record<string, unknown>;
    if (Platform.OS === 'android') {
      const { getAndroidDistribution } = require('../distribution') as typeof import('../distribution');
      channel = getAndroidDistribution();
      device = [constants.Manufacturer ?? constants.Brand, constants.Model].filter(v => typeof v === 'string' && v).join(' ');
      if (typeof constants.Release === 'string') osVersion = `${constants.Release} (SDK ${Platform.Version})`;
    } else if (Platform.OS === 'ios') {
      device = String(constants.interfaceIdiom ?? '');
    }
  } catch {
    // A report without them is still a report.
  }
  let zone = '';
  try {
    zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
  } catch {
    zone = '';
  }
  return { version: getInstalledAppVersionLabel(), channel, os: Platform.OS, osVersion, device, language, zone };
}

function clipTo(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)}\n… (cut)` : text;
}

const stamp = (at: number) => new Date(at).toISOString();

/** The first line of what went wrong, for the subject and the About row. */
export function crashHeadline(crash: PendingCrash): string {
  if (crash.js && jsIsNewest(crash)) return `${crash.js.name}: ${crash.js.message}`.split('\n')[0] ?? '';
  if (crash.native && crash.native.at >= crash.at - SAME_CRASH_MS) {
    return scrub((crash.native.trace.split('\n')[0] || crash.native.type).trim());
  }
  const exit = crash.exits[crash.exits.length - 1];
  return exit ? `${exit.reason}${exit.description ? ` — ${scrub(exit.description)}` : ''}` : 'crash';
}

/**
 * The report's subject and body. `prompt` is the one line in the person's
 * own language — what they might add; the rest is for whoever fixes it, in
 * English, most useful first so that a mail app that cuts a long message
 * cuts the least of it.
 */
export function crashReportText(crash: PendingCrash, env: CrashEnv, prompt: string): { subject: string; body: string } {
  const { js, native, exits } = crash;
  const crashed = js?.version || native?.version || env.version;
  const lines: string[] = [prompt, '', '', '--- Mihrab crash report ---'];
  lines.push(`App: ${crashed}${env.channel ? ` ${env.channel}` : ''}${crashed !== env.version ? ` (now ${env.version})` : ''}`);
  lines.push(`System: ${env.os} ${env.osVersion}${env.device ? ` · ${env.device}` : ''}`);
  lines.push(`Language: ${env.language || '?'} · Zone: ${env.zone || '?'}`);
  lines.push(`When: ${stamp(crash.at)}`);

  // The JavaScript error as React Native rethrew it natively says nothing
  // the JavaScript note does not say better.
  const twin =
    !!js && !!native && Math.abs(native.at - js.at) < SAME_CRASH_MS && /JavascriptException/.test(native.type);

  const jsLines: string[] = [];
  if (js) {
    // Beside a later native crash it is the older of two, and says when.
    if (!jsIsNewest(crash)) jsLines.push('', `Earlier, a JavaScript error at ${stamp(js.at)}:`);
    jsLines.push(`Run: ${(js.uptimeMs / 1000).toFixed(1)} s after start · ${js.context.appState ?? '?'}`);
    if (js.context.screen) jsLines.push(`Screen: ${js.context.screen}`);
    jsLines.push('', `Error: ${js.name}: ${js.message}`);
    if (js.cause) jsLines.push(`Cause: ${js.cause}`);
    jsLines.push('', 'Stack:', js.stack || '(none)');
    if (js.componentStack) jsLines.push('', 'Components:', js.componentStack);
  }
  const nativeLines: string[] =
    native && !twin
      ? [
          '',
          `Native crash at ${stamp(native.at)}, thread ${native.thread}${native.process ? `, process ${native.process}` : ''}:`,
          // A JavaScript message can ride in here too, with whatever it said.
          clipTo(scrub(native.trace), MAX_NATIVE_TRACE),
        ]
      : [];
  // The newest first: it is the one the person has just been asked about.
  if (js && jsIsNewest(crash)) lines.push(...jsLines, ...nativeLines);
  else lines.push(...nativeLines, ...jsLines);
  const told = [js?.at, native?.at].filter((at): at is number => typeof at === 'number');
  for (const exit of exits) {
    // The system's own record of a crash already described above.
    if (exit.reason === 'crash' && told.some(at => Math.abs(at - exit.at) < SAME_CRASH_MS)) continue;
    lines.push(
      '',
      `System record at ${stamp(exit.at)}: ${exit.reason}${exit.description ? ` — ${scrub(exit.description)}` : ''}` +
        ` (process ${exit.process || '?'}, importance ${exit.importance}, status ${exit.status}, rss ${Math.round(exit.rssKb / 1024)} MB)`,
    );
    if (exit.trace) lines.push(clipTo(scrub(exit.trace), MAX_EXIT_TRACE));
  }
  if (js) {
    const settings = js.context.settings;
    if (settings) lines.push('', `Settings: ${settings}`);
    const other = Object.entries(js.context).filter(([key]) => !['screen', 'appState', 'settings'].includes(key));
    for (const [key, value] of other) lines.push(`${key}: ${value}`);
    if (js.trail.length) lines.push('', 'Before it:', ...js.trail);
  }
  const subject = `Mihrab crash ${crashed.split(' ')[0]} ${env.os}: ${crashHeadline(crash)}`.slice(0, 140);
  return { subject, body: clipTo(lines.join('\n'), MAX_BODY) };
}

const q = (v: string) => encodeURIComponent(v);

/** The report as a message to the project, for the person's mail app. */
export function crashReportMailUrl(report: { subject: string; body: string }): string {
  return `mailto:${MIHRAB_CONTACT}?subject=${q(report.subject)}&body=${q(report.body)}`;
}

/**
 * Open the report in the person's mail app (or, with none, the share
 * sheet). True when something opened. The note is kept either way — an
 * opened draft is not a sent one — and goes when it is deleted from
 * Settings, replaced by a newer crash, or two weeks old.
 */
export async function sendCrashReport(crash: PendingCrash, language: string, prompt: string): Promise<boolean> {
  const report = crashReportText(crash, crashEnv(language), prompt);
  try {
    await Linking.openURL(crashReportMailUrl(report));
    return true;
  } catch {
    try {
      await Share.share({ title: report.subject, message: `${MIHRAB_CONTACT}\n\n${report.body}` });
      return true;
    } catch {
      return false;
    }
  }
}
