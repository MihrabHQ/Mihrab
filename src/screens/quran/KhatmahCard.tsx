/**
 * The khatmah (QR-21) in the Qur'an tab's Today card: a LIVE plan's row,
 * and behind its ⋯ the plan's account of itself.
 *
 * The row is what to do: carry on, from which page, how much is left today,
 * and the ✓ that records it. It also says what cannot wait for ⋯: a date
 * that has passed, a pace that has outgrown the reader, pages behind, pages
 * skipped. The rest (the book's bar, the days left, how it is paced, the
 * day before, resets, delete) is one tap away. Drawn only while a plan
 * runs; starting one is a sheet (`StartKhatmahSheet`).
 */
// hover-ok: a card's own pressables, as the cards it sits among.
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppPalette } from '../../hooks/useAppPalette';
import { useIslamicDay } from '../../hijri/useIslamicDay';
import {
  formatDeadline,
  KhatmahPacingSheet,
  type PacingKind,
} from '../../quran/KhatmahPacingSheet';
import { PAGE_TO_READ } from '../../quran/PageProgressMark';
import { totalPagesForRiwayah } from '../../quran/pages';
import { useQuranState } from '../../quran/quranState';
import { KHATMAH_TOTAL_AYAHS, activeKhatmah, khatmahReachAyah, khatmahUnreadPages, localYmd } from '../../quran/khatmahProgress';
import {
  khatmahDayAnchor,
  khatmahDatePassed,
  khatmahDeadline,
  planDays as khatmahPlanDays,
} from '../../quran/khatmahSchedule';
import {
  khatmahCanFinish,
  khatmahFinishTarget,
  khatmahDay,
  khatmahBehindBy,
  khatmahDaysLeft,
  khatmahPaceOutgrown,
  khatmahPerDayPages,
  khatmahPages,
} from '../../quran/khatmahStatus';
import {
  abandonKhatmah,
  finishKhatmahPortion,
  setKhatmahDeadline,
  setKhatmahDuration,
  resetKhatmahAll,
  resetKhatmahToday,
  stepKhatmahBack,
} from '../../quran/khatmahActions';
import { formatDayWhen, khatmahDayWhen } from '../../quran/khatmahDayWhen';
import type { KhatmahTarget } from '../../quran/khatmahTarget';
import type { QuranCardKhatmah } from '../../quran/quranCardState';
import { MoreIcon, QuranBookIcon } from '../../theme/icons';
import { DayRow, DayTick } from './DayRow';
import { TYPE } from '../../theme/typography';
import { RADIUS, SPACING } from '../../theme/tokens';
import { useSheetSides } from '../../responsive/sheetSides';
import { useRenderClock } from '../../hooks/useRenderClock';

export function KhatmahCard({
  door,
  onOpen,
  divided = false,
}: {
  /** What Home's door says too (`selectQuranCardState`), so the two agree. */
  door: QuranCardKhatmah;
  onOpen: (target: KhatmahTarget) => void;
  divided?: boolean;
}) {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — khatmahUnreadPages() (pageCache); totalPagesForRiwayah() (pageCache); khatmahReachAyah() (pageCache); planDays() (published); and 1 more
  // (tools/compiler-impure.ts; babel.reactCompiler.js has why that matters).
  'use no memo';
  // The time as of this render, as a value the React Compiler sees change
  // (hooks/useRenderClock.ts): the clock read here directly is kept stale.
  const clock = useRenderClock();
  const insets = useSafeAreaInsets();
  const { t, i18n } = useTranslation();
  const { palette } = useAppPalette();
  const sheetEdges = useSheetSides();
  const quran = useQuranState();
  const [khatmahMenuVisible, setKhatmahMenuVisible] = useState(false);
  /** The pacing sheet, re-pacing the live plan (`mode: 'change'`). */
  const [pacingSheet, setPacingSheet] = useState<{ kind: PacingKind } | null>(null);
  const pct = (part: number, whole: number) =>
    whole > 0 ? Math.max(0, Math.min(100, (part / whole) * 100)) : 0;
  const plan = activeKhatmah(quran);
  // The day's portion turns at maghrib, and no state this screen holds
  // turns with it.
  useIslamicDay();
  // The day's portion, how much of it is read, and anything read past it.
  const day = plan ? khatmahDay(plan, clock) : null;
  // The day "done" would finish, or null when pressing would do nothing
  // (only skipped pages left: `khatmahCanFinish`). Worked out once.
  const finishDay = plan && khatmahCanFinish(plan, clock) ? khatmahFinishTarget(plan, clock).day : null;
  // And the same thing in pages, of the muṣḥaf this reader is in — see
  // `khatmahPages`. A page is the unit a reader plans in; an ayah count
  // is a number nobody can picture.
  const pages = plan ? khatmahPages(plan, quran.prefs.riwayah, clock) : null;
  const daysLeft = plan ? khatmahDaysLeft(plan, clock) : 0;
  /**
   * THE ONE NUMBER ON THIS CARD THAT IS THE CALENDAR'S (issue #53).
   *
   * `daysLeft` counts PORTIONS remaining, not days until a date — a plan
   * is a duration here, and skipping a day does not spend one. That is
   * deliberate and it is why nothing re-cuts itself at midnight. But the
   * card said "18 days left" on a plan whose thirtieth day falls in
   * fourteen, and a reader has no way to hear that as anything but a
   * countdown, so it read as a frozen counter rather than a different
   * question being answered.
   *
   * The deficit was already computed and already on the WIDGET. It just
   * never reached the screen the reader is looking at, which left the
   * widget the more honest of the two surfaces.
   */
  const behindPages = plan ? khatmahBehindBy(plan, clock) : 0;
  /**
   * THE DEADLINE MODE'S OWN NUMBERS (issue #53).
   *
   * `deadline` is the plan's mode: with one, `daysLeft` above is already
   * the calendar's answer and `behindPages` is deliberately zero — the
   * missed reading is inside today's quota rather than beside it. What
   * the card adds here is the pace itself, which is the same fact said
   * forwards, and the date it is paced to.
   */
  const deadline = plan ? khatmahDeadline(plan) : null;
  /**
   * In the reader's OWN muṣḥaf, like every other page count on this card.
   * The cut behind them is made in Ḥafṣ pages and does not move when the
   * riwayah does; these two are the sentence about it, and a sentence
   * counting Ḥafṣ pages at someone reading Warsh is quietly wrong by a
   * page here and there all the way down the book.
   */
  const perDayPages =
    plan && deadline ? khatmahPerDayPages(plan, clock, quran.prefs.riwayah) : 0;
  const unreadPages = plan
    ? khatmahUnreadPages(plan, quran.prefs.riwayah)
    : totalPagesForRiwayah(quran.prefs.riwayah);
  // Asked of the DATE. `daysLeft` is zero for a finished khatmah too, and
  // deriving it from that told a reader who had just completed one that
  // they were late for it.
  const deadlinePassed = plan != null && khatmahDatePassed(plan, clock);
  /**
   * WHEN THE PACE HAS OUTGROWN THE READER, SAY SO — AND OFFER A DATE.
   *
   * The rule, and the reason there are two halves to it, is with
   * `khatmahPaceOutgrown`: a plan being kept must never trigger it, and a
   * plan that never fitted should be caught early rather than at the end.
   * All this line does is decide whether to say it.
   */
  const paceOutgrown =
    plan != null && !deadlinePassed && khatmahPaceOutgrown(plan, clock);
  const deadlineLabel = useMemo(
    () => (deadline ? formatDeadline(deadline, i18n.language) : ''),
    [deadline, i18n.language],
  );
  // The reach, like the rest of the card: the bar must not wind back to a
  // hole the card is separately offering to send the reader to.
  const readAyahs = plan ? khatmahReachAyah(plan) : 0;
  if (!plan || !pages || !day) return null;

  // The day "done" would finish, in calendar terms — a plan's day number
  // says nothing on its own. Not counted from the plan's birthday: a
  // re-paced plan's day numbers were recut, and counting them from the
  // start would call tomorrow today.
  const markNext =
    day.done && finishDay != null
      ? t('quran.khatmahMarkNext', {
          day: finishDay,
          when: formatDayWhen(
            khatmahDayWhen(khatmahDayAnchor(plan), finishDay, clock),
            (key: string, opts: { defaultValue: string }) => t(key, opts) as string,
            i18n.language,
          ),
          defaultValue: '✓ Finish day {{day}} ({{when}}) too',
        }).replace(/^✓\s*/, '')
      : null;
  const { gap } = door;
  const gapText = gap
    ? gap.oneDay
      ? t('quran.khatmahGap', {
          defaultValue: '{{count}} pages unread on day {{day}}',
          count: gap.pages,
          day: gap.day,
        })
      : t('quran.khatmahGapMany', { defaultValue: '{{count}} pages unread behind you', count: gap.pages })
    : '';
  // Nothing ahead, holes behind: the row leads to them, and a second line
  // about them would say it twice.
  const onlyGaps = gap?.onlyLeft === true;
  const page = t('home.pageNumber', { defaultValue: 'page {{page}}', page: door.target.page });
  const title = onlyGaps
    ? t('quran.khatmahFinishGaps', 'Finish the pages you skipped')
    : day.done
      ? t('home.readingDone', "Today's reading done")
      : t('quran.continueKhatmah', 'Continue khatmah');
  const sub = (
    onlyGaps
      ? [gapText]
      : day.done
        ? [
            t('home.khatmahDaysToGo', { defaultValue: '{{count}} days to go', count: door.daysToGo }),
            pages.extraToday > 0
              ? t('quran.khatmahExtraPages', { defaultValue: '+{{count}} pages extra', count: pages.extraToday })
              : null,
          ]
        : [
            t('quran.khatmahPagesLeftToday', {
              defaultValue: '{{count}} pages left today',
              count: Math.max(1, pages.leftToday),
            }),
            page,
          ]
  )
    .filter(Boolean)
    .join(' · ');
  /**
   * AFTER A BREAK, A WAY ON AND NOT A DEBT. "462 pages behind" is true and
   * no use to anyone: past four days' reading the row says instead where the
   * reading goes on and when it would then end, and a tap paces the plan from
   * today. The portions stay the size they were.
   */
  const perDay = Math.max(1, pages.remaining / Math.max(1, daysLeft));
  const startAgain =
    behindPages > perDay * 4 && !deadline && !onlyGaps
      ? t('quran.khatmahStartAgain', {
          page: door.target.page,
          date: formatDeadline(localYmd(clock + (daysLeft - 1) * 86_400_000), i18n.language),
        })
      : null;
  // Only when there IS a deficit: a reader on schedule does not need telling
  // they are not behind. A deadline plan never has one — the pace moved.
  const warning = deadlinePassed
    ? t('quran.khatmahDatePassed', { defaultValue: 'Date passed — {{count}} pages left', count: unreadPages })
    : deadline && paceOutgrown
      ? t('quran.khatmahPaceNow', { defaultValue: 'That is {{count}} pages a day now.', count: perDayPages })
      : behindPages > 0 && startAgain == null
        ? t('quran.khatmahBehindPages', { defaultValue: '{{count}} pages behind', count: behindPages })
        : null;
  const notes = warning != null || startAgain != null || (gap != null && !onlyGaps);

  return (
    <>
      <DayRow
        icon={<QuranBookIcon color={palette.accentSolid} size={18} />}
        title={title}
        sub={sub}
        // The day's own portion; anything read past it is in the words.
        progress={day.done ? null : pct(day.read, day.length + day.extra) / 100}
        label={`${title} · ${sub} · ${page}`}
        onPress={() => onOpen(door.target)}
        divided={divided}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('quran.khatmahMore', 'More khatmah options')}
          onPress={() => setKhatmahMenuVisible(true)}
          hitSlop={{ top: 8, bottom: 8, left: 8 }} // rtl-safe: only makes the target larger
          style={styles.khatmahMore}>
          <MoreIcon size={17} color={palette.muted} />
        </Pressable>
        {/* Not when pressing would do nothing: with only skipped pages left
            the last portion is already read (`khatmahCanFinish`). Once the
            day is done, the day after it is finished from ⋯. */}
        {finishDay != null && !day.done ? (
          <DayTick
            ink={String(palette.accentSolid)}
            label={t('quran.khatmahMarkDone', {
              day: finishDay,
              defaultValue: "Mark day {{day}}'s reading done",
            })}
            onPress={finishKhatmahPortion}
          />
        ) : null}
      </DayRow>
      {notes ? (
        <View style={styles.notes}>
          {warning ? (
            <Text style={[styles.khatmahMeta, { color: palette.muted }]}>
              {warning}
              {deadline ? (
                <>
                  {' '}
                  <Text
                    accessibilityRole="button"
                    // Named for a screen reader, which cannot see that the
                    // sentence before it is about the pace.
                    accessibilityLabel={t(
                      'quran.khatmahMoveDateA11y',
                      'Change the date this khatmah is paced to',
                    )}
                    onPress={() => setPacingSheet({ kind: 'date' })}
                    style={{ color: palette.accentSolid }}>
                    {t('quran.khatmahMoveDate', 'Move the date?')}
                  </Text>
                </>
              ) : null}
            </Text>
          ) : null}
          {startAgain ? (
            <Pressable
              testID="khatmah-start-again"
              accessibilityRole="button"
              accessibilityHint={t('quran.khatmahStartAgainHelp')}
              hitSlop={8}
              onPress={() => setKhatmahDuration(daysLeft)}>
              <Text style={[styles.khatmahMeta, { color: palette.accentSolid }]}>{startAgain}</Text>
            </Pressable>
          ) : null}
          {gap && !onlyGaps ? (
            <Text style={[styles.khatmahMeta, { color: PAGE_TO_READ }]}>
              {gapText}{' '}
              <Text
                accessibilityRole="button"
                accessibilityLabel={
                  gap.oneDay
                    ? t('quran.khatmahGapOpen', {
                        defaultValue: 'Read the {{count}} pages left unread on day {{day}}',
                        count: gap.pages,
                        day: gap.day,
                      })
                    : t('quran.khatmahGapOpenMany', {
                        defaultValue: 'Read the {{count}} pages left unread behind you',
                        count: gap.pages,
                      })
                }
                onPress={() => onOpen(gap.target)}
                style={styles.gapGo}>
                {t('quran.khatmahGapGo', 'Go')}
              </Text>
            </Text>
          ) : null}
        </View>
      ) : null}

      {/* Khatmah reset menu (v2.7.28): today / whole plan / delete. */}
      <Modal
        visible={khatmahMenuVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setKhatmahMenuVisible(false)}>
        <Pressable
          style={[styles.menuBackdrop, { backgroundColor: palette.overlay }]}
          accessibilityLabel={t('common.close', 'Close')}
          onPress={() => setKhatmahMenuVisible(false)}
        />
        {/**
         * CENTRED IN THE SAFE AREA, NOT PINNED TO A NUMBER.
         *
         * This card had no vertical anchor at all. When the anchor moved
         * out of `menuCard` into `menuCardResting` — so the keyboard-lifted
         * sheets could take one or the other — the other two dialogs were
         * given it and this one was not, so it sat at the top of the
         * window with its title drawn through the clock and the camera.
         *
         * Not `menuCardResting` either: "a quarter of the way down" is a
         * guess about how tall the card is, and this one is the tallest in
         * the app — five rows, two lines each, at whatever text size the
         * reader has chosen. So it is centred between the status bar and
         * the home indicator, and the rows scroll if they ever do not fit.
         * `box-none` lets a tap beside the card reach the backdrop, which
         * is what closes it.
         */}
        <View
          pointerEvents="box-none"
          style={[
            styles.menuCentre,
            {
              paddingTop: insets.top + SPACING.lg,
              paddingBottom: insets.bottom + SPACING.lg,
              paddingLeft: 24 + sheetEdges.left, // rtl-safe: physical edges
              paddingRight: 24 + sheetEdges.right, // rtl-safe: physical edges
            },
          ]}>
        <View style={[styles.menuCardCentred, { backgroundColor: palette.card }]}>
          <Text style={[styles.menuTitle, { color: palette.text }]}>
            {/* Not only resets any more: the date this plan is paced to
                is changed from here too (issue #53). */}
            {t('quran.khatmahOptionsTitle', 'Khatmah options')}
          </Text>
          {/* The plan's account of itself: the book, and the days. */}
          <View style={styles.account}>
            {/* The book. The lighter run at its end is reading done past
                the day's portion — the accent at less strength, not a
                second colour (redesign-plan P6). */}
            <View style={[styles.khatmahTrack, { backgroundColor: palette.accentBg }]}>
              <View
                style={[
                  styles.khatmahFill,
                  {
                    backgroundColor: palette.accentSolid,
                    width: `${pct(readAyahs - day.extra, KHATMAH_TOTAL_AYAHS)}%`,
                  },
                ]}
              />
              <View
                style={[
                  styles.khatmahFill,
                  styles.khatmahFillExtra,
                  {
                    backgroundColor: palette.accentSolid,
                    width: `${pct(day.extra, KHATMAH_TOTAL_AYAHS)}%`,
                  },
                ]}
              />
            </View>
              <Text style={[styles.khatmahMeta, { color: palette.muted }]}>
                {[
                  // A deadline plan counts DAYS to the date; a duration
                  // plan counts the portions it has left, which is a
                  // different question and reads the same way (#53).
                  deadlinePassed
                    ? t('quran.khatmahDatePassed', {
                        defaultValue: 'Date passed — {{count}} pages left',
                        count: unreadPages,
                      })
                    : t('quran.khatmahDaysLeft', {
                        defaultValue: '{{count}} days of reading left',
                        count: daysLeft,
                      }),
                  deadline && !deadlinePassed
                    ? t('quran.khatmahByDate', {
                        defaultValue: 'by {{date}}',
                        date: deadlineLabel,
                      })
                    : null,
                  // Only when there IS a deficit: a reader on schedule
                  // does not need telling they are not behind. A deadline
                  // plan never has one — the pace moved instead.
                  behindPages > 0 && startAgain == null
                    ? t('quran.khatmahBehindPages', {
                        defaultValue: '{{count}} pages behind',
                        count: behindPages,
                      })
                    : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            {/* Pages, not ayahs. The bar above is drawn from the ayah
                count because that is what progress is KEPT in and what
                every riwayah agrees on; the sentence under it is for a
                person, and a person plans in pages. */}
            <Text style={[styles.khatmahMeta, { color: palette.muted }]}>
              {t('quran.khatmahPageProgress', {
                defaultValue:
                  '{{pages}} pages left · day {{day}} of {{days}}',
                pages: pages.remaining,
                day: day.portion.day,
                // The plan's length, which on a deadline plan is the
                // calendar's and not the number it was made with.
                days: khatmahPlanDays(plan),
              })}
            </Text>

            {/* THE PACE, on a plan that has a date to keep (#53): said
                forwards, as what each day asks for, not as a debt. */}
            {deadline && !deadlinePassed ? (
              <Text style={[styles.khatmahMeta, { color: palette.muted }]}>
                {t('quran.khatmahPerDayToFinish', {
                  defaultValue: '{{count}} pages a day to finish on time',
                  count: perDayPages,
                })}
              </Text>
            ) : null}
          </View>
          <ScrollView
            style={styles.menuRows}
            contentContainerStyle={styles.menuRowsContent}
            bounces={false}>
          {(
            [
              ...(markNext ? [[markNext, null, finishKhatmahPortion, false]] : []),
              [
                t('quran.khatmahPrevDay', '‹ Previous day').replace(/^‹\s*/, ''),
                t(
                  'quran.khatmahPrevDayHelp',
                  "Undo today's mark and step back to the previous day's portion.",
                ),
                () => stepKhatmahBack(),
                false,
              ],
              [
                t('quran.khatmahPacingTitle', 'How it is paced'),
                /* What it is paced by NOW, and the other way it could be
                   — the row is the switch as much as it is the setting,
                   so it names both. */
                deadline
                  ? t('quran.khatmahPacingDateHelp', {
                      defaultValue:
                        'By {{date}} — what is left is re-cut every morning. Move it, or go back to a number of days.',
                      date: deadlineLabel,
                    })
                  : t('quran.khatmahPacingDaysHelp', {
                      defaultValue:
                        'A length rather than a date, so the portions wait for you. Change it, or finish by a date instead.',
                    }),
                () => setPacingSheet({ kind: deadline ? 'date' : 'days' }),
                false,
              ],
              [
                t('quran.khatmahResetToday', "Reset today's reading"),
                t(
                  'quran.khatmahResetTodayHelp',
                  'Rewinds only the pages recorded today.',
                ),
                () => resetKhatmahToday(),
                false,
              ],
              [
                t('quran.khatmahResetAll', 'Restart the khatmah'),
                t(
                  'quran.khatmahResetAllHelp',
                  'Back to where the plan began, with a fresh schedule.',
                ),
                () => resetKhatmahAll(),
                false,
              ],
              [
                t('quran.khatmahDelete', 'Delete the khatmah'),
                t('quran.khatmahDeleteHelp', 'Removes the plan entirely.'),
                () => {
                  const p = activeKhatmah(quran);
                  if (p) abandonKhatmah(p.id);
                },
                true,
              ],
            ] as Array<[string, string | null, () => void, boolean]>
          ).map(([label, help, action, destructive]) => (
            <Pressable
              key={label}
              accessibilityRole="button"
              accessibilityLabel={label}
              onPress={() => {
                setKhatmahMenuVisible(false);
                action();
              }}
              style={[styles.menuRow, { borderColor: palette.border }]}>
              <Text
                style={{
                  color: destructive ? palette.danger : palette.text,
                  fontWeight: '400',
                  fontSize: TYPE.callout.fontSize,
                }}>
                {label}
              </Text>
              {help ? (
                <Text style={{ color: palette.muted, fontSize: TYPE.label.fontSize, marginTop: 2 }}>
                  {help}
                </Text>
              ) : null}
            </Pressable>
          ))}
          </ScrollView>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.cancel', 'Cancel')}
            onPress={() => setKhatmahMenuVisible(false)}
            style={styles.menuCancel}>
            <Text style={{ color: palette.accentSolid, fontWeight: '500' }}>
              {t('common.cancel', 'Cancel')}
            </Text>
          </Pressable>
        </View>
        </View>
      </Modal>

      {/* MOUNTED ONLY WHILE IT IS OPEN, and that is load-bearing: the
          sheet seeds its date from the plan's current one in `useState`,
          which runs when the component mounts. Left mounted with the
          screen it would have seeded on a screen that had no plan yet,
          and re-opening it on a dated plan would offer a date a month out
          instead of the one the reader already chose. */}
      {pacingSheet ? (
      <KhatmahPacingSheet
        visible
        mode="change"
        initialKind={pacingSheet.kind}
        current={deadline}
        // A plan being re-paced opens on the reading it has left, so the
        // first thing the reader sees is what they are changing FROM.
        currentDays={daysLeft}
        unreadPages={unreadPages}
        onClose={() => setPacingSheet(null)}
        onChoose={choice => {
          setPacingSheet(null);
          /**
           * "What is left should take this many days": the store solves
           * for the length that leaves the reader those days
           * (`setKhatmahDuration`); a date moves the deadline.
           */
          if (choice.kind === 'days') setKhatmahDuration(choice.days);
          else setKhatmahDeadline(choice.deadline);
        }}
      />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  account: { gap: SPACING.xs },
  // Under the row's text, past its icon.
  notes: {
    gap: SPACING.xs,
    paddingStart: SPACING.md + 36 + SPACING.md,
    paddingEnd: SPACING.md,
    paddingBottom: SPACING.md,
  },
  gapGo: { fontWeight: '500' },
  khatmahMeta: { fontSize: TYPE.footnote.fontSize, fontVariant: ['tabular-nums'] },
  khatmahTrack: {
    flexDirection: 'row',
    height: 6,
    borderRadius: RADIUS.xs,
    overflow: 'hidden',
    marginBottom: SPACING.xs,
  },
  khatmahFill: { height: '100%' },
  khatmahFillExtra: { opacity: 0.45 },
  khatmahMore: { width: 28, height: 36, alignItems: 'center', justifyContent: 'center' },
  khatmahMoreGlyph: { fontSize: TYPE.title3.fontSize, fontWeight: '500', lineHeight: 20 },
  menuBackdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  menuCentre: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    // rtl-safe: symmetric on both edges, the same 24 the pinned cards use
    paddingHorizontal: 24,
  },
  menuCardCentred: {
    maxHeight: '100%',
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  menuRows: { flexGrow: 0, flexShrink: 1 },
  // The last row's edge, which a scroll view cuts at its own.
  menuRowsContent: { gap: SPACING.md, paddingBottom: 2 },
  menuTitle: { fontSize: TYPE.title3.fontSize, fontWeight: '500', marginBottom: SPACING.xs },
  menuRow: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.lg,
  },
  menuCancel: { alignItems: 'center', paddingVertical: SPACING.sm },
});
