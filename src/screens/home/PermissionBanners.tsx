// hover-ok: list-row / settings-row / sheet pressables. Hover-state
// treatment would visually noise these dense surfaces; the touch
// feedback (pressed opacity / ripple) is the right affordance here.
import { memo, useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import notifee from '../../native/Alerts';
import { openFullScreenAlarmSettings } from '../../native/FullScreenAlarm';
import { useTranslation } from 'react-i18next';
import { useAppPalette } from '../../hooks/useAppPalette';
import { formatUtcOffset } from '../../utils/utcOffset';
import { RADIUS, SPACING } from '../../theme/tokens';
import { TYPE } from '../../theme/typography';
import { tabularNumeralStyle } from '../../theme/textScale';
import { CloseIcon } from '../../theme/icons';
import { useFontScale } from '../../hooks/useFontScale';

/**
 * Four banner conditions surfaced above the next-prayer card:
 *   • `usingLocalFallback` — the network provider failed and the widget is
 *     showing on-device adhan computations.
 *   • `exactAlarmDenied` — Android revoked SCHEDULE_EXACT_ALARM (task #3).
 *   • `notifPermDenied` — the system shows none of Mihrab's notifications
 *     (`notifications/alertAccess.ts`).
 *   • `fullScreenBlocked` — full-screen alerts are switched on here and
 *     switched off in the system's settings.
 *   • `timezoneShift` — the clocks changed where the reader is, and every
 *     time on this screen has just moved with them (issue #56).
 *   • `methodNote` — the calculation behind the times is not current.
 */
type PermissionBannersProps = {
  usingLocalFallback: boolean;
  exactAlarmDenied: boolean;
  notifPermDenied: boolean;
  /**
   * "Full-screen prayer alerts" is on in the app and the system will not
   * show one: Android's "Full-screen notifications" is off for Mihrab (it
   * can be switched off there at any time, and Play grants it only to
   * calling and alarm apps), or iOS was told no to alarms.
   *
   * WHY IT IS SAID ON TODAY. The switch in Settings → Notifications stays
   * on, the prayer still alerts — as an ordinary notification — and the
   * one place that said so was a row under that switch, on a page nobody
   * opens once it is set. The first a reader knew of it was a prayer that
   * did not fill the screen (reported 2026-11-25: off for three days,
   * unnoticed). So it is said where the app is opened, with the way to
   * the system's switch, and can be put away.
   */
  fullScreenBlocked?: boolean;
  onRetryFetch: () => void;
  /**
   * The offset change that caused this refresh, if one did.
   *
   * WHY IT IS SAID AT ALL. Morocco left GMT+1 on 2026-09-20 and every
   * prayer time in the country moved an hour earlier the same morning
   * (issue #56). An app that changes Fajr from 05:49 to 04:49 without a
   * word is indistinguishable, to the person reading it, from an app that
   * has broken — and the whole value of the correction is that they trust
   * the new number enough to pray by it.
   *
   * Dismissible and never sticky: it explains something that has just
   * happened in front of them, so it goes when they have read it.
   */
  timezoneShift?: { from: number; to: number } | null;
  onDismissTimezoneShift?: () => void;
  /**
   * The calculation behind these times is not current — past its correction
   * list, newer tables still being checked, or a method that has moved on
   * and needs an app update (`methodCurrency.ts`). Dismissible.
   */
  methodNote?: string | null;
  onDismissMethodNote?: () => void;
  /**
   * The phone's zone data is stale for the place it is in, and its clock —
   * and these times, written on it — run ahead of the place's (#82).
   * Dismissible; says what to set by hand.
   */
  zoneNote?: string | null;
  onDismissZoneNote?: () => void;
  /**
   * The phone seems to have travelled and "My location" has not found
   * where it is yet: the times below are still the last place's
   * (`locationFreshness.ts`). Said first, above every other notice — it is
   * the one that says the whole page may be another city's. Its button
   * tries again; it goes by itself when a position is found.
   */
  locationNote?: string | null;
  onRetryLocation?: () => void;
  /**
   * Ramadan's question, when the month's start or end is undecided — "Has
   * Ramadan been announced?" from Maghrib the evening before, "Eid, or the
   * 30th day?" from Maghrib on the 29th and the day after. It was a row
   * of the page under the times, easy to scroll past on the one evening
   * it mattered. Here it is a notice with no close: its button is the
   * answer, and it goes when it is answered or its moment passes.
   *
   * After an announcement the user follows, the same place says what was
   * announced, with Change; that one is news, not a question, and can be
   * put away.
   */
  ramadanNote?: { text: string; action: string; onAction: () => void; question: boolean } | null;
  /**
   * The offer of the odd-nights reminder as the last ten approach ("The
   * last ten nights are near"). A question like the two above: no close,
   * and it goes when it is answered or the nights have come.
   */
  oddNightNote?: { text: string; action: string; onAction: () => void } | null;
  /**
   * The status bar's height, when these are the first thing on a page
   * that runs to the top edge of the screen — the phone's Today.
   *
   * A banner there was drawn through the clock and behind the camera
   * cutout. It is padding rather than a margin so the tint fills the
   * strip behind the bar rather than leaving a band of page above it.
   */
  topInset?: number;
  /**
   * Drawn OVER the page, as cards under the status bar, instead of in the
   * page's column above the hero (the phone): a notice is a word to the
   * reader about the page, and in the column it pushed the sky, the
   * countdown and the day's times down by its own height for as long as
   * it stood — a different page, cramped, with a band of paper over the
   * sky. A card takes the page's card colour, an edge and a shadow, since
   * what is under it is the sky and not the page; and every card can be
   * put away, the ones with an action of their own too (until the app is
   * next opened), because a card that cannot be closed covers the
   * place's name for good.
   */
  floating?: boolean;
};

/** Notices put away for this run of the app (floating cards only). */
const putAway = new Set<string>();

/** A notice put away may be shown again: the thing it was about ended, and the next one is news. */
export function bringBackNotice(key: string): void {
  putAway.delete(key);
}

/**
 * Whether any notice is drawn at all. The Home page asks it too: the
 * notices' wrapper is a child of a column with a gap, and a wrapper left
 * mounted with nothing in it still took the gap — a band of page colour
 * across the top of the screen, above the sky.
 */
export function permissionBannersShown(p: {
  usingLocalFallback?: boolean;
  exactAlarmDenied?: boolean;
  notifPermDenied?: boolean;
  fullScreenBlocked?: boolean;
  timezoneShift?: unknown;
  methodNote?: unknown;
  zoneNote?: unknown;
  locationNote?: unknown;
  ramadanNote?: unknown;
  oddNightNote?: unknown;
}): boolean {
  return Boolean(
    p.locationNote ||
      p.ramadanNote ||
      p.oddNightNote ||
      p.usingLocalFallback ||
      p.exactAlarmDenied ||
      p.notifPermDenied ||
      p.fullScreenBlocked ||
      p.timezoneShift ||
      p.methodNote ||
      p.zoneNote,
  );
}

function PermissionBannersImpl({
  usingLocalFallback,
  exactAlarmDenied,
  notifPermDenied,
  fullScreenBlocked,
  onRetryFetch,
  timezoneShift,
  onDismissTimezoneShift,
  methodNote,
  onDismissMethodNote,
  zoneNote,
  onDismissZoneNote,
  locationNote,
  onRetryLocation,
  ramadanNote,
  oddNightNote,
  topInset = 0,
  floating = false,
}: PermissionBannersProps) {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — putAway (written to, src/screens/home/PermissionBanners.tsx)
  // (tools/compiler-impure.ts; babel.reactCompiler.js has why that matters).
  'use no memo';
  const large = useFontScale() > LARGE_NOTICE;
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const [, redraw] = useState(0);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const away = (key: string) => floating && putAway.has(key);
  const card = floating
    ? [styles.card, { backgroundColor: palette.card, borderColor: palette.border, shadowColor: palette.text }]
    : { backgroundColor: palette.accentBg };
  /** The close on a card whose own button is an action, not a dismissal. */
  const close = (key: string) =>
    floating ? (
      <Pressable
        onPress={() => {
          putAway.add(key);
          redraw(n => n + 1);
        }}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel={t('common.dismiss', 'Dismiss')}>
        <View style={styles.close}><CloseIcon size={12} color={palette.muted} /></View>
      </Pressable>
    ) : null;

  if (
    !permissionBannersShown({
      usingLocalFallback,
      exactAlarmDenied,
      notifPermDenied,
      fullScreenBlocked,
      timezoneShift,
      methodNote,
      zoneNote,
      locationNote,
      ramadanNote,
      oddNightNote,
    })
  ) {
    return null;
  }

  // Only the FIRST banner clears the bar; any others stack under it.
  // The strip runs behind the bar rather than starting under it: the tint
  // fills the top of the screen, so the clock sits on the notice instead
  // of on a band of page above it. Its top corners square off for that.
  const lead =
    topInset > 0
      ? {
          paddingTop: topInset + SPACING.sm,
          borderTopStartRadius: 0,
          borderTopEndRadius: 0,
        }
      : null;
  let first = true;
  const leadStyle = () => {
    if (!first) return null;
    first = false;
    return lead;
  };

  // The notices, in the order they are said. FIRST, above the offline
  // notice, the clocks' change: it is the one that explains why the
  // numbers underneath are not the numbers the reader remembers, and the
  // others are about how they were obtained.
  type Notice = {
    key: string;
    text: string;
    action: string;
    onAction?: () => void;
    /** The action is not a dismissal: the floating card gets a close of its own. */
    closable?: boolean;
    /** In the column, the text is held to two lines. */
    clamp?: boolean;
  };
  const dismiss = t('common.dismiss', 'Dismiss');
  const notices: Notice[] = [];
  if (locationNote && !away('location')) {
    notices.push({ key: 'location', text: locationNote, action: t('common.retry'), onAction: onRetryLocation, closable: true });
  }
  // Second: a question only the reader can answer, and one evening long.
  // No close on the question — answering is the way it goes.
  if (ramadanNote && !(ramadanNote.question === false && away('ramadanAnnounced'))) {
    notices.push({
      key: ramadanNote.question ? 'ramadanQuestion' : 'ramadanAnnounced',
      text: ramadanNote.text,
      action: ramadanNote.action,
      onAction: ramadanNote.onAction,
      closable: !ramadanNote.question,
    });
  }
  if (oddNightNote) {
    notices.push({ key: 'oddNights', text: oddNightNote.text, action: oddNightNote.action, onAction: oddNightNote.onAction });
  }
  if (timezoneShift) {
    notices.push({
      key: 'timezone',
      text: t('home.timezoneShiftNotice', {
        defaultValue: 'The clocks here changed ({{from}} → {{to}}). Prayer times have been refreshed.',
        from: formatUtcOffset(timezoneShift.from),
        to: formatUtcOffset(timezoneShift.to),
      }),
      action: dismiss,
      onAction: onDismissTimezoneShift,
    });
  }
  if (methodNote) notices.push({ key: 'method', text: methodNote, action: dismiss, onAction: onDismissMethodNote });
  if (zoneNote) notices.push({ key: 'zone', text: zoneNote, action: dismiss, onAction: onDismissZoneNote });
  if (usingLocalFallback && !away('fallback')) {
    notices.push({ key: 'fallback', text: t('home.localFallbackNotice'), action: t('common.retry'), onAction: onRetryFetch, closable: true });
  }
  // Before the exact alarm's: an alert that is late is still an alert.
  if (notifPermDenied && !away('notifications')) {
    notices.push({
      key: 'notifications',
      text: t('home.notifPermDenied'),
      action: t('common.openSettings'),
      onAction: () => Linking.openSettings().catch(() => {}),
      closable: true,
      clamp: true,
    });
  }
  if (exactAlarmDenied && !away('exactAlarm')) {
    notices.push({
      key: 'exactAlarm',
      text: t('home.exactAlarmDenied'),
      action: t('common.openSettings'),
      onAction: () => notifee.openAlarmPermissionSettings().catch(() => {}),
      closable: true,
      clamp: true,
    });
  }
  // Last: the alert still comes, only smaller. The two above are alerts
  // that may not come at all.
  if (fullScreenBlocked && !away('fullScreen')) {
    const ios = Platform.OS === 'ios';
    notices.push({
      key: 'fullScreen',
      // The words Settings → Notifications already says it in, in every
      // language: what is off, then what happens instead.
      text: ios
        ? t('settings.prayerAlertFullScreenBlockedHelpIos')
        : `${t('settings.prayerAlertFullScreenBlocked')}. ${t('settings.prayerAlertFullScreenBlockedHelp')}`,
      action: t('common.openSettings'),
      onAction: () => void (ios ? Linking.openSettings().catch(() => {}) : openFullScreenAlarmSettings()),
      closable: true,
      clamp: true,
    });
  }
  // The note on a line of its own, its answer under it: beside a word of large
  // text the note had no room left, and was not there at all.
  const [front] = notices;
  if (!front) return null;

  // OVER THE PAGE, ONE AT A TIME. Three cards under the status bar covered
  // the place's name, the date and half the sky, and a long note (a
  // method's, four lines of it) did the same alone. The card on show is
  // the first; the rest wait behind it, counted (+2), and each comes
  // forward as the one before it is put away. A note longer than two
  // lines is held to two until it is touched.
  if (floating) {
    const n = front;
    const more = notices.length - 1;
    const open = openKey === n.key;
    return (
      <View style={[styles.banner, card, large && styles.bannerLarge]}>
        <Pressable
          style={large ? undefined : styles.grow}
          onPress={() => setOpenKey(open ? null : n.key)}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={n.text}>
          <Text style={[styles.text, styles.textFloating, { color: palette.text }]} numberOfLines={open ? undefined : FLOATING_LINES}>
            {n.text}
          </Text>
        </Pressable>
        <View style={[styles.answers, large && styles.answersLarge]}>
          {more > 0 ? (
            <Text style={[styles.more, tabularNumeralStyle, { color: palette.muted, borderColor: palette.border }]}>
              {`+${more}`}
            </Text>
          ) : null}
          <Pressable onPress={n.onAction} hitSlop={8} accessibilityRole="button" accessibilityLabel={n.action}>
            <Text style={[styles.action, { color: palette.accent }]}>{n.action}</Text>
          </Pressable>
          {n.closable ? close(n.key) : null}
        </View>
      </View>
    );
  }

  return (
    <>
      {notices.map(n => (
        <View key={n.key} style={[styles.banner, card, leadStyle(), large && styles.bannerLarge]}>
          <Text style={[styles.text, large && styles.textLarge, { color: palette.text }]} numberOfLines={n.clamp ? 2 : undefined}>
            {n.text}
          </Text>
          <Pressable onPress={n.onAction} hitSlop={8} accessibilityRole="button" accessibilityLabel={n.action}>
            <Text style={[styles.action, { color: palette.accent }]}>{n.action}</Text>
          </Pressable>
        </View>
      ))}
    </>
  );
}

/** The text size from which a notice's answer goes under it. */
export const LARGE_NOTICE = 1.3;

/** A floating card's note, until it is touched: this many lines. */
export const FLOATING_LINES = 2;

export const PermissionBanners = memo(PermissionBannersImpl);

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
    gap: SPACING.sm,
  },
  text: { flex: 1, fontSize: TYPE.footnote.fontSize, lineHeight: 18 },
  grow: { flex: 1 },
  bannerLarge: { flexDirection: 'column', alignItems: 'stretch' },
  /** The text in a column takes its own height: `flex: 1` there is none. */
  textLarge: { flex: 0 },
  answers: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  answersLarge: { justifyContent: 'space-between' },
  textFloating: { flex: 0 },
  more: {
    fontSize: TYPE.caption.fontSize,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.xs,
    paddingVertical: 1,
    overflow: 'hidden',
  },
  action: { fontSize: TYPE.footnote.fontSize, fontWeight: '400' },
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  close: { fontSize: TYPE.footnote.fontSize, paddingStart: SPACING.xs },
});

/** The floating card's look, for the one other question asked over a page (`SyncHint`). */
export { styles as noticeStyles };
