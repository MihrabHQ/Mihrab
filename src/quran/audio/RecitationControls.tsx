/**
 * Recitation controls — extracted from the old PlaybackSettingsSheet
 * (v2.7.28) so ALL recitation settings live inside the unified ayah
 * action sheet: reciter choice (searchable picker), per-surah offline
 * download, speed, memorization repeats, hide/reveal masking, and the
 * explicit range player.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppPalette } from '../../hooks/useAppPalette';
import { findSurah } from '../quran';
import { ayahCountForRiwayah, findPageForAyah, pageAyahSpan, pageMetaIn } from '../pages';
import { hydratePlayChoices, playChoiceFor, rememberPlayChoice } from './playChoice';
import { startRangePick } from './rangePick';
import { resolveRiwayah } from '../riwayat';
import { surahName } from '../surahName';
import { findReciter, isWholeSurah } from './reciters';
import { WholeSurahSurahRow } from './WholeSurahNotice';
import { ReadingVoiceHint } from './ReadingVoiceHint';
import { ReciterPickerSheet } from './ReciterPickerSheet';
import {
  deleteSurahAudio,
  surahAudioStatus,
  type SurahAudioStatus,
} from './audioStore';
import {
  cancelQuranDownload,
  isJobRunning,
  quranDownloadState,
  startQuranDownload,
  subscribeQuranDownload,
  type QuranDownloadState,
} from '../quranDownloadManager';
import { playAyahOnRepeat, playFromAyah, playRange, setPlaybackRate } from './playback';
import { setQuranPrefs, useQuranPrefs } from '../quranState';
import { RowAction, SectionHead, Segments, Stepper } from '../../components/controls';
import { RADIUS, SPACING } from '../../theme/tokens';
import { TYPE } from '../../theme/typography';
import { ChevronIcon } from '../../theme/icons';
import { IS_WEB_APP } from '../../config/webApp';

type Props = {
  /** Surah context for the range player + offline download. */
  surahNumber: number;
  /**
   * The ayah the sheet was opened on, when it was opened on one. The
   * range ends here: "1 to this ayah" is what a reader who tapped it
   * wants to hear — the page they just read, not the whole surah they
   * would then have to trim by hand.
   */
  ayah?: number;
  /**
   * Opened on a page of the muṣḥaf rather than on an āyah (PageListenSheet):
   * `ayah` is then its first one, and the page itself is the first choice.
   */
  page?: number;
  /** Called right before playback starts (to dismiss the host sheet). */
  onStartPlayback?: () => void;
  /**
   * A range whose two ends were tapped on the page (rangePick.ts): the
   * sheet opens on Range with it filled in.
   */
  presetRange?: AyahRange | null;
  /** Offer "Hide while reviewing" — only where it does something (the translation view). */
  showHideForReview?: boolean;
  /** On a sheet with more below it: the voice, its speed and its download are one row, opened by a tap. */
  folded?: boolean;
};

export type AyahRange = { from: number; to: number };

/**
 * What the two boxes mean: clamped to the surah, an empty or unreadable
 * "from" is 1, an empty "to" is the surah's end, and "to" never comes
 * before "from".
 */
export function parseAyahRange(fromText: string, toText: string, ayahs: number): AyahRange {
  const from = Math.max(1, Math.min(ayahs, Number(fromText) || 1));
  const to = Math.max(from, Math.min(ayahs, Number(toText) || ayahs));
  return { from, to };
}

/**
 * What Play plays. One choice and one button, where there were four
 * buttons that each played something different and settings that applied
 * to only some of them.
 */
export type PlayMode = 'page' | 'here' | 'ayah' | 'range' | 'surah';
/** "This ayah", how many times. 0 is until stopped. */
const AYAH_REPEATS = [1, 2, 3, 5, 0];

const RATES = [0.75, 1, 1.25, 1.5, 2];
const PAUSE_FACTORS = [0, 0.5, 1, 2];
const PLAY_MODES: PlayMode[] = ['here', 'ayah', 'range', 'surah'];
const PLAY_MODES_NO_AYAH: PlayMode[] = ['range', 'surah'];
const PLAY_MODES_PAGE: PlayMode[] = ['page', 'here', 'range', 'surah'];

export function RecitationControls({
  surahNumber,
  ayah,
  page,
  onStartPlayback,
  presetRange,
  showHideForReview = false,
  folded = false,
}: Props) {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — ayahCountForRiwayah() (pageCache); resolveRiwayah() (pageCache); surahName() (i18n.language  [src/i18n/index.ts); isJobRunning() (state); and 1 more
  // (tools/compiler-impure.ts; babel.reactCompiler.js has why that matters).
  'use no memo';
  const { t, i18n } = useTranslation();
  const { palette } = useAppPalette();
  const prefs = useQuranPrefs();
  const meta = findSurah(surahNumber);
  // The range is typed in the reader's numbering — Warsh's al-Māʾidah runs
  // to 122 — and the player turns it into files (issue #83).
  const ayahs = ayahCountForRiwayah(resolveRiwayah(prefs.riwayah), surahNumber);
  const surahLabel = meta ? surahName(meta, i18n.language) : '';

  const [voiceOpen, setVoiceOpen] = useState(false);
  const [reciterPickerVisible, setReciterPickerVisible] = useState(false);
  /**
   * How much of this surah is on disk — issue #30.
   *
   * A count rather than a boolean, because "partly downloaded" was the
   * state this row could not say and the state that made a downloaded
   * surah stop halfway through in aeroplane mode. Null while it is being
   * read, which is not the same as none.
   */
  const [status, setStatus] = useState<SurahAudioStatus | null>(null);
  /**
   * The download belongs to the app, not to this sheet.
   *
   * It used to live here: the handle was a ref and the cleanup cancelled
   * it, so closing the ayah sheet — or turning the phone, or tapping an
   * ayah — threw away however much of the surah had arrived, silently.
   * Nothing was in the shade either, so a download you could not see was
   * also a download you could not get back to.
   *
   * The manager runs it now (same place as the mushaf and the whole-
   * reciter download), which is what gives it the notification with the
   * progress bar and the strip across the top of the reader. This screen
   * only asks what is happening.
   */
  const [download, setDownload] = useState<QuranDownloadState>(
    quranDownloadState,
  );
  useEffect(() => subscribeQuranDownload(setDownload), []);
  const job = {
    kind: 'surah' as const,
    reciterId: prefs.reciterId,
    surah: surahNumber,
  };
  const downloading = isJobRunning(job);
  /** Something else has the pipe — one at a time, so neither is halved. */
  const busyElsewhere = download.running != null && !downloading;
  const dlProgress = download.progress;

  /**
   * Rough download size for this surah, stated before the tap.
   *
   * EveryAyah files are per-ayah MP3s at the reciter's bitrate; ~9 seconds
   * is a fair average ayah. This is deliberately an estimate — what matters
   * is whether the answer is "2 MB" or "40 MB" on a cellular connection,
   * and the row previously withheld even that.
   */
  const estimatedSize = useMemo(() => {
    const kbps = Number(/(\d+)kbps/.exec(findReciter(prefs.reciterId).folder)?.[1] ?? 128);
    const mb = ((meta?.ayahCount ?? 0) * 9 * kbps) / 8 / 1024;
    return mb >= 10 ? `${Math.round(mb)} MB` : `${mb.toFixed(1)} MB`;
  }, [meta?.ayahCount, prefs.reciterId]);

  const complete = status != null && status.missing.length === 0 && status.total > 0;
  const partial = status != null && status.have > 0 && status.missing.length > 0;

  /**
   * The ayahs of this surah on the page the tapped ayah is on.
   *
   * A range starts where the reader pointed and runs to the foot of that
   * page: a page is how recitation is portioned, and "1 to here" — what
   * this used to offer — was rarely what someone tapping ayah 20 meant.
   */
  const riwayahId = resolveRiwayah(prefs.riwayah);
  const tapped = ayah != null && ayah >= 1 ? Math.min(ayah, ayahs) : null;
  const pageSpan = useMemo(() => {
    if (tapped == null) return null;
    const meta = pageMetaIn(findPageForAyah(surahNumber, tapped, riwayahId), riwayahId);
    if (!meta) return null;
    const from = meta.start.surah === surahNumber ? meta.start.ayah : 1;
    // `end` is where the next page begins.
    const to = meta.end && meta.end.surah === surahNumber ? meta.end.ayah - 1 : ayahs;
    return { from: Math.max(1, Math.min(from, tapped)), to: Math.max(tapped, Math.min(ayahs, to)) };
  }, [tapped, surahNumber, riwayahId, ayahs]);
  const defaultFrom = tapped ?? 1;
  const defaultTo = pageSpan?.to ?? ayahs;
  const [fromText, setFromText] = useState(String(defaultFrom));
  const [toText, setToText] = useState(String(defaultTo));
  /** Round the range until stopped — one step past ten on the repeat count. */
  const [loopRange, setLoopRange] = useState(false);
  /** Has the reader chosen or typed anything? Then a remembered range arrives too late to apply. */
  const touched = useRef(false);
  // Opened on an ayah, the sheet offers what a reader most often wants of
  // it — carry on from here. Opened on a surah alone, only the two that
  // need no ayah are offered.
  const hasAyah = ayah != null && ayah >= 1;
  const [mode, setMode] = useState<PlayMode>(page != null ? 'page' : hasAyah ? 'here' : 'surah');
  const shownMode: PlayMode = !hasAyah && (mode === 'here' || mode === 'ayah') ? 'surah' : mode;
  /** "This ayah", how many times — for this sheet only; the saved repeats are the range's. */
  const [ayahRepeat, setAyahRepeat] = useState(1);
  /**
   * Which box is being typed in, and what it held before. Pressing a box
   * empties it — nobody wants to delete "286" before typing "12" — and
   * leaving it empty puts the old number back.
   */
  const [editing, setEditing] = useState<{ field: 'from' | 'to'; before: string } | null>(null);

  const refreshStatus = useRef<() => void>(() => undefined);
  useEffect(() => {
    let cancelled = false;
    const read = () => {
      void surahAudioStatus(prefs.reciterId, surahNumber).then(next => {
        if (!cancelled) setStatus(next);
      });
    };
    refreshStatus.current = read;
    read();
    return () => {
      cancelled = true;
      // Nothing is cancelled here any more. Leaving the sheet used to end
      // the download; the manager keeps it running, and this screen is
      // only one of the places it can be watched from.
    };
  }, [prefs.reciterId, surahNumber]);

  /**
   * Re-read the folder when a run ends, whichever screen it ended on.
   *
   * `download.running` going null is the moment the counts on this row
   * are wrong: a run that failed four ayahs should leave the row saying
   * four are missing, not claiming success.
   */
  useEffect(() => {
    if (download.running == null) refreshStatus.current();
  }, [download.running]);

  useEffect(() => {
    setFromText(String(defaultFrom));
    setToText(String(defaultTo));
    touched.current = false;
    // The range last played in this surah comes back when the sheet opens
    // inside it (or on the surah alone): the memoriser's 5–12, without
    // typing it again. Opened elsewhere in the surah, it is a new question.
    let cancelled = false;
    void hydratePlayChoices().then(() => {
      if (cancelled || touched.current) return;
      const last = playChoiceFor(surahNumber);
      if (!last || last.to > ayahs) return;
      if (tapped != null && (tapped < last.from || tapped > last.to)) return;
      // A page was asked for, and stays what Play plays; the range is there for the asking.
      if (page == null) setMode('range');
      setFromText(String(last.from));
      setToText(String(last.to));
    });
    return () => {
      cancelled = true;
    };
  }, [surahNumber, defaultFrom, defaultTo, tapped, ayahs, page]);

  // Both ends were tapped on the page: that is the range, whatever was
  // remembered. After the reset above, so it is what is left standing.
  const presetFrom = presetRange?.from ?? 0;
  const presetTo = presetRange?.to ?? 0;
  useEffect(() => {
    if (!presetFrom || !presetTo) return;
    touched.current = true;
    setMode('range');
    setFromText(String(Math.max(1, Math.min(ayahs, presetFrom))));
    setToText(String(Math.max(1, Math.min(ayahs, presetTo))));
  }, [presetFrom, presetTo, ayahs, surahNumber]);

  const rangeBox = (field: 'from' | 'to') => {
    const value = field === 'from' ? fromText : toText;
    const setValue = field === 'from' ? setFromText : setToText;
    const label =
      field === 'from' ? t('quran.fromAyah', 'From ayah') : t('quran.toAyah', 'To ayah');
    return (
      <View style={styles.rangeBox}>
        <Text style={[styles.rangeLabel, { color: palette.muted }]} numberOfLines={1}>
          {label}
        </Text>
        <TextInput
          testID={`recitation-range-${field}`}
          value={value}
          onChangeText={text => {
            touched.current = true;
            setValue(text.replace(/[^0-9]/g, ''));
          }}
          onFocus={() => {
            setEditing({ field, before: value });
            setValue('');
          }}
          onBlur={() => {
            const was = editing;
            setEditing(null);
            if (was?.field !== field) return;
            // Left empty: the number that was there comes back. Otherwise
            // what was typed is shown as it will be played (0 is 1, 999 is
            // the last ayah).
            const typed = value.trim();
            if (typed === '') {
              setValue(was.before);
              return;
            }
            // The end cannot come before the start: an end typed below it
            // becomes the start's ayah, and a start typed past the end
            // takes the end with it.
            const n = Math.max(1, Math.min(ayahs, Number(typed) || 1));
            if (field === 'to') {
              setToText(String(Math.max(n, parseAyahRange(fromText, '', ayahs).from)));
            } else {
              setFromText(String(n));
              if ((Number(toText) || ayahs) < n) setToText(String(n));
            }
          }}
          keyboardType="number-pad"
          inputMode="numeric"
          returnKeyType="done"
          maxLength={3}
          // While typing, the box shows what it will take: the start is
          // anywhere in the surah, the end anywhere from the start on.
          placeholder={
            editing?.field === field
              ? `${field === 'to' ? parseAyahRange(fromText, '', ayahs).from : 1}–${ayahs}`
              : undefined
          }
          placeholderTextColor={palette.muted}
          accessibilityLabel={label}
          style={[
            styles.rangeInput,
            {
              color: palette.text,
              borderColor: editing?.field === field ? palette.accentSolid : palette.border,
            },
          ]}
        />
      </View>
    );
  };

  /**
   * Download what is missing — which on a fresh surah is all of it, and
   * on a half-listened one is the gap.
   *
   * The queue is the missing ayahs rather than the whole surah, so the
   * number on screen is the work left rather than a count to 286 that
   * skips 282 of them instantly. Whatever it ends at, the folder is
   * re-read: a run that failed four ayahs should leave the row saying
   * four are missing, not claiming success or claiming nothing happened.
   */
  const startDownload = () => {
    if (downloading || busyElsewhere) return;
    if (!status || status.missing.length === 0) return;
    const refs = status.missing.map(ayah => ({ surah: surahNumber, ayah }));
    // The manager owns it from here: it posts the progress notification,
    // carries the strip at the top of the reader, and keeps going when
    // this sheet closes.
    startQuranDownload({ ...job, refs });
  };

  const removeDownload = () => {
    if (downloading) return;
    void deleteSurahAudio(prefs.reciterId, surahNumber).then(() =>
      refreshStatus.current(),
    );
  };

  const stepper = (
    label: string,
    value: number,
    onChange: (v: number) => void,
    min = 1,
    max = 10,
  ) => (
    <View style={styles.row}>
      <Text style={[styles.rowLabel, { color: palette.text }]}>{label}</Text>
      <Stepper
        value={`${value}×`}
        onDecrement={() => onChange(Math.max(min, value - 1))}
        onIncrement={() => onChange(Math.min(max, value + 1))}
        decrementLabel={`${label} −`}
        incrementLabel={`${label} +`}
        atMin={value <= min}
        atMax={value >= max}
        compact
      />
    </View>
  );

  const chipRow = <T extends number | string>(
    values: T[],
    selected: T,
    onSelect: (v: T) => void,
    format: (v: T) => string,
  ) => (
    <View style={styles.chips}>
      <Segments values={values} selected={selected} onSelect={onSelect} format={format} />
    </View>
  );

  const range = parseAyahRange(fromText, toText, ayahs);
  const rangeRepeats = loopRange || prefs.repeat.range > 1 || prefs.repeat.eachAyah > 1;
  const repeatLabel =
    shownMode === 'page'
      ? t('quran.repeatPage', 'Repeat the page')
      : shownMode === 'surah'
      ? t('quran.repeatSurah', 'Repeat the surah')
      : t('quran.repeatRange', 'Repeat the range');
  const rangeTimes = loopRange ? 0 : prefs.repeat.range;
  const pauseApplies =
    shownMode === 'ayah' ? ayahRepeat > 1 : shownMode !== 'here' && rangeRepeats;
  const times = (n: number) => (n === 0 ? ' · ∞' : n > 1 ? ` · ${n}×` : '');
  const playLabel =
    shownMode === 'page'
      ? t('quran.playPageN', { defaultValue: 'Play page {{page}}', page }) + times(rangeTimes)
      : shownMode === 'here'
      ? t('quran.playFromAyahN', { defaultValue: 'Play from ayah {{ayah}}', ayah })
      : shownMode === 'ayah'
        ? t('quran.playAyahN', { defaultValue: 'Play ayah {{ayah}}', ayah }) + times(ayahRepeat)
        : shownMode === 'range'
          ? t('quran.playRangeN', {
              defaultValue: 'Play {{from}}–{{to}}',
              from: range.from,
              to: range.to,
            }) + times(rangeTimes)
          : t('quran.playSurahN', { defaultValue: 'Play {{surah}}', surah: surahLabel }) +
            times(rangeTimes);
  const play = () => {
    onStartPlayback?.();
    if (shownMode === 'here' && ayah != null) {
      void playFromAyah(surahNumber, ayah);
      return;
    }
    if (shownMode === 'ayah' && ayah != null) {
      const ref = { surah: surahNumber, ayah };
      if (ayahRepeat === 0) void playAyahOnRepeat(surahNumber, ayah);
      else if (ayahRepeat === 1) void playRange(ref, ref, { useRepeats: false });
      else {
        void playRange(ref, ref, {
          repeat: { eachAyah: ayahRepeat, range: 1, pauseFactor: prefs.repeat.pauseFactor },
        });
      }
      return;
    }
    const { from, to } = shownMode === 'surah' ? { from: 1, to: ayahs } : range;
    // A page runs from one surah into the next where it holds the end of one.
    const whole = shownMode === 'page' && page != null ? pageAyahSpan(page, riwayahId) : null;
    if (shownMode === 'range') rememberPlayChoice(surahNumber, { mode: 'range', from, to });
    void playRange(
      whole?.from ?? { surah: surahNumber, ayah: from },
      whole?.to ?? { surah: surahNumber, ayah: to },
      loopRange
        ? {
            loop: true,
            repeat: {
              eachAyah: prefs.repeat.eachAyah,
              range: 1,
              pauseFactor: prefs.repeat.pauseFactor,
            },
          }
        : undefined,
    );
  };

  const reciter = findReciter(prefs.reciterId);
  const reciterLabel = i18n.language === 'ar' ? reciter.arabicName : reciter.name;

  return (
    <View>
      {/* What to play: one choice, then one button. */}
      <View style={styles.chips}>
        <Segments
          values={page != null ? PLAY_MODES_PAGE : hasAyah ? PLAY_MODES : PLAY_MODES_NO_AYAH}
          selected={shownMode}
          onSelect={m => {
            touched.current = true;
            setMode(m);
          }}
          accessibilityLabel={t('quran.playSection', 'Play')}
          format={m =>
            m === 'page'
              ? t('quran.playModePage', 'This page')
              : m === 'here'
              ? t('quran.playModeHere', 'From here')
              : m === 'ayah'
                ? t('quran.playModeAyah', 'This ayah')
                : m === 'range'
                  ? t('quran.playModeRange', 'Range')
                  : t('quran.playModeSurah', 'Whole surah')
          }
        />
      </View>

      {shownMode === 'range' ? (
        <>
          <View style={styles.rangeRow}>
            {rangeBox('from')}
            <Text style={[styles.rangeDash, { color: palette.muted }]}>–</Text>
            {rangeBox('to')}
          </View>
          {/* The two ranges most often wanted, one press each: the page
              the reader is on, and on to the surah's end — nobody knows
              offhand that al-Baqarah has 286 ayahs. Each shows only while
              the boxes say something else. */}
          <View style={styles.quickRow}>
            {/* The end by pointing at it: the sheet closes, the next ayah
                tapped in this surah is the other end, and the sheet comes
                back with the range filled in (rangePick.ts). */}
            <Pressable
              testID="recitation-range-pick"
              accessibilityRole="button"
              hitSlop={8}
              onPress={() => {
                setEditing(null);
                Keyboard.dismiss();
                startRangePick(surahNumber, range.from);
                onStartPlayback?.();
              }}
              style={styles.toLast}>
              <Text style={[styles.toLastText, { color: palette.accentSolid }]}>
                {t('quran.rangePickOnPage', 'Pick the end on the page')}
              </Text>
            </Pressable>
            {pageSpan && (range.from !== pageSpan.from || range.to !== pageSpan.to) ? (
              <Pressable
                testID="recitation-range-this-page"
                accessibilityRole="button"
                hitSlop={8}
                onPress={() => {
                  touched.current = true;
                  setEditing(null);
                  Keyboard.dismiss();
                  setFromText(String(pageSpan.from));
                  setToText(String(pageSpan.to));
                }}
                style={styles.toLast}>
                <Text style={[styles.toLastText, { color: palette.accentSolid }]}>
                  {t('quran.rangeThisPage', {
                    defaultValue: 'This page ({{from}}–{{to}})',
                    from: pageSpan.from,
                    to: pageSpan.to,
                  })}
                </Text>
              </Pressable>
            ) : null}
            {range.to !== ayahs || editing?.field === 'to' ? (
              <Pressable
                testID="recitation-range-to-last"
                accessibilityRole="button"
                hitSlop={8}
                onPress={() => {
                  touched.current = true;
                  setEditing(null);
                  Keyboard.dismiss();
                  setToText(String(ayahs));
                }}
                style={styles.toLast}>
                <Text style={[styles.toLastText, { color: palette.accentSolid }]}>
                  {t('quran.rangeToLastAyah', {
                    defaultValue: 'To the last ayah ({{ayah}})',
                    ayah: ayahs,
                  })}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </>
      ) : null}

      {/* Repeats sit under what they repeat, and only there: "from here"
          is a listen and repeats nothing, so it shows none. */}
      {shownMode === 'ayah' ? (
        <>
          <View style={styles.row}>
            <Text style={[styles.rowLabel, { color: palette.text }]}>
              {t('quran.repeatThisAyah', 'Repeat this ayah')}
            </Text>
          </View>
          {chipRow(AYAH_REPEATS, ayahRepeat, setAyahRepeat, v => (v === 0 ? '∞' : `${v}×`))}
        </>
      ) : null}
      {shownMode === 'range' || shownMode === 'surah' || shownMode === 'page' ? (
        <>
          {/* One to ten times, and one step past ten: until stopped. */}
          <View style={styles.row}>
            <Text style={[styles.rowLabel, { color: palette.text }]}>{repeatLabel}</Text>
            <Stepper
              value={loopRange ? '∞' : `${prefs.repeat.range}×`}
              onDecrement={() => {
                if (loopRange) setLoopRange(false);
                else setQuranPrefs({ repeat: { ...prefs.repeat, range: Math.max(1, prefs.repeat.range - 1) } });
              }}
              onIncrement={() => {
                if (prefs.repeat.range >= 10) setLoopRange(true);
                else setQuranPrefs({ repeat: { ...prefs.repeat, range: prefs.repeat.range + 1 } });
              }}
              decrementLabel={`${repeatLabel} −`}
              incrementLabel={`${repeatLabel} +`}
              atMin={!loopRange && prefs.repeat.range <= 1}
              atMax={loopRange}
              compact
            />
          </View>
          {stepper(
            t('quran.repeatEachAyah', 'Repeat each ayah'),
            prefs.repeat.eachAyah,
            v => setQuranPrefs({ repeat: { ...prefs.repeat, eachAyah: v } }),
          )}
        </>
      ) : null}
      {/* The rest between repeats matters only when something repeats. */}
      {pauseApplies ? (
        <>
          <View style={styles.row}>
            <Text style={[styles.rowLabel, { color: palette.text }]}>
              {t('quran.pauseBetween', 'Pause between repeats')}
            </Text>
          </View>
          {chipRow(PAUSE_FACTORS, prefs.repeat.pauseFactor, v =>
            setQuranPrefs({ repeat: { ...prefs.repeat, pauseFactor: v } }),
            v => (v === 0 ? t('quran.none', 'None') : `${v}×`),
          )}
        </>
      ) : null}

      {/* The one Play button. Its label is what it will do. */}
      <View testID="recitation-play" style={styles.playWrap}>
        <RowAction label={playLabel} emphasized grow glyph="▶" onPress={play} />
      </View>

      {/* Set once and seldom changed: on the ayah's sheet they are one row
          that says how it is now, so that what follows Play stays in reach. */}
      {folded ? (
        <Pressable
          testID="recitation-voice"
          accessibilityRole="button"
          accessibilityState={{ expanded: voiceOpen }}
          accessibilityLabel={`${t('quran.reciter', 'Reciter')}: ${reciterLabel} · ${t('quran.speed', 'Speed')}: ${prefs.playbackRate}×`}
          onPress={() => setVoiceOpen(o => !o)}
          style={styles.voiceRow}>
          <Text style={[styles.voiceText, { color: palette.muted }]}>{`${reciterLabel} · ${prefs.playbackRate}×`}</Text>
          <ChevronIcon to={voiceOpen ? 'up' : 'down'} size={18} color={palette.muted} />
        </Pressable>
      ) : null}
      {!folded || voiceOpen ? (
        <>
          {showHideForReview ? (
            <>
              <View style={styles.row}>
                <Text style={[styles.rowLabel, { color: palette.text }]}>
                  {t('quran.hideForReview', 'Hide while reviewing')}
                </Text>
              </View>
              {chipRow(
                ['none', 'arabic', 'translation'] as const,
                prefs.hideMode,
                v => setQuranPrefs({ hideMode: v }),
                v =>
                  v === 'none'
                    ? t('quran.none', 'None')
                    : v === 'arabic'
                      ? t('quran.hideArabic', 'Arabic')
                      : t('quran.hideTranslation', 'Translation'),
              )}
            </>
          ) : null}

          {/* Reciter — last in the section: chosen once and rarely changed,
              where speed and repetition are touched on every session. A
              compact row; tap opens the searchable picker. Its download and
              delete rows follow it. */}
          <SectionHead label={t('quran.speed', 'Speed')} tight />
          {chipRow(RATES, prefs.playbackRate, v => {
            setQuranPrefs({ playbackRate: v });
            void setPlaybackRate(v);
          }, v => `${v}×`)}

          <SectionHead label={t('quran.reciter', 'Reciter')} tight />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('quran.chooseReciter', 'Choose reciter')}
            onPress={() => setReciterPickerVisible(true)}
            style={[styles.reciterRow, { backgroundColor: palette.accentBg }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.reciterName, { color: palette.text }]}>
                {findReciter(prefs.reciterId).name}
              </Text>
              <Text style={[styles.reciterArabic, { color: palette.muted }]}>
                {findReciter(prefs.reciterId).arabicName}
              </Text>
            </View>
            <Text
              style={{
                color: palette.accentSolid,
                fontSize: TYPE.footnote.fontSize,
                fontWeight: '500',
              }}>
              {t('quran.changeReciter', 'Change')}
            </Text>
          </Pressable>

          {/* Offline download for this surah. The size is stated up front: the
              decision to spend 12 MB of cellular data depends on the number the
              row used to withhold. */}
          {/* The page in one reading and the voice in another (ReadingVoiceHint). */}
          <ReadingVoiceHint />

          {/* A whole-surah recitation's surah is one file: the same row, its
              size exact, with its own note and a way to report a boundary. */}
          {isWholeSurah(findReciter(prefs.reciterId)) ? (
            <WholeSurahSurahRow
              reciterId={prefs.reciterId}
              surah={surahNumber}
              ayah={ayah ?? null}
              riwayah={resolveRiwayah(prefs.riwayah)}
            />
          ) : IS_WEB_APP ? null : (
            <View style={styles.dlWrap}>
              <RowAction
                compact
                grow
                label={
                  downloading
                    ? t('quran.downloadingAudio', {
                        defaultValue: 'Downloading… {{done}}/{{total}}',
                        done: dlProgress.done,
                        total: dlProgress.total,
                      })
                    : busyElsewhere
                      ? // One pipe, one disk, one foreground service — see
                        // quranDownloadManager. Said rather than silently
                        // ignored, because a dead button is the worse answer.
                        t(
                          'quran.listenDownloadBusy',
                          'Something else is downloading. One at a time, so neither is halved.',
                        )
                      : complete
                        ? t('quran.surahAudioDownloaded', 'Audio downloaded for offline use')
                        : partial
                          ? // The state this row could not say. #30.
                            t('quran.surahAudioPartialShort', {
                              defaultValue: '{{have}}/{{total}} ayahs · Download the rest',
                              have: status?.have ?? 0,
                              total: status?.total ?? 0,
                            })
                          : t('quran.downloadSurahAudioSized', {
                              defaultValue: 'Download this surah · {{size}}',
                              size: estimatedSize,
                            })
                }
                onPress={startDownload}
                disabled={complete || downloading || busyElsewhere || status == null}
                accessibilityLabel={t('quran.downloadSurahAudio', {
                  defaultValue: 'Download audio for {{surah}}',
                  surah: surahLabel,
                })}
              />
              {/* Stopping it is a thing a person does, and until the manager
                  owned this download there was nowhere to do it: closing the
                  sheet was the cancel, and it was not announced as one. */}
              {downloading ? (
                <RowAction
                  compact
                  label={t('common.cancel', 'Cancel')}
                  onPress={() => cancelQuranDownload()}
                  accessibilityLabel={t('common.cancel', 'Cancel')}
                />
              ) : null}
              {/* Clearable per surah, not only per reciter — #30 asked for it,
                  and a reader who has finished with al-Baqarah should not have
                  to delete a whole reciter to get 40 MB back. */}
              {!downloading && (status?.have ?? 0) > 0 ? (
                <RowAction
                  compact
                  label={t('common.delete', 'Delete')}
                  onPress={removeDownload}
                  accessibilityLabel={t('quran.deleteSurahAudioFor', {
                    defaultValue: 'Delete downloaded audio for {{surah}}',
                    surah: surahLabel,
                  })}
                />
              ) : null}
            </View>
          )}
        </>
      ) : null}

      <ReciterPickerSheet
        visible={reciterPickerVisible}
        onClose={() => setReciterPickerVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    fontSize: TYPE.label.fontSize,
    fontWeight: '400',
    marginTop: SPACING.lg,
    marginBottom: SPACING.sm,
  },
  voiceRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, minHeight: 44 },
  voiceText: { flex: 1, fontSize: TYPE.label.fontSize },
  reciterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
    gap: SPACING.sm,
  },
  reciterName: { fontSize: TYPE.footnote.fontSize, fontWeight: '400' },
  reciterArabic: { fontSize: TYPE.label.fontSize, marginTop: 1 },
  dlRow: {
    marginTop: SPACING.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACING.sm,
  },
  rowLabel: { fontSize: TYPE.footnote.fontSize, fontWeight: '400', flex: 1 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  stepBtn: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepGlyph: { fontSize: TYPE.title3.fontSize, fontWeight: '500' },
  stepValue: {
    fontSize: TYPE.callout.fontSize,
    fontWeight: '500',
    minWidth: 34,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  chips: { marginTop: SPACING.xs },
  // Download, cancel and delete share one row: apart, not touching.
  dlWrap: { flexDirection: 'row', marginTop: SPACING.sm, gap: SPACING.sm },
  playWrap: { flexDirection: 'row', marginTop: SPACING.md },
  chip: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
  },
  rangeRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  // Each box under its own name: two bare numbers side by side did not say
  // which was the start (and in a right-to-left layout they swap sides).
  rangeBox: { alignItems: 'flex-start', gap: SPACING.xs },
  rangeLabel: { fontSize: TYPE.label.fontSize },
  rangeDash: { paddingBottom: SPACING.sm },
  quickRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: SPACING.lg },
  toLast: { alignSelf: 'flex-start', paddingVertical: SPACING.sm },
  toLastText: { fontSize: TYPE.footnote.fontSize, fontWeight: '500' },
  rangeInput: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    fontSize: TYPE.footnote.fontSize,
    minWidth: 64,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  playRangeBtn: {
    marginStart: 'auto',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.md,
  },
});
