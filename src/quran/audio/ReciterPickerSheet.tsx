/**
 * Reciter picker — v2.7.27.
 *
 * With 42 reciters the old inline radio list stopped scaling, so
 * switching now lives in its own searchable bottom sheet: type-ahead
 * filter (Latin or Arabic), the active reciter pinned visually via
 * check + accent, and a small "word highlight" badge on reciters with
 * quran-align timing data. Opened from the playback settings sheet and
 * directly from the mini player, so switching is one tap from anywhere
 * recitation is visible.
 *
 * ── AND IT IS WHERE THE DOWNLOADS LIVE ────────────────────────────────
 *
 * Tilāwah used to carry a card under the transport — "Keep Abu Bakr
 * Ash-Shatri on this device", a size, a button — which described ONE
 * reciter: the selected one. So the answer to "which voices do I have
 * offline?" was to select each of forty-two in turn and read the card,
 * and a card that big for a question that narrow sat between the player
 * and the surah list on every visit, downloaded or not.
 *
 * The question belongs on the list of reciters, where it can be answered
 * for all of them at once. A row that has audio says how much and offers
 * to delete it; a row that does not offers to fetch it. The card is gone.
 *
 * Deleting is TWO TAPS, in place — a gigabyte is too much to lose to a
 * mis-tap, and a confirmation dialog inside a modal sheet is a stack of
 * two modals, which Android does not reliably draw.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useKeyboardInset } from '../../hooks/useKeyboardInset';
import { useAppPalette } from '../../hooks/useAppPalette';
import { useQuranPrefs } from '../quranState';
import { quiet } from '../../utils/quiet';
import {
  isPreviewing,
  chooseReciter,
  previewReciter,
  stopPlayback,
  usePlaybackStatus,
} from './playback';
import { isExactRecitation } from './surahRecitation';
import {
  isWholeSurah,
  reciterRiwayah,
  searchReciters,
  type Reciter,
} from './reciters';
import { readingOf, riwayahById, resolveRiwayah } from '../riwayat';
import { MODAL_ORIENTATIONS } from '../../components/modalOrientations';
import {
  deleteReciterAudio,
  downloadedReciters,
  estimatedReciterBytes,
  reciterFileTotal,
  type ReciterAudioStats,
} from './audioStore';
import {
  cancelQuranDownload,
  isJobRunning,
  quranDownloadState,
  startQuranDownload,
  subscribeQuranDownload,
  type QuranDownloadState,
} from '../quranDownloadManager';
import { RADIUS, SPACING } from '../../theme/tokens';
import { TYPE } from '../../theme/typography';
import { useSheetSides } from '../../responsive/sheetSides';
// The Downloads page's own shape, so a few hundred KB on disk is not "0 MB".
import { formatBytes } from '../downloadsUi';
import { IS_WEB_APP } from '../../config/webApp';
import { solidColor } from '../../theme/appPalette';
import { useSheetNavigationReserve } from '../../hooks/useSheetNavigationReserve';
import { CheckIcon, CloseIcon } from '../../theme/icons';

/**
 * A trash can, drawn.
 *
 * The wastebasket emoji is a colour glyph on Android: it ignores the
 * colour it is given and lands beside a green ↓ and a grey ✕ as the only
 * blue thing on the sheet, which reads as a sticker rather than as a
 * control. Three borders and a bar cost nothing and take the danger
 * colour like every other destructive control in the app.
 */
function TrashGlyph({ color }: { color: string }) {
  return (
    <View style={styles.trash} accessible={false}>
      <View style={[styles.trashHandle, { borderColor: color }]} />
      <View style={[styles.trashLid, { backgroundColor: color }]} />
      <View style={[styles.trashBody, { borderColor: color }]} />
    </View>
  );
}

/** How long after opening the list is held at the chosen reciter. */
const OPENING_MS = 1500;

type Props = {
  visible: boolean;
  onClose: () => void;
};

export function ReciterPickerSheet({ visible, onClose }: Props) {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — resolveRiwayah() (pageCache)
  // (tools/compiler-impure.ts; babel.reactCompiler.js has why that matters).
  'use no memo';
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const sides = useSheetSides();
  // The filter field is in this sheet, and a Modal on Android does
  // not resize for the keyboard. `bottom` rather than padding: this
  // sheet is absolutely positioned, so lifting it IS moving `bottom`.
  const keyboardInset = useKeyboardInset();
  // To the window's bottom edge, behind the system's navigation: the last
  // reciter keeps clear of three buttons. The keyboard, when up, covers them.
  const navigationReserve = useSheetNavigationReserve();
  const prefs = useQuranPrefs();
  const playback = usePlaybackStatus();
  const [query, setQuery] = useState('');
  const [onDisk, setOnDisk] = useState<Record<string, ReciterAudioStats>>({});
  const [download, setDownload] =
    useState<QuranDownloadState>(quranDownloadState);
  /** The row whose delete has been asked for but not yet confirmed. */
  const [confirming, setConfirming] = useState<string | null>(null);

  useEffect(() => subscribeQuranDownload(setDownload), []);

  const refresh = useCallback(() => {
    let alive = true;
    void downloadedReciters().then(map => {
      if (alive) setOnDisk(map);
    });
    return () => {
      alive = false;
    };
  }, []);

  // On open, and again whenever a download stops running — the moment it
  // ends is the moment the sizes on screen are wrong.
  useEffect(() => {
    if (!visible) {
      setConfirming(null);
      // The next opening is at the chosen reciter, not at an old search.
      setQuery('');
      return undefined;
    }
    return refresh();
  }, [visible, refresh, download.running]);

  // Transliteration-tolerant (v2.8.4): "alajami", "Al-Ajmi" and "ajmy" all
  // reach أحمد العجمي. The old exact-substring filter returned nothing for
  // any spelling but the one stored, which reads as "that reciter isn't in
  // the app" — see `searchReciters`.
  /**
   * The reader's own reading first — issue #46.
   *
   * Two Warsh recordings alphabetised into forty-two Ḥafṣ ones are two
   * rows a Warsh reader has to already know the names of to find. Nothing
   * is hidden either way: the rest of the list follows, in the alphabet
   * it has always been in.
   */
  // The READING, not the print: an IndoPak reader hears the Ḥafṣ voices.
  const readerRiwayah = readingOf(resolveRiwayah(prefs.riwayah));
  const data = useMemo(
    () => searchReciters(query, undefined, readerRiwayah),
    [query, readerRiwayah],
  );

  /**
   * The list opens at the chosen reciter. The rows are of different heights,
   * and grow a line each when what is on the device has been read, a moment
   * after opening: so he is kept in view for that moment, unless the reader
   * has begun to scroll or to search.
   */
  const list = useRef<FlatList<Reciter>>(null);
  const holdUntil = useRef(0);
  useEffect(() => {
    holdUntil.current = visible ? Date.now() + OPENING_MS : 0;
  }, [visible]);
  const letGo = () => {
    holdUntil.current = 0;
  };
  const chosenAt = data.findIndex(r => r.id === prefs.reciterId);
  const showChosen = () => {
    if (chosenAt < 0 || query !== '' || Date.now() > holdUntil.current) return;
    list.current?.scrollToIndex({ index: chosenAt, viewPosition: 0.4, animated: false });
  };

  const renderRow = ({ item }: { item: Reciter }) => {
    const selected = item.id === prefs.reciterId;
    const job = { kind: 'audio' as const, reciterId: item.id };
    const running = isJobRunning(job);
    const busyElsewhere = download.running != null && !running;
    const stats = onDisk[item.id];
    const asking = confirming === item.id;

    const wholeSurah = isWholeSurah(item);
    /** What this row says about its own audio, under the Arabic name. */
    const offline = running
      ? wholeSurah
        ? t('quran.listenDownloadRunningMegabytes', {
            defaultValue: 'Downloading · {{done}} of {{total}} MB',
            done: download.progress.done,
            total: download.progress.total,
          })
        : t('quran.listenDownloadRunning', {
            defaultValue: 'Downloading · {{done}} of {{total}}',
            done: download.progress.done,
            total: download.progress.total,
          })
      : stats?.complete
      ? t('quran.listenDownloadComplete', {
          defaultValue: 'Complete · {{size}}',
          size: formatBytes(stats.bytes),
        })
      : stats
      ? wholeSurah
        ? t('quran.listenDownloadPartialSurahs', {
            defaultValue: '{{done}} of {{total}} surahs here · {{size}}',
            done: stats.files,
            total: reciterFileTotal(item.id),
            size: formatBytes(stats.bytes),
          })
        : t('quran.listenDownloadPartial', {
            defaultValue: '{{done}} of {{total}} ayahs here · {{size}}',
            done: stats.files,
            total: reciterFileTotal(item.id),
            size: formatBytes(stats.bytes),
          })
      : null;
    const previewing = isPreviewing(playback, item.id);

    return (
      <Pressable
        accessibilityRole="radio"
        accessibilityState={{ selected }}
        onPress={() => {
          void chooseReciter(item.id).catch(e => quiet('quran/audio/ReciterPickerSheet', e));
          onClose();
        }}
        style={[
          styles.row,
          { backgroundColor: selected ? palette.accentBg : 'transparent' },
        ]}
      >
        <View style={{ flex: 1 }}>
          <Text style={[styles.name, { color: palette.text }]}>
            {item.name}
          </Text>
          <View style={styles.subRow}>
            <Text style={[styles.arabic, { color: palette.muted }]}>
              {item.arabicName}
            </Text>
            {/* Which reading this is, where it is not the reader's own.
                Saying "Ḥafṣ" on forty-two rows out of forty-four says
                nothing; saying "Warsh" on the two that are is the whole
                message. It is drawn in the accent when it MATCHES the
                muṣḥaf on screen, because then it is the answer to what
                the reader came here for. */}
            {reciterRiwayah(item) !== 'hafs' || readerRiwayah !== 'hafs' ? (
              <View
                style={[
                  styles.badge,
                  {
                    borderColor:
                      reciterRiwayah(item) === readerRiwayah
                        ? palette.accent
                        : palette.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.badgeText,
                    {
                      color:
                        reciterRiwayah(item) === readerRiwayah
                          ? palette.accent
                          : palette.muted,
                    },
                  ]}
                >
                  {t(riwayahById(reciterRiwayah(item)).nameKey)}
                </Text>
              </View>
            ) : null}
            {item.hasTimings ? (
              <View style={[styles.badge, { borderColor: palette.border }]}>
                <Text style={[styles.badgeText, { color: palette.muted }]}>
                  {t('quran.wordHighlightBadge', 'word highlight')}
                </Text>
              </View>
            ) : null}
            {/* The other end of the same scale: a whole-surah recording
                cut into ayahs by boundaries that are a best attempt
                (SURAH_FILE_RECITERS). Said on the row, before it is
                chosen, not discovered at an ayah that starts late. */}
            {wholeSurah && !isExactRecitation(item.id) ? (
              <View style={[styles.badge, { borderColor: palette.border }]}>
                <Text style={[styles.badgeText, { color: palette.muted }]}>
                  {t('quran.wholeSurahBadge', 'best-effort ayah tracking')}
                </Text>
              </View>
            ) : null}
          </View>
          {offline ? (
            <Text style={[styles.offline, { color: palette.muted }]}>
              {offline}
            </Text>
          ) : null}
        </View>
        {/* Hear it before choosing it: al-Fātiḥah, the same for every voice. */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            previewing
              ? t('quran.stopPreview', 'Stop the preview')
              : t('quran.previewReciter', { defaultValue: 'Hear {{name}}', name: item.name })
          }
          hitSlop={8}
          onPress={() => void (previewing ? stopPlayback() : previewReciter(item.id))}
          style={[styles.iconBtn, { borderColor: palette.border, marginEnd: SPACING.xs }]}
        >
          <Text style={[styles.icon, { color: palette.accentSolid }]}>
            {previewing ? '■' : '▶'}
          </Text>
        </Pressable>
        {selected ? (
          <CheckIcon size={19} color={palette.accentSolid} />
        ) : null}
        {/* The audio controls.
            ── ISSUE #55 ────────────────────────────────────────────────
            It used to be one verb, always: fetch it, stop fetching it, or
            delete it, chosen by whether anything was on disk. Which meant
            a reciter interrupted at 85% — ANY reciter with a single ayah
            cached from an online listen — offered Delete and nothing
            else. The reporter's words: "the only option seems to be to
            delete the download and start again from 0%".
            So a row that is PART way has two: fetch the rest, and delete.
            A complete one still has one, because there is nothing left to
            fetch, and a row that has never been touched still has one,
            because there is nothing to delete. */}
        {IS_WEB_APP ? null : running ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.cancel', 'Cancel')}
            hitSlop={8}
            onPress={() => cancelQuranDownload()}
            style={[styles.iconBtn, { borderColor: palette.border }]}
          >
            <CloseIcon size={14} color={palette.text} />
          </Pressable>
        ) : stats ? (
          <>
            {/* The rest of it. Same arrow as a fresh download, because it
                is the same call — the files on disk are skipped, which is
                the whole of the resume story (`runAyahQueue`). */}
            {!stats.complete ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('quran.listenResumeReciter', {
                  defaultValue: 'Download the rest of {{name}}',
                  name: item.name,
                })}
                disabled={busyElsewhere}
                hitSlop={8}
                onPress={() => startQuranDownload(job)}
                style={[
                  styles.iconBtn,
                  {
                    marginEnd: SPACING.xs,
                    borderColor: busyElsewhere ? 'transparent' : palette.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.icon,
                    { color: busyElsewhere ? palette.muted : palette.accentSolid },
                  ]}
                >
                  ↓
                </Text>
              </Pressable>
            ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              asking
                ? t('common.confirmDelete', 'Tap again to delete')
                : t('quran.listenDeleteAudio', {
                    defaultValue: 'Delete {{name}} from this device',
                    name: item.name,
                  })
            }
            hitSlop={8}
            onPress={() => {
              if (!asking) {
                setConfirming(item.id);
                return;
              }
              setConfirming(null);
              void deleteReciterAudio(item.id).then(refresh);
            }}
            style={[
              styles.iconBtn,
              {
                borderColor: asking ? palette.danger : palette.border,
                backgroundColor: asking ? palette.danger : 'transparent',
              },
            ]}
          >
            {asking ? (
              <Text style={[styles.confirmText, { color: palette.onAccent }]}>
                {t('common.delete', { defaultValue: 'Delete' })}
              </Text>
            ) : (
              <TrashGlyph color={solidColor(palette, 'danger')} />
            )}
          </Pressable>
          </>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('quran.listenDownloadReciter', {
              defaultValue: 'Download {{name}}, about {{size}}',
              name: item.name,
              size: formatBytes(estimatedReciterBytes(item.id)),
            })}
            disabled={busyElsewhere}
            hitSlop={8}
            onPress={() => startQuranDownload(job)}
            style={[
              styles.iconBtn,
              { borderColor: busyElsewhere ? 'transparent' : palette.border },
            ]}
          >
            <Text
              style={[
                styles.icon,
                { color: busyElsewhere ? palette.muted : palette.accentSolid },
              ]}
            >
              ↓
            </Text>
          </Pressable>
        )}
      </Pressable>
    );
  };

  return (
    <Modal
      visible={visible}
      transparent
      // Landscape too, or the muṣḥaf on its side cannot open this
      // at all — see MODAL_ORIENTATIONS.
      supportedOrientations={MODAL_ORIENTATIONS}
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable
        style={[styles.backdrop, { backgroundColor: palette.overlay }]}
        accessibilityLabel={t('common.close', 'Close')}
        onPress={onClose}
      />
      <View
        style={[
          styles.sheet,
          sides,
          {
            backgroundColor: palette.card,
            bottom: keyboardInset,
            paddingBottom: SPACING.xl + (keyboardInset > 0 ? 0 : navigationReserve),
          },
        ]}
      >
        <Text style={[styles.title, { color: palette.text }]}>
          {t('quran.chooseReciter', 'Choose reciter')}
        </Text>
        <TextInput
          value={query}
          onChangeText={text => {
            letGo();
            setQuery(text);
            list.current?.scrollToOffset({ offset: 0, animated: false });
          }}
          placeholder={t('quran.searchReciters', 'Search reciters…')}
          placeholderTextColor={palette.mutedSolid}
          accessibilityLabel={t('quran.searchReciters', 'Search reciters…')}
          clearButtonMode="while-editing"
          style={[
            styles.search,
            {
              color: palette.text,
              backgroundColor: palette.bg,
              borderColor: palette.border,
            },
          ]}
        />
        <FlatList
          ref={list}
          data={data}
          keyExtractor={r => r.id}
          renderItem={renderRow}
          style={styles.list}
          keyboardShouldPersistTaps="handled"
          // As far as the chosen one from the start: only a row that has been
          // laid out can be scrolled to.
          initialNumToRender={Math.max(12, chosenAt + 8)}
          onContentSizeChange={showChosen}
          onScrollToIndexFailed={() => undefined /* the next size change asks again */}
          onTouchStart={letGo}
          onScrollBeginDrag={letGo}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  sheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: '75%',
    borderTopStartRadius: 18,
    borderTopEndRadius: 18,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.xl,
  },
  title: {
    fontSize: TYPE.title3.fontSize,
    fontWeight: '500',
    marginBottom: SPACING.md,
  },
  search: {
    borderRadius: RADIUS.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    fontSize: TYPE.callout.fontSize,
    marginBottom: SPACING.sm,
  },
  list: { flex: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
    gap: SPACING.sm,
    marginVertical: 1,
  },
  name: { fontSize: TYPE.callout.fontSize, fontWeight: '400' },
  subRow: {
    flexDirection: 'row',
    // A long Arabic name, a reading and a tracking badge do not fit one
    // line on a phone; they wrap rather than run under the buttons.
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: SPACING.sm,
    marginTop: 2,
  },
  arabic: { fontSize: TYPE.label.fontSize },
  offline: { fontSize: TYPE.caption.fontSize, marginTop: SPACING.xs },
  iconBtn: {
    minWidth: 34,
    height: 30,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADIUS.sm,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: { fontSize: TYPE.callout.fontSize, fontWeight: '500' },
  confirmText: { fontSize: TYPE.label.fontSize, fontWeight: '500' },
  // The trash: a handle, a lid, and a tapered body. 16×16 all told, which
  // is the optical weight of the ↓ and the ✕ it stands beside.
  trash: { width: 16, alignItems: 'center' },
  trashHandle: {
    width: 7,
    height: 3,
    borderWidth: 1.5,
    borderBottomWidth: 0,
    borderTopStartRadius: 1.5,
    borderTopEndRadius: 1.5,
  },
  trashLid: { width: 15, height: 1.6, borderRadius: 1, marginTop: 1 },
  trashBody: {
    width: 11,
    height: 10,
    marginTop: 1.5,
    borderWidth: 1.5,
    borderTopWidth: 0,
    borderBottomStartRadius: 2.5,
    borderBottomEndRadius: 2.5,
  },
  badge: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 1,
  },
  badgeText: {
    fontSize: TYPE.caption.fontSize,
    fontWeight: '400',
  },
});
