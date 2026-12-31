import { AppVersionModule } from './native/AppVersion';

export type InstalledAppVersion = {
  versionName: string;
  buildNumber: string;
};

function fromNative(): InstalledAppVersion {
  return {
    versionName: AppVersionModule?.versionName?.trim() || 'unknown',
    // Windows, Linux and the browser have the version alone.
    buildNumber: AppVersionModule?.buildNumber?.trim() ?? '',
  };
}

export function getInstalledAppVersionLabel(): string {
  const v = fromNative();
  if (!v.buildNumber) return v.versionName;
  // A test build from GitHub is called "3.1.0-381" (scripts/github-testing.ts): the number once.
  const own = `-${v.buildNumber}`;
  const name = v.versionName.endsWith(own) ? v.versionName.slice(0, -own.length) : v.versionName;
  return `${name} (${v.buildNumber})`;
}

/**
 * Just the marketing version — `2.18.6`, or `2.18.6-beta` on the beta
 * channel, where gradle appends a `versionNameSuffix`.
 *
 * The what's-new surface compares this against the version the user last
 * ran, and its comparison drops anything after the numeric part: a beta
 * of a release has seen what that release has to say.
 */
export function getInstalledAppVersionName(): string {
  return fromNative().versionName;
}
