/**
 * NetInfo, when first asked for. A default import is loaded with the module
 * that names it (Metro defers only the named ones), and this one builds its
 * native module as it loads: twelve milliseconds before the first screen, for
 * listeners that all wait until after it (docs/first-frame-plan.md §4.10).
 */
type NetInfoModule = typeof import('@react-native-community/netinfo');

export function netInfo(): NetInfoModule['default'] {
  const module = require('@react-native-community/netinfo') as NetInfoModule;
  // As an import would read it: a stand-in in a test may have no `default`.
  return module.default ?? (module as unknown as NetInfoModule['default']);
}
