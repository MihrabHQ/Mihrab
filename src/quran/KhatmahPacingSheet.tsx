/**
 * HOW A KHATMAH IS PACED — the one sheet that asks it, and the one that
 * changes its mind.
 *
 * There are two plans in this app and they are the same plan said two
 * ways: "in thirty days", which is the reader's own pace and waits for
 * them, and "by the 30th", which is the calendar's and re-cuts what is
 * left every morning (`khatmahPace.ts` has why that reversal is right for
 * one and wrong for the other). Because they are one question, they are
 * one sheet with a segment at the top of it, and the answer carries
 * across when it is flipped: thirty days is a date thirty days out, and
 * that date is thirty days. The number under both — pages a day — does
 * not move when the reader changes which way they are saying it.
 *
 * That is also what makes switching mid-khatmah safe to offer. The sheet
 * only ever reports a length or a date; the store works out what that
 * means for a plan already under way (`setKhatmahDuration`), and nothing
 * the reader has read is touched by either.
 *
 * ── WHY THIS IS NOT A CALENDAR ────────────────────────────────────────
 *
 * A month grid asks the reader to pick a square and tells them nothing
 * about what it costs. The number that actually decides this is the pace:
 * the difference between the 30th and the 7th of next month is not a date
 * on a grid, it is forty pages a day against fourteen. So the date is
 * moved in steps — a day, a week — and the pace under it moves with it,
 * live. The reader chooses the reading they can do, and the date follows.
 *
 * It also keeps a dependency out of the app: there is no date picker in
 * Mihrab, and one would be a native module on three platforms, a Catalyst
 * build to check, and an F-Droid build to keep reproducible, for a screen
 * the reader sees twice a year.
 *
 * The presets are the dates anyone actually names — the end of this
 * month, and Ramadan, which the app can already find (`getNextRamadanStart`).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { getNextRamadanStart } from '../hijri/upcomingEvents';
import { useAppPalette } from '../hooks/useAppPalette';
import { useKeyboardInset } from '../hooks/useKeyboardInset';
import { useBreakpoint } from '../responsive/breakpoints';
import { SegmentedControl } from '../components/ui';
import { TYPE } from '../theme/typography';
import { RADIUS, SPACING } from '../theme/tokens';
import { useSheetSides } from '../responsive/sheetSides';
import { useRenderClock } from '../hooks/useRenderClock';
import { dateLocale } from '../i18n/dateLocale';

const DAY = 24 * 60 * 60 * 1000;
/** The longest a new khatmah is made: a page a day. */
const LONGEST_START = 604;
/** A stepper held down goes on by itself, this often (ms). */
const HELD_EVERY = 110;

/** `YYYY-MM-DD` for a local date, the shape every stored day key has. */
export function dayKeyOf(at: Date): string {
  const m = String(at.getMonth() + 1).padStart(2, '0');
  return `${at.getFullYear()}-${m}-${String(at.getDate()).padStart(2, '0')}`;
}

function startOfDay(at: number): Date {
  const d = new Date(at);
  d.setHours(12, 0, 0, 0);
  return d;
}

/** Whole days from today to `at`, today being zero. */
function daysFromToday(at: number, now: number): number {
  return Math.round(
    (startOfDay(at).getTime() - startOfDay(now).getTime()) / DAY,
  );
}

/**
 * "3 Oct" — a plan's date, in the reader's language, wherever it is put
 * in front of them. One formatter so the Quran card, the ⋯ menu and
 * Settings cannot drift into three ways of writing the same day.
 */
export function formatDeadline(deadline: string, language: string): string {
  try {
    return new Intl.DateTimeFormat(dateLocale(language), {
      day: 'numeric',
      month: 'short',
    }).format(new Date(`${deadline}T12:00:00`));
  } catch {
    return deadline;
  }
}

/** Which of the two the reader is choosing. `days` is the default mode. */
export type PacingKind = 'days' | 'date';

/**
 * What the sheet reports. A length, or a date — never both, and never a
 * plan: turning either into a change to a khatmah already under way is
 * the store's job, not this screen's.
 */
export type PacingChoice =
  | { kind: 'days'; days: number; fromPage?: number }
  | { kind: 'date'; deadline: string; days: number; fromPage?: number };

export type PacingSheetProps = {
  visible: boolean;
  /** The date the plan already has, if it has one. */
  current?: string | null;
  /**
   * Days of reading the plan asks for as things stand — what the sheet
   * opens on for a plan that has no date, so that a reader who came in to
   * change the length is looking at the length they have.
   */
  currentDays?: number;
  /** Pages of the muṣḥaf still unread — what the pace is divided from. */
  unreadPages: number;
  onChoose: (choice: PacingChoice) => void;
  onClose: () => void;
  /**
   * A plan being created says what a khatmah is, asks the page it starts at
   * and says "Start"; a live one says what it sets.
   */
  mode: 'start' | 'change';
  /**
   * Which way the sheet opens — the way the reader asked for it, since
   * the card offers both. Only the opening: the segment is live either
   * way. Defaults to the mode the plan is already in.
   */
  initialKind?: PacingKind;
};

export function KhatmahPacingSheet({
  visible,
  current,
  currentDays,
  unreadPages,
  onChoose,
  onClose,
  mode,
  initialKind,
}: PacingSheetProps) {
  // The time as of this render, as a value the React Compiler sees change
  // (hooks/useRenderClock.ts): the clock read here directly is kept stale.
  const clock = useRenderClock();
  const { palette } = useAppPalette();
  const sides = useSheetSides();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardInset();
  // A phone's sheet stands at its foot, under the thumb; a wide window's is a dialog.
  const wide = useBreakpoint() !== 'compact';
  // Four steps on one line where they fit; large text gets two and two.
  const largeText = useWindowDimensions().fontScale > 1.2;
  const starting = mode === 'start';
  const longest = starting ? LONGEST_START : 3650;
  const { t, i18n } = useTranslation();
  const now = clock;
  /**
   * ONE NUMBER BEHIND BOTH VIEWS, and that is the whole trick.
   *
   * The date is today plus this many days less one, and a date set from a
   * preset is read straight back into it. So the segment does not convert
   * anything, there is no second state to keep in step, and a reader who
   * flips to look at the other way of saying it and flips back finds the
   * pace exactly where they left it.
   */
  const [days, setDays] = useState<number>(() => {
    if (current) {
      const parsed = Date.parse(`${current}T12:00:00`);
      if (Number.isFinite(parsed) && parsed > now - DAY) {
        return Math.max(1, daysFromToday(parsed, now) + 1);
      }
    }
    if (currentDays && currentDays > 0) return Math.min(3650, Math.round(currentDays));
    // A month is the length nobody argues with, and it is the one the
    // duration chips lead with.
    return 30;
  });
  const [kind, setKind] = useState<PacingKind>(
    initialKind ?? (current ? 'date' : 'days'),
  );

  /**
   * The page a new plan starts at (issue #17). Blank, or anything that is
   * not a page past the first, is the opening: an optional box is not a
   * hurdle in front of the button.
   */
  const [fromText, setFromText] = useState('');
  const typed = Math.round(Number(fromText));
  const fromPage =
    starting && Number.isFinite(typed) && typed >= 2 ? Math.min(unreadPages, typed) : undefined;
  const toRead = fromPage ? unreadPages - fromPage + 1 : unreadPages;

  const ramadan = useMemo(() => getNextRamadanStart(new Date(now)), [now]);
  const endOfMonth = useMemo(() => {
    const d = new Date(now);
    return new Date(d.getFullYear(), d.getMonth() + 1, 0, 12).getTime();
  }, [now]);

  const at = startOfDay(now).getTime() + (days - 1) * DAY;
  const perDay = Math.max(1, Math.ceil(Math.max(1, toRead) / days));
  const dateLabel = useMemo(() => {
    try {
      return new Intl.DateTimeFormat(dateLocale(i18n.language), {
        weekday: 'short',
        day: 'numeric',
        month: 'long',
      }).format(new Date(at));
    } catch {
      return new Date(at).toDateString();
    }
  }, [at, i18n.language]);
  const daysLabel = t('quran.khatmahDays', {
    defaultValue: '{{count}} days',
    count: days,
  });
  const perDayLabel = t('quran.khatmahPerDay', {
    defaultValue: '{{count}} pages a day',
    count: perDay,
  });

  // Never before tomorrow, and never fewer than one day's reading: a
  // khatmah due today is not a plan, and the pace it would ask for is the
  // whole book.
  const move = (by: number) => setDays(prev => Math.max(1, Math.min(longest, prev + by)));
  const daysTo = (when: number) =>
    Math.max(1, Math.min(longest, daysFromToday(when, now) + 1));

  const held = useRef<ReturnType<typeof setInterval> | null>(null);
  const letGo = () => {
    if (held.current) clearInterval(held.current);
    held.current = null;
  };
  const hold = (by: number) => {
    letGo();
    held.current = setInterval(() => move(by), HELD_EVERY);
  };
  useEffect(() => () => {
    if (held.current) clearInterval(held.current);
  }, []);

  const step = (label: string, by: number) => (
    <Pressable
      key={label}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => move(by)}
      onLongPress={() => hold(by)}
      onPressOut={letGo}
      style={[styles.step, largeText ? styles.stepLarge : null, { borderColor: palette.border }]}>
      {/* One line, shrinking rather than wrapping: "− 1 semaine" and
          "− 1 Woche" are twice the width of "− 1 week", and four of them
          share a row on a phone at whatever text size the reader has
          chosen. A wrapped stepper reflows the whole sheet. */}
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
        style={[styles.stepLabel, { color: palette.accentSolid }]}>
        {label}
      </Text>
    </Pressable>
  );

  const preset = (label: string, to: number) => (
    <Pressable
      key={label}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: days === to }}
      onPress={() => setDays(to)}
      style={[
        styles.preset,
        days === to
          ? { borderColor: palette.accentSolid, backgroundColor: palette.accentBg }
          : { borderColor: palette.border },
      ]}>
      <Text style={[styles.presetLabel, { color: palette.accentSolid }]}>
        {label}
      </Text>
    </Pressable>
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}>
      <Pressable
        style={[styles.backdrop, { backgroundColor: palette.overlay }]}
        accessibilityLabel={t('common.close', 'Close')}
        onPress={onClose}
      />
      <View
        pointerEvents="box-none"
        style={[
          styles.host,
          wide ? styles.hostWide : null,
          {
            paddingLeft: SPACING.lg + sides.left, // rtl-safe: physical edges
            paddingRight: SPACING.lg + sides.right, // rtl-safe: physical edges
            paddingTop: insets.top + SPACING.lg,
            // A Modal is not resized for the keyboard (useKeyboardInset), whose
            // height on Android leaves out the navigation bar under it.
            paddingBottom:
              SPACING.lg + (keyboard > 0 && Platform.OS !== 'android' ? keyboard : keyboard + insets.bottom),
          },
        ]}>
      <View style={[styles.card, { backgroundColor: palette.card }]}>
        {/* Scrolls where it cannot all fit (a phone on its side, large text);
            Cancel and Start stay under it. */}
        <ScrollView
          style={styles.body}
          contentContainerStyle={styles.bodyIn}
          bounces={false}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
        <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>
          {starting
            ? t('quran.startKhatmah', 'Start a khatmah')
            : t('quran.khatmahPacingTitle', 'How it is paced')}
        </Text>
        {starting ? (
          <Text style={[styles.intro, { color: palette.muted }]}>
            {t('quran.khatmahIntro', {
              defaultValue:
                'A khatmah is a reading of the whole muṣḥaf, cut into a portion a day. The app keeps your place, counts the pages, and says each day what is left.',
            })}
          </Text>
        ) : null}
        {/* The switch itself, and it is the same switch whether a plan is
            being made or re-paced — there is no mode in which one of the
            two is unavailable. */}
        <View style={styles.segment}>
          <SegmentedControl
            testID="khatmah-pacing-mode"
            accessibilityLabel={t('quran.khatmahPacingTitle', 'How it is paced')}
            value={kind}
            onChange={setKind}
            segments={[
              {
                key: 'days',
                label: t('quran.khatmahPacingDays', 'A number of days'),
              },
              {
                key: 'date',
                label: t('quran.khatmahPacingDate', 'By a date'),
              },
            ]}
          />
        </View>
        {/* The date can be "Wednesday, 30 September" in a language that
            does not abbreviate; two lines is fine, clipping is not. */}
        <Text style={[styles.date, { color: palette.text }]} numberOfLines={2}>
          {kind === 'date' ? dateLabel : daysLabel}
        </Text>
        {/* Each view says what the other one would say, so the equivalence
            is on screen rather than implied: a length shows the day it
            lands on, a date shows the days it comes to. Both show the
            reading it asks for, which is the number that decides. */}
        <Text style={[styles.meta, { color: palette.muted }]}>
          {[
            kind === 'date'
              ? t('quran.khatmahInDays', {
                  defaultValue: 'in {{count}} days',
                  count: days,
                })
              : dateLabel,
            perDayLabel,
          ].join(' · ')}
        </Text>

        <View style={styles.presets}>
          {kind === 'days'
            ? [30, 60, 90].map(n =>
                preset(
                  t('quran.khatmahDays', { defaultValue: '{{count}} days', count: n }),
                  n,
                ),
              )
            : [
                preset(t('quran.khatmahEndOfMonth', 'End of this month'), daysTo(endOfMonth)),
                /* Only when it is a date anybody would aim at: a Ramadan
                   eleven months out is not a khatmah plan, it is a
                   reminder. */
                ramadan &&
                daysFromToday(ramadan.getTime(), now) > 5 &&
                daysFromToday(ramadan.getTime(), now) < 200
                  ? preset(t('quran.khatmahBeforeRamadan', 'Before Ramadan'), daysTo(ramadan.getTime() - DAY))
                  : null,
              ]}
        </View>

        <View style={styles.steps}>
          {step(t('quran.khatmahMinusWeek', '− 1 week'), -7)}
          {step(t('quran.khatmahMinusDay', '− 1 day'), -1)}
          {step(t('quran.khatmahPlusDay', '+ 1 day'), 1)}
          {step(t('quran.khatmahPlusWeek', '+ 1 week'), 7)}
        </View>

        {/* A khatmah already under way has a place in it (issue #17): the
            pages a day above follow what is typed here. */}
        {starting ? (
          <View style={[styles.from, { borderTopColor: palette.border }]}>
            <Text style={[styles.fromLabel, { color: palette.text }]}>
              {t('quran.khatmahFromPageTitle', 'Already reading? Start at page')}
            </Text>
            <TextInput
              testID="khatmah-from-page"
              value={fromText}
              onChangeText={setFromText}
              keyboardType="number-pad"
              maxLength={3}
              accessibilityLabel={t('quran.khatmahFromPageTitle', 'Already reading? Start at page')}
              accessibilityHint={t('quran.khatmahFromPageHint', { defaultValue: 'From the beginning' })}
              placeholder="1"
              placeholderTextColor={palette.mutedSolid}
              style={[styles.fromInput, { color: palette.text, borderColor: palette.border }]}
            />
          </View>
        ) : null}
        </ScrollView>

        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.cancel', 'Cancel')}
            onPress={onClose}
            style={styles.action}>
            <Text style={{ color: palette.muted, fontWeight: '400' }}>
              {t('common.cancel', 'Cancel')}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              mode === 'start'
                ? t('quran.khatmahStartCta', 'Start')
                : kind === 'date'
                  ? t('quran.khatmahSetDate', 'Set the date')
                  : t('quran.khatmahSetLength', 'Set the length')
            }
            onPress={() =>
              onChoose(
                kind === 'date'
                  ? { kind: 'date', deadline: dayKeyOf(new Date(at)), days, ...(fromPage ? { fromPage } : {}) }
                  : { kind: 'days', days, ...(fromPage ? { fromPage } : {}) },
              )
            }
            style={({ pressed }) => [
              styles.action,
              styles.primary,
              { backgroundColor: palette.accentSolid },
              pressed && styles.pressed,
            ]}>
            <Text style={{ color: palette.onAccent, fontWeight: '500' }}>
              {mode === 'start'
                ? t('quran.khatmahStartCta', 'Start')
                : kind === 'date'
                  ? t('quran.khatmahSetDate', 'Set the date')
                  : t('quran.khatmahSetLength', 'Set the length')}
            </Text>
          </Pressable>
        </View>
      </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill },
  host: { ...StyleSheet.absoluteFill, justifyContent: 'flex-end' },
  hostWide: { justifyContent: 'center', alignItems: 'center' },
  card: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    flexShrink: 1,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
  },
  body: { flexGrow: 0, flexShrink: 1 },
  // Room for the last row's edge, which a scroll view cuts at its own.
  bodyIn: { paddingBottom: SPACING.sm },
  intro: { fontSize: TYPE.footnote.fontSize, lineHeight: 19, marginTop: SPACING.xs, marginBottom: SPACING.xs },
  title: { fontSize: TYPE.callout.fontSize, fontWeight: '500' },
  segment: { marginTop: SPACING.sm },
  date: {
    fontSize: TYPE.title3.fontSize,
    fontWeight: '500',
    marginTop: SPACING.sm,
  },
  meta: { fontSize: TYPE.footnote.fontSize, marginTop: 2 },
  steps: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    marginTop: SPACING.md,
  },
  step: {
    flex: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.sm,
    alignItems: 'center',
  },
  stepLarge: { flexGrow: 1, flexShrink: 1, flexBasis: '40%' },
  stepLabel: { fontSize: TYPE.footnote.fontSize, fontWeight: '400' },
  presets: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
  preset: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: RADIUS.full,
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.md,
  },
  presetLabel: { fontSize: TYPE.footnote.fontSize, fontWeight: '400' },
  from: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    marginTop: SPACING.lg,
    paddingTop: SPACING.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  fromLabel: { flex: 1, minWidth: 0, fontSize: TYPE.footnote.fontSize },
  fromInput: {
    minWidth: 64,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
    fontSize: TYPE.callout.fontSize,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    // Two actions, and "Set the length" is longer in German and longer
    // still in Urdu. Wrapping is the honest answer: they stack rather
    // than being clipped.
    flexWrap: 'wrap',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
  action: {
    minHeight: 44,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primary: { flexGrow: 1, borderRadius: RADIUS.full },
  pressed: { opacity: 0.7 },
});
