/**
 * The two doors back into the Qur'an — issue #41.
 *
 * One row per door, and a door only when it is true: the khatmah's next
 * page while a plan runs, and the reading marker when the reader has one
 * of their own (`selectQuranCardState` says which). Both, when both — a
 * reader who keeps a khatmah and reads Al-Kahf on Fridays has two places
 * to go back to, and until this the card offered one and called it
 * "Continue" without saying which.
 *
 * Drawn on Home's card and at the top of the Qur'an tab from this one
 * component, so the two screens cannot say different things about where
 * "Continue" leads. The shell — glass on Home, a card on the tab — is the
 * caller's; this is the rows.
 *
 * ── ONE ROW OF HEIGHT ON TODAY ────────────────────────────────────────
 *
 * Today is one screen, and the card sits under a table that fills it:
 * every point of height here is a point the hero gives up, and a second
 * door as a second ROW pushed the card under the tab bar on a phone. So
 * on Today the two doors stand side by side (`layout="columns"`), each
 * half the width — a title, a line under it — and the card is as tall
 * with two doors as with one. The Qur'an tab has the room and stacks
 * them, with the page number and the plan's bar.
 *
 * ── THE REFERENCE IS NEVER CUT ────────────────────────────────────────
 *
 * The reporter's second complaint: "some surah have long name and we
 * can't see the verse we are at". The line was one string, and the
 * ellipsis fell on its end, which is where the number was. The surah's
 * name is the part that may shrink; `2:19 · page 5` is set after it in
 * its own text and keeps its width, so the one thing the row is for is
 * the one thing that cannot disappear.
 */
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppPalette } from '../hooks/useAppPalette';
import { HifzIcon, QuranBookIcon } from '../theme/icons';
import { HIFZ_COLOR } from './hifz';
import { TABULAR_MAX_FONT_SCALE } from '../theme/textScale';
import { RADIUS, SPACING } from '../theme/tokens';
import { TYPE, labelLine } from '../theme/typography';
import { findSurah } from './quran';
import { surahName } from './surahName';
import { BOOKMARK_COLORS, READING_COLOR } from './quranState';
import type { LastRead, QuranBookmark } from './quranTypes';
import type { KhatmahTarget } from './khatmahTarget';
import { PAGE_TO_READ } from './PageProgressMark';
import type { KhatmahGap } from './quranCardState';
import type { QuranCardKhatmah, QuranCardState } from './quranCardState';

type Props = {
  state: QuranCardState;
  onOpenKhatmah: (target: KhatmahTarget) => void;
  onOpenReading: (marker: LastRead) => void;
  /** A bookmark's door — the starred one on Home, the shortcuts on the tab. */
  onOpenBookmark: (bookmark: QuranBookmark) => void;
  /** The Qur'an index — where "Start reading" and the khatmah offer go. */
  onOpenQuran: () => void;
  /**
   * The day's hifz revision (#121) — a door on Home while portions are
   * due. Not given by the Qur'an tab, which has the revision itself.
   */
  onOpenHifz?: () => void;
  /**
   * Draw the way in when there is no door yet. Home wants it — the card
   * never disappears — and the Qur'an tab does not: it IS the way in.
   */
  showStart?: boolean;
  /** Two doors side by side (Today) or one under the other (the tab). */
  layout?: 'stack' | 'columns';
  /**
   * One line per door. The tab stacks up to three rows and then some —
   * the khatmah, the marker, the bookmarks the reader put there — and
   * three two-line rows with a bar under one of them was a card as tall
   * as the list it sat on. Dense, a row is its icon, its title, what it
   * is about, and its page, on one line; the khatmah's bar goes, since
   * the line already says the day and what is left of it.
   */
  dense?: boolean;
};

function ProgressBar({ value, color }: { value: number; color: string }) {
  const { palette } = useAppPalette();
  return (
    <View style={[styles.track, { backgroundColor: palette.controlBg }]}>
      <View
        style={[
          styles.fill,
          {
            backgroundColor: color,
            width: `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%`,
          },
        ]}
      />
    </View>
  );
}

function Door({
  label,
  onPress,
  children,
  divided,
  column,
  dense,
}: {
  label: string;
  onPress: () => void;
  children: React.ReactNode;
  divided?: boolean;
  /** Half the width, beside another door; the divider is then a vertical rule. */
  column?: boolean;
  dense?: boolean;
}) {
  const { palette } = useAppPalette();
  const rule = palette.border ?? palette.muted;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }: { pressed: boolean }) => [
        styles.door,
        column && styles.column,
        // After the column's own spacing: a dense door keeps its icon's gap.
        dense && styles.doorDense,
        divided && !column && [styles.divided, { borderTopColor: rule }],
        divided && column && [styles.dividedColumn, { borderStartColor: rule }],
        pressed && { opacity: 0.75 },
      ]}>
      {children}
    </Pressable>
  );
}

/**
 * THE PAGES LEFT BEHIND, AND THE WAY BACK TO THEM.
 *
 * A khatmah no longer stalls on a hole — reading on is credited while
 * unread pages sit behind the reader (`khatmahCreditWindow`). That is the
 * right trade, but it means the plan can reach its last page with pages
 * in it nobody read, so the hole has to say so, and saying "4 pages
 * unread on day 1" without a way there is a chore rather than an offer.
 *
 * Its own pressable, INSIDE the door: the door continues the khatmah and
 * this goes somewhere else, so one tap target could not mean both. Drawn
 * only when there is a hole, which is the uncommon case.
 */
function GapRow({
  gap,
  label,
  onPress,
}: {
  gap: KhatmahGap;
  label: string;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Pressable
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
      hitSlop={6}
      onPress={onPress}
      style={styles.gapRow}>
      <View style={[styles.gapDot, { borderColor: PAGE_TO_READ }]} />
      <Text
        style={[styles.gapLabel, { color: PAGE_TO_READ }]}
        numberOfLines={1}>
        {/* Holes come in sets, and a set can straddle days: the count is
            every unread page behind the reader, and the day is named only
            while they all belong to it. */}
        {label}
      </Text>
      <Text style={[styles.gapGo, { color: PAGE_TO_READ }]}>
        {t('quran.khatmahGapGo', 'Go')}
      </Text>
    </Pressable>
  );
}

/**
 * A door's one dense line: title, then what it is about, then the page —
 * the title and the page keep their width, the middle shrinks. The
 * reference is never cut: `name` is the part that may shrink, `ref` is
 * set after it in its own text.
 */
function DenseLine({
  icon,
  title,
  name,
  reference,
  page,
  pageColor,
  titleColor,
  half = false,
}: {
  icon: React.ReactNode;
  title: string;
  name: string;
  reference?: string;
  page: number;
  pageColor: string;
  titleColor?: string;
  /**
   * Half the width, beside another door (Today on a short screen, the
   * Duo's cover). The line keeps its title and its page; what it is about
   * goes, since half a row cannot hold all three and the reference ran
   * into the page number. The title is then the one word that tells the two
   * apart: side by side both read "Continue…".
   */
  half?: boolean;
}) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  return (
    <>
      {icon}
      <View style={styles.denseBody}>
        <Text
          style={[styles.denseTitle, { color: titleColor ?? palette.text }]}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          numberOfLines={1}>
          {title}
        </Text>
        {half ? null : (
          <Text
            style={[styles.denseName, { color: palette.muted }]}
            numberOfLines={1}>
            {name}
          </Text>
        )}
        {reference && !half ? (
          <Text
            style={[styles.denseRef, { color: palette.muted }]}
            maxFontSizeMultiplier={TABULAR_MAX_FONT_SCALE}>
            {reference}
          </Text>
        ) : null}
      </View>
      <Text
        style={[styles.trailing, { color: pageColor }]}
        maxFontSizeMultiplier={TABULAR_MAX_FONT_SCALE}>
        {half ? page : t('home.pageNumber', { defaultValue: 'page {{page}}', page })}
      </Text>
    </>
  );
}

function KhatmahDoor({
  khatmah,
  divided,
  column,
  dense,
  onPress,
  onOpenGap,
}: {
  khatmah: QuranCardKhatmah;
  divided?: boolean;
  column?: boolean;
  dense?: boolean;
  onPress: () => void;
  onOpenGap: () => void;
}) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  /**
   * NOTHING AHEAD, HOLES BEHIND — the end of a khatmah read out of order.
   *
   * The plan is live (holes keep it from completing) and there is no
   * forward page, so "Continue khatmah · Today's reading done · 53 days
   * to go" would be three true-sounding things about a book that is read
   * but for two pages. The door says what is actually left and leads
   * there; the row inside it would be the same sentence twice.
   */
  const onlyGaps = khatmah.gap?.onlyLeft === true;
  const gapText = khatmah.gap
    ? khatmah.gap.oneDay
      ? t('quran.khatmahGap', {
          defaultValue: '{{count}} pages unread on day {{day}}',
          count: khatmah.gap.pages,
          day: khatmah.gap.day,
        })
      : t('quran.khatmahGapMany', {
          defaultValue: '{{count}} pages unread behind you',
          count: khatmah.gap.pages,
        })
    : '';
  const title = onlyGaps
    ? t('quran.khatmahFinishGaps', 'Finish the pages you skipped')
    : khatmah.done
      ? t('home.readingDone', "Today's reading done")
      : t('quran.continueKhatmah', 'Continue khatmah');
  const left = onlyGaps
    ? gapText
    : khatmah.done
      ? t('home.khatmahDaysToGo', {
          defaultValue: '{{count}} days to go',
          count: khatmah.daysToGo,
        })
      : t('home.pagesLeftToday', {
          defaultValue: '{{count}} pages left today',
          count: khatmah.pagesLeftToday,
        });
  if (dense) {
    return (
      // Beside the reading door the wrapper is the column, so it takes its
      // half: a wrapper sized to its content gave the line inside nothing,
      // and the door read as an icon and a page number.
      <View style={column ? styles.columnWrap : undefined}>
        <Door label={title} onPress={onPress} divided={divided} column={column} dense>
          <DenseLine
            icon={<QuranBookIcon color={palette.accentSolid} size={16} />}
            title={column ? t('quran.khatmah') : title}
            // What is left today, and no day count: the plan's own card
            // sits right under this line on the tab and says the day.
            name={left}
            page={khatmah.target.page}
            pageColor={palette.accentSolid}
            half={column}
          />
        </Door>
        {khatmah.gap && !onlyGaps ? (
          <View style={styles.denseGap}>
            <GapRow gap={khatmah.gap} label={gapText} onPress={onOpenGap} />
          </View>
        ) : null}
      </View>
    );
  }
  return (
    <Door label={title} onPress={onPress} divided={divided} column={column}>
      {column ? null : <QuranBookIcon color={palette.accentSolid} size={20} />}
      <View style={styles.body}>
        <View style={[styles.titleRow, column && styles.titleRowColumn]}>
          {column ? <View style={[styles.dot, { backgroundColor: palette.accentSolid }]} /> : null}
          <Text style={[styles.title, { color: palette.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
            {title}
          </Text>
          {column ? null : (
            <Text
              style={[styles.trailing, { color: palette.accent }]}
              maxFontSizeMultiplier={TABULAR_MAX_FONT_SCALE}>
              {t('home.pageNumber', {
                defaultValue: 'page {{page}}',
                page: khatmah.target.page,
              })}
            </Text>
          )}
        </View>
        <Text
          style={[styles.subtitle, { color: palette.muted }]}
          numberOfLines={1}
          maxFontSizeMultiplier={TABULAR_MAX_FONT_SCALE}>
          {column || onlyGaps
            ? left
            : `${t('home.khatmahDay', {
                defaultValue: 'Khatmah day {{day}} of {{total}}',
                day: khatmah.dayNumber,
                total: khatmah.targetDays,
              })} · ${left}`}
        </Text>
        <ProgressBar value={khatmah.progress} color={palette.accentSolid} />
        {khatmah.gap && !onlyGaps ? (
          <GapRow gap={khatmah.gap} label={gapText} onPress={onOpenGap} />
        ) : null}
      </View>
    </Door>
  );
}

function ReadingDoor({
  marker,
  divided,
  column,
  dense,
  onPress,
}: {
  marker: LastRead;
  divided?: boolean;
  column?: boolean;
  dense?: boolean;
  onPress: () => void;
}) {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — surahName() (i18n.language  [src/i18n/index.ts)
  // (tools/compiler-impure.ts; babel.reactCompiler.js has why that matters).
  'use no memo';
  const { t, i18n } = useTranslation();
  const { palette } = useAppPalette();
  const meta = findSurah(marker.surah);
  const name = meta ? surahName(meta, i18n.language) : '';
  const title = t('quran.continueReading', 'Continue reading');
  if (dense) {
    return (
      <Door
        label={`${title} · ${name} ${marker.surah}:${marker.ayah}`}
        onPress={onPress}
        divided={divided}
        column={column}
        dense>
        <DenseLine
          icon={<QuranBookIcon color={READING_COLOR} size={16} />}
          title={column ? t('quran.readingMarkerLabel') : title}
          name={name}
          reference={` · ${marker.surah}:${marker.ayah}`}
          page={marker.page}
          pageColor={READING_COLOR}
          half={column}
        />
      </Door>
    );
  }
  return (
    <Door
      label={`${title} · ${name} ${marker.surah}:${marker.ayah}`}
      onPress={onPress}
      divided={divided}
      column={column}>
      {column ? null : <QuranBookIcon color={READING_COLOR} size={20} />}
      <View style={styles.body}>
        <View style={[styles.titleRow, column && styles.titleRowColumn]}>
          {column ? <View style={[styles.dot, { backgroundColor: READING_COLOR }]} /> : null}
          <Text style={[styles.title, { color: palette.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
            {title}
          </Text>
          {column ? null : (
            <Text
              style={[styles.trailing, { color: READING_COLOR }]}
              maxFontSizeMultiplier={TABULAR_MAX_FONT_SCALE}>
              {t('home.pageNumber', {
                defaultValue: 'page {{page}}',
                page: marker.page,
              })}
            </Text>
          )}
        </View>
        <View style={styles.subtitleRow}>
          <Text
            style={[styles.subtitle, styles.shrinks, { color: palette.muted }]}
            numberOfLines={1}>
            {name}
          </Text>
          <Text
            style={[styles.subtitle, { color: palette.muted }]}
            maxFontSizeMultiplier={TABULAR_MAX_FONT_SCALE}>
            {` · ${marker.surah}:${marker.ayah}`}
          </Text>
        </View>
      </View>
    </Door>
  );
}

/**
 * A kept place, as a door. On the tab it is one of the shortcuts under
 * "Continue reading"; on Home it is the starred bookmark in the slot the
 * khatmah would take. In the bookmark's own colour, so the row says which
 * of the reader's places it is before the name is read.
 */
function BookmarkDoor({
  bookmark,
  divided,
  column,
  dense,
  onPress,
}: {
  bookmark: QuranBookmark;
  divided?: boolean;
  column?: boolean;
  dense?: boolean;
  onPress: () => void;
}) {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — surahName() (i18n.language  [src/i18n/index.ts)
  // (tools/compiler-impure.ts; babel.reactCompiler.js has why that matters).
  'use no memo';
  const { t, i18n } = useTranslation();
  const { palette } = useAppPalette();
  const meta = findSurah(bookmark.surah);
  const name = meta ? surahName(meta, i18n.language) : '';
  const color = BOOKMARK_COLORS[bookmark.color];
  const title = t('quran.bookmarkDoor', 'Bookmark');
  if (dense) {
    return (
      <Door
        label={`${title} · ${name} ${bookmark.surah}:${bookmark.ayah}`}
        onPress={onPress}
        divided={divided}
        column={column}
        dense>
        <DenseLine
          icon={<QuranBookIcon color={color} size={16} />}
          title={title}
          name={name}
          reference={` · ${bookmark.surah}:${bookmark.ayah}`}
          page={bookmark.page}
          pageColor={color}
          half={column}
        />
      </Door>
    );
  }
  return (
    <Door
      label={`${title} · ${name} ${bookmark.surah}:${bookmark.ayah}`}
      onPress={onPress}
      divided={divided}
      column={column}>
      {column ? null : <QuranBookIcon color={color} size={20} />}
      <View style={styles.body}>
        <View style={[styles.titleRow, column && styles.titleRowColumn]}>
          {column ? <View style={[styles.dot, { backgroundColor: color }]} /> : null}
          <Text style={[styles.title, { color: palette.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
            {column ? name : title}
          </Text>
          {column ? null : (
            <Text
              style={[styles.trailing, { color }]}
              maxFontSizeMultiplier={TABULAR_MAX_FONT_SCALE}>
              {t('home.pageNumber', {
                defaultValue: 'page {{page}}',
                page: bookmark.page,
              })}
            </Text>
          )}
        </View>
        <View style={styles.subtitleRow}>
          <Text
            style={[styles.subtitle, styles.shrinks, { color: palette.muted }]}
            numberOfLines={1}>
            {column ? title : name}
          </Text>
          <Text
            style={[styles.subtitle, { color: palette.muted }]}
            maxFontSizeMultiplier={TABULAR_MAX_FONT_SCALE}>
            {` · ${bookmark.surah}:${bookmark.ayah}`}
          </Text>
        </View>
      </View>
    </Door>
  );
}

/**
 * Nothing begun yet: the two ways in, in the grammar the two "Continue"
 * doors have once something is — a dot, a title, a line under it, side
 * by side. It was one door with a "Start a khatmah" chip in the trailing
 * slot: a button in a row of doors, and the one place on Home that drew
 * a pill. Both go to the Qur'an index, where reading and the khatmah's
 * set-up both begin.
 */
function StartDoor({
  onOpenQuran,
  dense,
}: {
  onOpenQuran: () => void;
  /**
   * Today on a short screen (the compact tier): one line each, the hint
   * gone. The two doors a new reader sees stayed two lines tall when
   * every other door went dense, and the page the budget had counted as
   * fitting scrolled by the difference (homeBudget's QURAN_TEXT.compact).
   */
  dense?: boolean;
}) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const read = t('home.startReading', 'Start reading');
  const plan = t('quran.startKhatmah', 'Start a khatmah');
  return (
    <View style={styles.columns}>
      <Door label={read} onPress={onOpenQuran} column dense={dense}>
        <View style={styles.body}>
          <View style={[styles.titleRow, styles.titleRowColumn]}>
            <View style={[styles.dot, { backgroundColor: READING_COLOR }]} />
            <Text style={[styles.title, dense && styles.denseTitle, { color: palette.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
              {read}
            </Text>
          </View>
          {dense ? null : (
            <Text style={[styles.subtitle, { color: palette.muted }]} numberOfLines={1}>
              {t('home.startReadingHint', 'Al-Fātiḥah, page 1')}
            </Text>
          )}
        </View>
      </Door>
      <Door label={plan} onPress={onOpenQuran} column divided dense={dense}>
        <View style={styles.body}>
          <View style={[styles.titleRow, styles.titleRowColumn]}>
            <View style={[styles.dot, { backgroundColor: palette.accentSolid }]} />
            <Text style={[styles.title, dense && styles.denseTitle, { color: palette.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
              {plan}
            </Text>
          </View>
          {dense ? null : (
            <Text style={[styles.subtitle, { color: palette.muted }]} numberOfLines={1}>
              {t('home.startKhatmahHint', 'The whole Qurʼan, at your pace')}
            </Text>
          )}
        </View>
      </Door>
    </View>
  );
}

/** Revise today — the way from Home to the day's hifz (#121). */
function HifzDoor({
  due,
  divided,
  column,
  dense,
  onPress,
}: {
  due: number;
  divided?: boolean;
  /** Half the width, beside "Continue reading" (Home, with no khatmah and no starred bookmark). */
  column?: boolean;
  /** With `column`: the one-line shape, as the door beside it is. */
  dense?: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const title = t('hifz.today', 'Revise today');
  const sub = t('hifz.portions', { defaultValue: '{{count}} portions', count: due });
  if (column && dense) {
    return (
      <Door label={`${title} · ${sub}`} onPress={onPress} divided={divided} column dense>
        <HifzIcon color={HIFZ_COLOR} size={16} />
        <View style={styles.denseBody}>
          <Text style={[styles.denseTitle, { color: palette.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
            {title}
          </Text>
        </View>
        <Text style={[styles.trailing, { color: HIFZ_COLOR }]} numberOfLines={1} maxFontSizeMultiplier={TABULAR_MAX_FONT_SCALE}>
          {sub}
        </Text>
      </Door>
    );
  }
  if (column) {
    // The column shape of the door beside it: a dot and the title, a line under.
    return (
      <Door label={`${title} · ${sub}`} onPress={onPress} divided={divided} column>
        <View style={styles.body}>
          <View style={[styles.titleRow, styles.titleRowColumn]}>
            <View style={[styles.dot, { backgroundColor: HIFZ_COLOR }]} />
            <Text style={[styles.title, { color: palette.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
              {title}
            </Text>
          </View>
          <View style={styles.subtitleRow}>
            <Text style={[styles.subtitle, styles.shrinks, { color: palette.muted }]} numberOfLines={1}>
              {sub}
            </Text>
          </View>
        </View>
      </Door>
    );
  }
  return (
    <Door label={`${title} · ${sub}`} onPress={onPress} divided={divided} dense>
      <HifzIcon color={HIFZ_COLOR} size={20} />
      <View style={styles.body}>
        <Text style={[styles.title, { color: palette.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
          {title}
          <Text style={{ color: palette.muted }}>{` · ${sub}`}</Text>
        </Text>
      </View>
    </Door>
  );
}

function ResumeDoorsImpl({
  state,
  onOpenKhatmah,
  onOpenReading,
  onOpenBookmark,
  onOpenQuran,
  onOpenHifz,
  showStart = false,
  layout = 'stack',
  dense = false,
}: Props) {
  const { khatmah, reading } = state;
  // The khatmah's slot: the plan while there is one, else the starred
  // bookmark (`homeBookmark` is null whenever a plan is live). Home's
  // slot; the tab draws the starred bookmark only if it is also a
  // shortcut, which is the reader's own choice.
  const starred = layout === 'columns' ? state.homeBookmark : null;
  // The tab's rows under "Continue reading". Never on Home.
  const shortcuts = layout === 'stack' ? state.shortcuts : [];
  const first = khatmah != null || starred != null;
  const hifz = onOpenHifz && state.hifzDue > 0 ? state.hifzDue : 0;
  if (!first && !reading && shortcuts.length === 0) {
    return (
      <>
        {showStart ? <StartDoor onOpenQuran={onOpenQuran} dense={dense} /> : null}
        {hifz && onOpenHifz ? <HifzDoor due={hifz} divided={showStart} onPress={onOpenHifz} /> : null}
      </>
    );
  }
  // HIFZ BESIDE "CONTINUE READING" (Home). With nothing in the khatmah's
  // slot — no plan, no starred bookmark — "Continue reading" was a row to
  // itself and "Revise today" a second row under it: two rows for two
  // doors that fit on one. The day's revision takes the empty slot's half.
  // With the slot taken, it is the full row under the pair, as it was: a
  // third column would cut all three to a word each.
  const hifzBeside = layout === 'columns' && !first && reading != null && hifz > 0 && !!onOpenHifz;
  // Side by side only when there are two: a lone door is a full row,
  // with its icon and its page, whichever screen it is on.
  const column = (layout === 'columns' && first && reading != null) || hifzBeside;
  let divided = false;
  const divide = () => {
    const d = divided;
    divided = true;
    return d;
  };
  const doors = (
    <>
      {khatmah ? (
        <KhatmahDoor
          khatmah={khatmah}
          column={column}
          dense={dense}
          divided={divide()}
          onPress={() => onOpenKhatmah(khatmah.target)}
          // The same door, a different page: it is the plan's reading, so
          // the visit is the plan's and the done-marks are drawn.
          onOpenGap={() =>
            khatmah.gap ? onOpenKhatmah(khatmah.gap.target) : undefined
          }
        />
      ) : starred ? (
        <BookmarkDoor
          bookmark={starred}
          column={column}
          dense={dense}
          divided={divide()}
          onPress={() => onOpenBookmark(starred)}
        />
      ) : null}
      {reading ? (
        <ReadingDoor
          marker={reading}
          divided={divide()}
          column={column}
          dense={dense}
          onPress={() => onOpenReading(reading)}
        />
      ) : null}
      {hifzBeside && onOpenHifz ? (
        <HifzDoor due={hifz} column dense={dense} divided={divide()} onPress={onOpenHifz} />
      ) : null}
      {shortcuts.map(b => (
        <BookmarkDoor
          key={b.id}
          bookmark={b}
          dense={dense}
          divided={divide()}
          onPress={() => onOpenBookmark(b)}
        />
      ))}
    </>
  );
  // Keyed on the density: the page turns dense and back as the room under
  // the table comes and goes (a player opening and closing over Today),
  // and a row laid out for one shape and updated in place into the other
  // kept the khatmah's door at its dense width — a dot beside a full-width
  // "Continue reading". Built fresh, each shape lays out from nothing.
  // A full dense row under the columns: a third column would have cut
  // all three to a word each.
  const hifzDoor =
    hifz && onOpenHifz && !hifzBeside ? <HifzDoor due={hifz} divided onPress={onOpenHifz} /> : null;
  return column ? (
    <>
      <View key={dense ? 'dense' : 'full'} style={styles.columns}>
        {doors}
      </View>
      {hifzDoor}
    </>
  ) : (
    <>
      {doors}
      {hifzDoor}
    </>
  );
}

export const ResumeDoors = memo(ResumeDoorsImpl);

const styles = StyleSheet.create({
  door: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
  },
  doorDense: { paddingVertical: SPACING.sm + 2, gap: SPACING.sm },
  denseBody: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'baseline' },
  denseTitle: { fontSize: TYPE.footnote.fontSize, ...labelLine(TYPE.footnote.fontSize), fontWeight: '400', flexShrink: 1 },
  denseName: { fontSize: TYPE.caption.fontSize, ...labelLine(TYPE.caption.fontSize), flexShrink: 1, marginStart: SPACING.sm },
  denseRef: { fontSize: TYPE.caption.fontSize, ...labelLine(TYPE.caption.fontSize) },
  denseGap: { paddingHorizontal: SPACING.lg, paddingBottom: SPACING.sm, marginTop: -SPACING.xs },
  divided: { borderTopWidth: StyleSheet.hairlineWidth },
  columns: { flexDirection: 'row', alignItems: 'stretch' },
  column: { flex: 1, minWidth: 0, gap: 0, paddingHorizontal: SPACING.md },
  columnWrap: { flex: 1, minWidth: 0 },
  dividedColumn: { borderStartWidth: StyleSheet.hairlineWidth },
  dot: { width: 8, height: 8, borderRadius: RADIUS.full, marginEnd: SPACING.xs },
  body: { flex: 1, minWidth: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'baseline', gap: SPACING.sm },
  titleRowColumn: { alignItems: 'center', gap: 0 },
  title: { fontSize: TYPE.callout.fontSize, ...labelLine(TYPE.callout.fontSize), fontWeight: '400', flex: 1 },
  trailing: { fontSize: TYPE.caption.fontSize, ...labelLine(TYPE.caption.fontSize), fontWeight: '400' },
  subtitleRow: { flexDirection: 'row', alignItems: 'baseline', marginTop: 1 },
  subtitle: { fontSize: TYPE.caption.fontSize, ...labelLine(TYPE.caption.fontSize, 1) },
  shrinks: { flexShrink: 1 },
  track: { height: 3, borderRadius: 2, marginTop: SPACING.sm, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 2 },
  gapRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    marginTop: SPACING.sm,
  },
  gapDot: { width: 8, height: 8, borderRadius: RADIUS.full, borderWidth: 1.5 },
  gapLabel: { fontSize: TYPE.caption.fontSize, fontWeight: '400', flexShrink: 1 },
  gapGo: { fontSize: TYPE.caption.fontSize, fontWeight: '500' },
});
