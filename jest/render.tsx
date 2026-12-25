/**
 * How a new test draws a piece of the app: with the app's own settings,
 * language and theme around it, and looked at the way a reader or a screen
 * reader does — by text, role and label.
 *
 *   const { settings } = await renderApp(<Page />, { settings: { theme: 'dark' } });
 *   await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
 *
 * Nothing about the palette, `react-i18next` or the settings is mocked: the
 * words are the ones in the locale files and the colours the theme's. A test
 * mocks only what is outside the app (the network, a native module) or what
 * would take a night to happen (a download).
 *
 * The older files draw with react-test-renderer; they are counted and may
 * only become fewer (`__tests__/drawnWithTestingLibrary.test.ts`).
 */
import type { ReactElement, ReactNode } from 'react';
import { act, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import i18n, { ensureLanguage } from '../src/i18n';
import { PrayerSettingsProvider, usePrayerSettings } from '../src/context/PrayerSettingsContext';
import { WindowSizeProvider } from '../src/responsive/windowSize';
import type { PrayerAppSettings } from '../src/settings/types';

export { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';

type SettingsNow = ReturnType<typeof usePrayerSettings>;

/** A phone upright, with a status bar and a home bar. */
const PHONE = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

export async function renderApp(
  ui: ReactElement,
  { settings: wanted = {} }: { settings?: Partial<PrayerAppSettings> } = {},
) {
  let now!: SettingsNow;
  // What is drawn waits for the settings, as the app's own root does: the
  // defaults are never on screen for a moment first.
  function Settled({ children }: { children: ReactNode }) {
    now = usePrayerSettings();
    return now.hydrated ? children : null;
  }
  const language = wanted.language ?? 'en';
  ensureLanguage(language);
  await i18n.changeLanguage(language);
  const drawn = await render(<Settled>{ui}</Settled>, {
    wrapper: ({ children }) => (
      <SafeAreaProvider initialMetrics={PHONE}>
        <WindowSizeProvider>
          <PrayerSettingsProvider>{children}</PrayerSettingsProvider>
        </WindowSizeProvider>
      </SafeAreaProvider>
    ),
  });
  // Through the app's own setter, so a setting that sets others does here too.
  await act(async () => now.updateSettings({ ...wanted, language }));
  return {
    ...drawn,
    /** Whether the piece drew nothing at all. */
    isBlank: () => !(screen.toJSON() as { children?: unknown[] | null } | null)?.children?.length,
    /** The settings as they are now. */
    settings: () => now.settings,
    /** Change them while it is on screen, as the Settings page would. */
    change: (patch: Partial<PrayerAppSettings>) => act(async () => now.updateSettings(patch)),
  };
}
