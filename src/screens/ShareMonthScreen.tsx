// tokens-ok: deterministic raw values are part of this surface
// contract (share-image must render identically regardless of in-app
// theme; donations section uses platform brand colors).
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useHeaderHeight } from '@react-navigation/elements';
import {
  ActivityIndicator,
  Animated,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { CenteredColumn } from '../responsive/CenteredColumn';
import { SHEET_MAX_WIDTH } from '../responsive/sheetSides';
import { useWindowSize } from '../responsive/windowSize';
import { PinchGestureHandler, State } from 'react-native-gesture-handler';
import Share from 'react-native-share';
import ViewShot, { captureRef, type ViewShotRef } from 'react-native-view-shot';
import ReactNativeBlobUtil from 'react-native-blob-util';
import { usePrayerSettings } from '../context/PrayerSettingsContext';
import { useAppPalette } from '../hooks/useAppPalette';
import { useClockFormatter } from '../hooks/useClockFormatter';
import type { RootStackParamList } from '../navigation/types';
import { useAndroidSubScreenBack } from '../navigation/useAndroidSubScreenBack';
import {
  loadMonthPrayerTimes,
  type MonthDayEntry,
} from '../prayer/loadMonthPrayerTimes';
import { getEffectiveDataProvider, publishedProviderFor } from '../settings/effectiveProvider';
import { getMethodLabel } from '../settings/methods';
import { getMonthSourceLabel } from '../settings/providersCatalog';
import {
  providerHidesCalculationMethod,
  providerHidesHanafiAsr,
  providerPrintsHanafiAsrOnly,
} from '../settings/providerUi';
import type { AppLanguage } from '../settings/types';
import { isRtlLanguage } from '../i18n/layoutDirection';
import { useLayoutRtl } from '../i18n/useLayoutRtl';
import { languageLabel } from '../i18n/languages';
import { ensureLanguage } from '../i18n';
import { hijriDayMonth, hijriMonthSpan } from '../hijri/formatHijriLabel';
import { useVerticalBar } from '../native/VerticalBar';
import { useHijriCalendarVersion } from '../hijri/useHijriCalendarVersion';
import { injectNightTimes } from '../utils/nightTimes';
import { sheetPlaceName } from '../share/sheetPlaceName';
import { pngToPdfA4Async, fromBase64, toBase64 } from '../share/pngToPdf';
import { LanguageModal } from './settings/LanguageModal';
import { ShareBanner } from './share/ShareBanner';
import { ShareFooter } from './share/ShareFooter';
import { ShareTable } from './share/ShareTable';
import { dateLocale } from '../i18n/dateLocale';
import { useBottomInset } from '../navigation/pageBottom';
import { ChevronIcon } from '../theme/icons';

/**
 * A4 at 96 DPI. The sheet is drawn at exactly this size so that what is
 * exported is a page rather than a picture of unknown dimensions — see
 * `share/pngToPdf`, which wraps the capture in a page that says A4.
 */
const A4_W = 794;
const A4_H = 1123;

/** The sheet's own margin, inside the A4 page. */
const SHEET_PADDING = 24;

/**
 * A capture that never returns must not leave the button spinning.
 *
 * It happened: with an output size asked for, view-shot's promise simply
 * never settled and the export sat there with a spinner in it. The cause
 * is fixed above, but a UI that cannot recover from a hung native call is
 * a bug of its own.
 */
function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    work,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error('capture timed out')), ms),
    ),
  ]);
}

type Props = NativeStackScreenProps<RootStackParamList, 'ShareMonth'>;

export function ShareMonthScreen({ route, navigation, embedded }: Props & { navigation?: any, embedded?: boolean }) {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — hijriDayMonth(), hijriMonthSpan() (the calendar in use)
  // (tools/compiler-impure.ts; babel.reactCompiler.js has why that matters).
  'use no memo';
  const { year, month } = route.params;
  // The footer meets the bottom edge whether this is its own page or
  // embedded in the month page: neither route reserves the bottom safe
  // area any more (pageBottom.ts), so the footer keeps above it.
  const bottomInset = useBottomInset();
  const footerBottom = 16 + bottomInset;
  const { t, i18n } = useTranslation();
  const { settings, hydrated } = usePrayerSettings('locationMode', 'lastFetchedLatitude', 'lastFetchedLongitude', 'manualLatitude', 'manualLongitude', 'dataProviderAuto', 'dataProvider', 'calculationMethod', 'school', 'manualLocationLabel', 'autoLocationLabel');
  const { palette } = useAppPalette();
  const clock = useClockFormatter();
  const headerHeight = useHeaderHeight();
  const paddingTop = embedded ? 0 : headerHeight;
  const viewShotRef = useRef<ViewShotRef>(null);

  const [rows, setRows] = useState<MonthDayEntry[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  /**
   * Where an export has got to, or null. The PDF takes seconds on a
   * phone, and both buttons used to sit there with, at most, a spinner
   * in the IMAGE button — pressing "Share PDF" showed nothing at all.
   */
  const [exporting, setExporting] = useState<{
    as: 'image' | 'pdf';
    stage: 'capture' | 'pdf' | 'opening';
    /** 0–100, while the PDF is being made. */
    percent: number;
  } | null>(null);
  const sharing = exporting !== null;

  /**
   * The language of the SHEET, which is not the language of the app.
   *
   * A person exports this to pin up in a hallway, hand to a neighbour or
   * post in a group chat, and the people who read it there need not read
   * what the sender reads. Defaults to the app's language, because that
   * is the common case, and is remembered only for as long as the screen
   * is open — it is a property of this export, not a setting.
   */
  const [sheetLang, setSheetLang] = useState<AppLanguage>(
    (i18n.language.slice(0, 2) as AppLanguage) || 'en',
  );
  const [langPickerOpen, setLangPickerOpen] = useState(false);

  /** The sheet's own translator, fixed to `sheetLang`. */
  // Loaded first: only the app's own language is kept in memory (i18n/index.ts).
  const st = useMemo(() => {
    ensureLanguage(sheetLang);
    return i18n.getFixedT(sheetLang);
  }, [i18n, sheetLang]);

  /** Which way the tree around the sheet runs. */
  const appRtl = useLayoutRtl();

  /**
   * Whether the SHEET has to be mirrored, which is not the same question
   * as whether its language is right-to-left.
   *
   * This renders inside the app's tree, and that tree is already mirrored
   * when the APP is in Arabic or Urdu. A `row-reverse` inside a mirrored
   * tree flips twice and lands back where it started — the same trap
   * `i18n/layoutDirection` warns about. What the sheet needs is the
   * DIFFERENCE between the direction it wants and the one it is sitting
   * in — and the one it is sitting in is the APP's, not the phone's. This
   * asked `I18nManager.isRTL`, which stays false while the tree around it
   * is mirrored (`i18n/useLayoutRtl`), so an Arabic sheet inside an Arabic
   * app reversed a row that was reversed already and came out Latin.
   */
  const sheetRtl = isRtlLanguage(sheetLang) !== appRtl;

  const { width: screenWidth } = useWindowSize();
  const A4_WIDTH = 794;
  // The iPhone's bar down the side is not the sheet's to be drawn under.
  const vbar = useVerticalBar();
  const initialScale = Math.min(1, (screenWidth - 32 - (vbar ? vbar.width : 0)) / A4_WIDTH);

  const baseScale = useRef(new Animated.Value(initialScale)).current;
  const pinchScale = useRef(new Animated.Value(1)).current;
  const scale = Animated.multiply(baseScale, pinchScale);
  const lastScale = useRef(initialScale);
  /** What the page is scrolled over: the sheet as drawn, not its full size, which left a blank page under it. */
  const [drawn, setDrawn] = useState(initialScale);

  // A window made wider or narrower: the sheet fits it again, unless it was pinched to a size of its own.
  const fitted = useRef(initialScale);
  useEffect(() => {
    if (fitted.current === initialScale) return;
    const own = lastScale.current !== fitted.current;
    fitted.current = initialScale;
    if (own) return;
    lastScale.current = initialScale;
    baseScale.setValue(initialScale);
    setDrawn(initialScale);
  }, [initialScale, baseScale]);

  const onPinchGestureEvent = Animated.event(
    [{ nativeEvent: { scale: pinchScale } }],
    { useNativeDriver: true }
  );

  const onPinchHandlerStateChange = (event: any) => {
    if (event.nativeEvent.oldState === State.ACTIVE) {
      lastScale.current *= event.nativeEvent.scale;
      lastScale.current = Math.max(initialScale, Math.min(lastScale.current, 3));
      baseScale.setValue(lastScale.current);
      setDrawn(lastScale.current);
      pinchScale.setValue(1);
    }
  };

  useAndroidSubScreenBack();

  // If embedded, we use the parent's navigation for back handling
  useEffect(() => {
    if (embedded && navigation) {
      const unsubscribe = navigation.addListener('beforeRemove', () => {
        // Allow default back behavior
      });
      return unsubscribe;
    }
  }, [embedded, navigation]);

  const needsGpsPrime =
    settings.locationMode === 'automatic' &&
    (settings.lastFetchedLatitude == null ||
      settings.lastFetchedLongitude == null);

  const lat =
    settings.locationMode === 'automatic'
      ? (settings.lastFetchedLatitude ?? 0)
      : settings.manualLatitude;
  const lng =
    settings.locationMode === 'automatic'
      ? (settings.lastFetchedLongitude ?? 0)
      : settings.manualLongitude;

  const coordsForProvider = useMemo(() => {
    if (needsGpsPrime) {
      return null;
    }
    return { latitude: lat, longitude: lng };
  }, [needsGpsPrime, lat, lng]);

  const effectiveProvider = useMemo(
    () =>
      getEffectiveDataProvider(
        settings.dataProviderAuto,
        settings.dataProvider,
        coordsForProvider,
        settings.calculationMethod,
      ),
    [
      settings.calculationMethod,
      settings.dataProviderAuto,
      settings.dataProvider,
      coordsForProvider,
    ],
  );

  useEffect(() => {
    if (!hydrated || needsGpsPrime) {
      setRows(null);
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    loadMonthPrayerTimes(year, month, {
      provider: effectiveProvider,
      latitude: lat,
      longitude: lng,
      calculationMethod: settings.calculationMethod,
      school: settings.school,
    })
      .then(data => {
        if (!cancelled) {
          setRows(data);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError(t('month.loadError'));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    hydrated,
    needsGpsPrime,
    year,
    month,
    effectiveProvider,
    settings.calculationMethod,
    settings.school,
    lat,
    lng,
    t,
  ]);

  /**
   * The night marks, derived here rather than taken from the provider.
   *
   * They were printing as "—" for every day of the month. The columns
   * come from `DISPLAY_ORDER`, which carries Islamic Midnight, the Last
   * Third and now the First Third, but the rows come straight off
   * `loadMonthPrayerTimes` — and those are provider rows. AlAdhan does
   * send its own, cut from sunset to sunrise, while Mihrab cuts the night
   * from Maghrib to Fajr; every other provider sends nothing at all. So
   * they were either absent or quietly disagreeing with the day card by
   * forty minutes.
   *
   * One pass over the month, which is a consecutive run of days and so
   * exactly what `injectNightTimes` wants, and the sheet agrees with the
   * app that made it.
   */
  const hijriVersion = useHijriCalendarVersion();
  const sheetRows = useMemo(() => {
    if (!rows) return rows;
    const times = injectNightTimes(
      rows.map(r => r.timings),
      rows[0]?.date,
    );
    // The Hijri date the app itself gives the day, in the sheet's language: from
    // the calendar chosen in Settings, not the phone's own reckoning of one.
    ensureLanguage(sheetLang);
    return rows.map((r, i) => ({ ...r, timings: times[i] ?? r.timings, hijri: hijriDayMonth(r.date, undefined, sheetLang) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, sheetLang, hijriVersion]);

  const shareSheet = useCallback(
    async (as: 'image' | 'pdf') => {
      if (!viewShotRef.current?.capture) return;
      try {
        setExporting({ as, stage: 'capture', percent: 0 });
        // Captured at twice the page so the print does not go soft, and
        // at a fixed size so the export does not vary with the device's
        // pixel ratio — two phones must produce the same file.
        // NO `width`/`height` HERE, deliberately.
        //
        // Those options are what a fixed-size export wants, and asking
        // for them hangs the button forever on the New Architecture:
        // react-native-view-shot's resize path calls
        // `FabricUIManager.resolveView` off the UI thread, Fabric raises
        // `Expected to run on UI thread!` as a soft exception, and the
        // promise never settles — so not even the `finally` below runs.
        // Seen on API 36; the capture without them is fine.
        //
        // Nothing is lost that matters. The sheet is laid out at A4's own
        // 794×1123, so the capture comes out at that times the device's
        // pixel ratio — 192 DPI on a 2× phone, 288 on a 3× — and
        // `pngToPdfA4` scales whatever it is onto a page that says A4.
        // The PAGE is exact either way, which is the part that prints.
        const base64 = await withTimeout(
          captureRef(viewShotRef, {
            format: 'png',
            quality: 1,
            result: 'base64',
          }),
          20000,
        );
        const stem = `mihrab-${year}-${String(month + 1).padStart(2, '0')}`;
        const dir = ReactNativeBlobUtil.fs.dirs.CacheDir;
        if (as === 'pdf') {
          setExporting({ as, stage: 'pdf', percent: 0 });
          // In slices, with the percentage between them: done in one go
          // it held the thread for seconds and froze the spinner too.
          const pdf = await pngToPdfA4Async(fromBase64(base64), f => {
            const percent = Math.round(f * 100);
            setExporting(cur =>
              cur && cur.percent !== percent ? { ...cur, percent } : cur,
            );
          });
          const path = `${dir}/${stem}.pdf`;
          await ReactNativeBlobUtil.fs.writeFile(path, toBase64(pdf), 'base64');
          setExporting({ as, stage: 'opening', percent: 100 });
          await Share.open({ url: `file://${path}`, type: 'application/pdf' });
        } else {
          const path = `${dir}/${stem}.png`;
          await ReactNativeBlobUtil.fs.writeFile(path, base64, 'base64');
          setExporting({ as, stage: 'opening', percent: 100 });
          await Share.open({ url: `file://${path}`, type: 'image/png' });
        }
      } catch (e) {
        // A cancelled share sheet throws too, and is not an error.
        console.log('Share error:', e);
      } finally {
        setExporting(null);
      }
    },
    [month, year],
  );

  const islamicMonthName = useMemo(() => {
    // Both of them where it runs through two: named after its middle alone, a
    // sheet put half its days under a month they are not in.
    ensureLanguage(sheetLang);
    return hijriMonthSpan(new Date(year, month, 1), new Date(year, month + 1, 0), sheetLang);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, month, sheetLang, hijriVersion]);

  const gregorianMonthName = useMemo(() => {
    const d = new Date(year, month, 1);
    return d.toLocaleString(dateLocale(sheetLang), { month: 'long', year: 'numeric' });
  }, [year, month, sheetLang]);

  const locationName = useMemo(
    () =>
      sheetPlaceName({
        manual: settings.locationMode === 'manual',
        manualLabel: settings.manualLocationLabel,
        autoLabel: settings.autoLocationLabel,
        latitude: lat,
        longitude: lng,
      }),
    [
      settings.locationMode,
      settings.manualLocationLabel,
      settings.autoLocationLabel,
      lat,
      lng,
    ],
  );

  /** The reckoning, stated — a timetable without it cannot be checked. */
  const methodLine = useMemo(() => {
    const tr = (key: string, opts: { defaultValue: string }) =>
      st(key, opts) as string;
    const parts: string[] = [];
    if (!providerHidesCalculationMethod(effectiveProvider)) {
      parts.push(getMethodLabel(settings.calculationMethod, tr));
    }
    if (providerPrintsHanafiAsrOnly(effectiveProvider) || !providerHidesHanafiAsr(effectiveProvider)) {
      parts.push(
        providerPrintsHanafiAsrOnly(effectiveProvider) || settings.school === 1
          ? st('share.asrHanafi', { defaultValue: 'Asr: Hanafi' })
          : st('share.asrStandard', { defaultValue: 'Asr: standard' }),
      );
    }
    return parts.join(' · ');
  }, [effectiveProvider, settings.calculationMethod, settings.school, st]);

  const sourceLine = useMemo(
    () =>
      st('share.source', {
        defaultValue: 'Times from {{source}}',
        source: getMonthSourceLabel(
          effectiveProvider,
          publishedProviderFor(coordsForProvider, settings.calculationMethod === 'auto'),
          year,
          month,
          coordsForProvider,
          (key, opts) => st(key, opts) as string,
        ),
      }) as string,
    [effectiveProvider, coordsForProvider, settings.calculationMethod, year, month, st],
  );

  if (!hydrated || loading) {
    // activity-indicator-allowed: ShareMonthScreen renders a single image
    // composite — a Skeleton table here would suggest a list-shaped page
    // when the actual deliverable is one composed graphic. Spinner is
    // shown for ~200 ms during Image.captureRef in most cases.
    return (
      <View style={[styles.centered, { backgroundColor: palette.bg, paddingTop }]}>
        <ActivityIndicator size="large" color={palette.accent} />
      </View>
    );
  }

  if (needsGpsPrime) {
    return (
      <View style={[styles.centered, styles.pad, { backgroundColor: palette.bg, paddingTop }]}>
        <Text style={[styles.title, { color: palette.text }]}>
          {t('month.locationNotReadyTitle')}
        </Text>
        <Text style={[styles.body, { color: palette.muted }]}>
          {t('month.locationNotReadyBody')}
        </Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={[styles.centered, styles.pad, { backgroundColor: palette.bg, paddingTop }]}>
        <Text style={[styles.err, { color: palette.accent }]}>{error}</Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: palette.bg, paddingTop }]}>
      <ScrollView contentContainerStyle={styles.scrollContent} contentInsetAdjustmentBehavior="never">
        <PinchGestureHandler
          onGestureEvent={onPinchGestureEvent}
          onHandlerStateChange={onPinchHandlerStateChange}>
          <Animated.View
            style={{
              height: A4_H * drawn,
              transform: [{ scale }],
              transformOrigin: 'top center',
            }}>
            <ViewShot
              ref={viewShotRef}
              options={{ format: 'png', quality: 1.0 }}
              style={styles.shotContainer}>
              <ShareBanner
                t={st}
                islamicMonthName={islamicMonthName}
                gregorianMonthName={gregorianMonthName}
                locationName={locationName}
                methodLine={methodLine}
                rtl={sheetRtl}
              />
              <View style={styles.sheetBody}>
                <ShareTable
                  rows={sheetRows}
                  locale={sheetLang}
                  t={st}
                  rtl={sheetRtl}
                  hour12={clock.hour12}
                />
                <ShareFooter t={st} sourceLine={sourceLine} rtl={sheetRtl} />
              </View>
            </ViewShot>
          </Animated.View>
        </PinchGestureHandler>
      </ScrollView>

      <View
        style={[
          styles.footer,
          { borderTopColor: palette.border, backgroundColor: palette.bg, paddingBottom: footerBottom },
        ]}>
        <CenteredColumn maxWidth={SHEET_MAX_WIDTH}>
        {/* The sheet's language, chosen per export rather than in
            Settings: the app is for the sender, the sheet is for whoever
            reads it on the wall. */}
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t('share.sheetLanguage', 'Sheet language')}
          style={[styles.langRow, { borderColor: palette.border }]}
          onPress={() => setLangPickerOpen(true)}>
          <Text style={[styles.langLabel, { color: palette.muted }]}>
            {t('share.sheetLanguage', 'Sheet language')}
          </Text>
          <Text style={[styles.langValue, { color: palette.accentSolid }]}>
            {languageLabel(sheetLang)}
          </Text>
          <ChevronIcon to="down" size={14} color={palette.accentSolid} />
        </TouchableOpacity>

        {/* What the export is doing, while it does it. The share sheet
            opening is the end of it; before that the capture and — for
            the PDF — the making of the page can take seconds. */}
        {exporting ? (
          <View
            style={styles.progress}
            accessible
            accessibilityRole="progressbar"
            accessibilityLiveRegion="polite"
            accessibilityValue={
              exporting.stage === 'pdf'
                ? { min: 0, max: 100, now: exporting.percent }
                : undefined
            }>
            <Text style={[styles.progressText, { color: palette.muted }]} numberOfLines={1}>
              {exporting.stage === 'capture'
                ? t('share.progressCapture', 'Drawing the sheet…')
                : exporting.stage === 'pdf'
                  ? t('share.progressPdf', {
                      percent: exporting.percent,
                      defaultValue: 'Making the PDF… {{percent}}%',
                    })
                  : t('share.progressOpening', 'Opening the share menu…')}
            </Text>
            {exporting.as === 'pdf' ? (
              <View style={[styles.progressTrack, { backgroundColor: palette.border }]}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      backgroundColor: palette.accent,
                      // The capture is the first stretch of the bar, the
                      // page-making the rest of it.
                      width: `${
                        exporting.stage === 'capture'
                          ? 5
                          : exporting.stage === 'pdf'
                            ? 5 + exporting.percent * 0.95
                            : 100
                      }%`,
                    },
                  ]}
                />
              </View>
            ) : null}
          </View>
        ) : null}

        <View style={styles.exportRow}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('share.exportImage', 'Share image')}
            accessibilityState={{ busy: exporting?.as === 'image', disabled: sharing }}
            style={[
              styles.exportBtn,
              { backgroundColor: palette.accent },
              sharing && exporting?.as !== 'image' && styles.exportBtnIdle,
            ]}
            onPress={() => shareSheet('image')}
            disabled={sharing}>
            {exporting?.as === 'image' ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.exportBtnText}>
                {t('share.exportImage', 'Share image')}
              </Text>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('share.exportPdf', 'Share PDF (A4)')}
            accessibilityState={{ busy: exporting?.as === 'pdf', disabled: sharing }}
            style={[
              styles.exportBtn,
              styles.exportBtnGhost,
              { borderColor: palette.accent },
              sharing && exporting?.as !== 'pdf' && styles.exportBtnIdle,
            ]}
            onPress={() => shareSheet('pdf')}
            disabled={sharing}>
            {exporting?.as === 'pdf' ? (
              <ActivityIndicator color={palette.accentSolid} />
            ) : (
              <Text style={[styles.exportBtnText, { color: palette.accentSolid }]}>
                {t('share.exportPdf', 'Share PDF (A4)')}
              </Text>
            )}
          </TouchableOpacity>
        </View>
        </CenteredColumn>
      </View>

      <LanguageModal
        visible={langPickerOpen}
        current={sheetLang}
        palette={palette}
        onSelect={lang => {
          setSheetLang(lang);
          setLangPickerOpen(false);
        }}
        onClose={() => setLangPickerOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  pad: { padding: 24 },
  title: { fontSize: 20, fontWeight: '400', marginBottom: 8, textAlign: 'center' },
  body: { fontSize: 15, lineHeight: 22, textAlign: 'center' },
  err: { fontSize: 16, textAlign: 'center' },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
    alignItems: 'center',
  },
  // A4 paper canvas at 96 DPI — the rendered PNG must be deterministic
  // regardless of device DPR, so we render at fixed dimensions and let
  // ViewShot capture at the device's pixel ratio.
  // A4 at 96 DPI, both dimensions. The height used to be left to the
  // content, which meant the exported file was A4 wide and whatever tall
  // the month happened to be — so it printed at a size the dialogue
  // guessed. Fixed height plus a fitted row height is what makes "export
  // as A4" true rather than approximate.
  shotContainer: {
    backgroundColor: '#ffffff',
    padding: SHEET_PADDING,
    borderRadius: 0,
    width: A4_W, maxWidth: A4_W,
    height: A4_H,
    alignSelf: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  // paddingBottom is set inline: 16 above the safe area (footerBottom).
  footer: {
    padding: 16,
  },
  sheetBody: { flex: 1, justifyContent: 'space-between' },
  langRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 10,
  },
  langLabel: { fontSize: 13 },
  langValue: { fontSize: 14, fontWeight: '500', marginStart: 'auto', marginEnd: 6 },
  exportRow: { flexDirection: 'row', gap: 10 },
  exportBtn: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  exportBtnGhost: { backgroundColor: 'transparent', borderWidth: 1 },
  // The other button, while one export runs: still there, plainly not
  // the one working.
  exportBtnIdle: { opacity: 0.45 },
  progress: { gap: 6, marginBottom: 10 },
  progressText: { fontSize: 13, textAlign: 'center' },
  progressTrack: { height: 4, borderRadius: 2, overflow: 'hidden' },
  progressFill: { height: 4, borderRadius: 2 },
  exportBtnText: { color: '#ffffff', fontSize: 15, fontWeight: '400' },
});
