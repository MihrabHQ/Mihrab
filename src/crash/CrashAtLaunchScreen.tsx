/**
 * Shown INSTEAD of the app, once, when the last run died within moments of
 * starting (`takeLaunchCrash`, crashRecorder.ts): the report is offered
 * before anything that might crash again is drawn.
 *
 * So it uses nothing of the app that could be what is broken — no settings,
 * no navigation, no theme hooks. The palette is the tokens' own light or
 * dark by the phone's setting; the words come from i18n with English
 * behind them.
 */
import { useState } from 'react';
import { Appearance, Pressable, StatusBar, StyleSheet, Text, View } from 'react-native';
import i18n from '../i18n';
import { PALETTE_DARK, PALETTE_LIGHT, RADIUS, SPACING } from '../theme/tokens';
import { TYPE } from '../theme/typography';
import type { JsCrash } from './crashRecorder';
import { loadPendingCrash, sendCrashReport } from './crashReport';

function say(key: string, fallback: string): string {
  try {
    const value = i18n.t(key, fallback);
    return typeof value === 'string' && value ? value : fallback;
  } catch {
    return fallback;
  }
}

type Props = { crash: JsCrash; onContinue: () => void };

export function CrashAtLaunchScreen({ crash, onContinue }: Props) {
  const dark = Appearance.getColorScheme() === 'dark';
  const palette = dark ? PALETTE_DARK : PALETTE_LIGHT;
  const [opened, setOpened] = useState(false);
  const send = () => {
    setOpened(true);
    void loadPendingCrash()
      .then(pending =>
        sendCrashReport(
          pending ?? { js: crash, native: null, exits: [], at: crash.at, offered: true },
          i18n.language ?? 'en',
          say('crash.prompt', 'What were you doing when the app closed? (optional)'),
        ),
      )
      .catch(() => undefined);
  };
  return (
    <View style={[styles.page, { backgroundColor: palette.bg }]}>
      {/* The clock and the battery were white on cream here. */}
      <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
      <Text accessibilityRole="header" style={[styles.title, { color: palette.content }]}>
        {say('crash.launchTitle', 'Mihrab closed while opening')}
      </Text>
      <Text style={[styles.body, { color: palette.contentSecondary }]}>
        {say(
          'crash.offerBody',
          'A report of what went wrong was saved on this device. It holds the error, the app version, your device model and system version, and a few app settings — never your location. Nothing is sent unless you send it: it opens in your mail app, where you can read it first.',
        )}
      </Text>
      {opened ? null : (
        <Pressable
          accessibilityRole="button"
          onPress={send}
          style={({ pressed }) => [styles.button, { backgroundColor: palette.accent, opacity: pressed ? 0.8 : 1 }]}>
          <Text style={[styles.buttonText, { color: palette.surface }]}>{say('crash.send', 'Email the report')}</Text>
        </Pressable>
      )}
      <Pressable
        accessibilityRole="button"
        onPress={onContinue}
        style={({ pressed }) => [styles.button, { borderColor: palette.divider, borderWidth: StyleSheet.hairlineWidth, opacity: pressed ? 0.6 : 1 }]}>
        <Text style={[styles.buttonText, { color: palette.content }]}>{say('crash.continue', 'Open Mihrab')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: SPACING.xl,
    gap: SPACING.lg,
  },
  title: {
    fontSize: TYPE.headline.fontSize,
    lineHeight: TYPE.headline.lineHeight,
    fontWeight: '600',
    textAlign: 'center',
  },
  body: {
    fontSize: TYPE.callout.fontSize,
    lineHeight: TYPE.callout.lineHeight,
    textAlign: 'center',
    marginBottom: SPACING.md,
  },
  button: {
    minHeight: SPACING.xxxl,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.lg,
  },
  buttonText: {
    fontSize: TYPE.body.fontSize,
    lineHeight: TYPE.body.lineHeight,
    fontWeight: '500',
  },
});
