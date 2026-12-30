// hover-ok: list-row / settings-row / sheet pressables. Hover-state
// treatment would visually noise these dense surfaces; the touch
// feedback (pressed opacity / ripple) is the right affordance here.
import { useLocationFreshness } from '../../prayer/locationFreshness';
import { askLiveRecheck } from '../../location/liveMove';
import { Fragment, memo, useCallback, useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { useLocationSettings } from '../../context/PrayerSettingsContext';
import { useAppPalette } from '../../hooks/useAppPalette';
import { useFontScale } from '../../hooks/useFontScale';
import { findPreset } from '../../settings/locationPresets';
import { locationSourceLine } from '../../settings/locationSourceLine';
import { standingOf } from '../../settings/ownTimetable';
import { switched, tableHere } from '../../ownTimetable/use';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { MY_LOCATION_KEY } from '../../settings/locationProviders';
import { cardEdgeStyle } from '../../theme/chrome';
import { RADIUS, SPACING } from '../../theme/tokens';
import { COLUMN_CHIP_W } from './QiblaChip';
import { useWindowSize } from '../../responsive/windowSize';
import { useBookPanePadding } from '../../native/FoldPosture';
import { TABULAR_MAX_FONT_SCALE } from '../../theme/textScale';
import { TYPE, typeStyle } from '../../theme/typography';
import { useSheetSides } from '../../responsive/sheetSides';
import { CheckIcon } from '../../theme/icons';

/** What the page's edges, the pin, the Qibla and the cog take of the hero's row, dp; and a letter of the name, about. */
const ROW_TAKEN = 218;
const LETTER = 8.2;

/**
 * Compact map-pin icon for the header-mounted LocationChip variant.
 * Same Feather-style stroke vocabulary as `HeaderToolbarIcons` so the
 * three header glyphs (pin, settings) read as a set rather than as
 * mismatched icons from different families.
 */
function PinIcon({ color, size = 22 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24"
      accessibilityElementsHidden importantForAccessibility="no">
      <Path
        d="M12 22s7-7 7-12a7 7 0 1 0-14 0c0 5 7 12 7 12z"
        stroke={color} strokeWidth={2}
        strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <Circle cx="12" cy="10" r="2.5" stroke={color} strokeWidth={2} fill="none" />
    </Svg>
  );
}

/** A clock standing still: the place is the last one found. */
function NotUpdatedIcon({ color, size }: { color: string; size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no">
      <Circle cx="12" cy="12" r="9" stroke={color} strokeWidth={2.4} fill="none" />
      <Path d="M12 7v5l3 2" stroke={color} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}

/**
 * Quick location switcher chip — task #18 follow-up wiring.
 *
 * Surfaces the current location near the top of HomeScreen as a tappable
 * chip. Opens a small bottom-sheet listing the user's saved location
 * presets so they can switch with one tap (no detour through Settings).
 *
 * Visibility rules — render only when:
 *   • `locationMode === 'manual'` (GPS mode has no static "active location"
 *     to chip), AND
 *   • the user has at least one saved preset (otherwise the chip would
 *     just show their coords with nothing to switch to).
 *
 * The chip itself displays the active preset name when one is selected,
 * or the `manualLocationLabel` / coords as fallback. Switching writes
 * `manualLatitude/Longitude/Label` + `activeLocationPresetId` in one
 * `updateSettings` call so the prayer-day re-fetch is debounced.
 */
type Props = {
  /**
   * When true, render as a slim header-mounted icon button (pin glyph
   * + truncated label) rather than the body chip. Used in HomeScreen's
   * navigation header next to the Settings gear so the chip lives in
   * the same row as the other top-level controls.
   */
  compactHeader?: boolean;
  /**
   * iPhone Duo: the pin alone, standing in the vertical bar's column under
   * the clock — the column is too narrow for the city's name, which stays
   * the button's accessibility hint and is in the sheet it opens.
   */
  column?: boolean;
  /**
   * Colours for the compact chip when it sits on the hero's sky rather
   * than on the theme's surface: the sky's own ink (skyModel.ts), so the
   * pin and the name read on a night sky in a light app and vice versa.
   */
  ink?: { text: string; muted: string; glyph?: string };
  /** The Qibla stands in the row with it (a phone's sky): "Auto" goes where the name leaves it no room, not the name's end. */
  besideQibla?: boolean;
  /**
   * Called from the selector's "Add new location" button — the caller
   * routes to Settings (and flashes the Saved Locations section) so the
   * user knows where to add a location.
   */
  onAddLocation?: () => void;
};

function LocationChipImpl({ compactHeader = false, column = false, ink, besideQibla = false, onAddLocation }: Props) {
  'use no memo'; // reads the source in force, the reader's own timetable among them (settings/ownTimetable.ts)
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  /**
   * A wide Android window (a foldable open, a tablet) lets the place name
   * have the room it is next to: at 210 "Mendocino County" was cut to
   * "Mendocino County Au…" on an 850 dp screen with half of it empty.
   * Half the pane the hero sits in, never more than 360. Phones and every
   * iOS device keep 210.
   */
  const { width: winW } = useWindowSize();
  const fontScale = useFontScale();
  const sides = useSheetSides();
  const bookPad = useBookPanePadding(winW);
  const paneW = winW - (bookPad?.paddingLeft ?? 0) - (bookPad?.paddingRight ?? 0); // rtl-safe: sums both sides
  const pinMaxWidth =
    Platform.OS === 'android' && paneW >= 600 ? Math.min(360, Math.round(paneW / 2)) : undefined;
  const { slice: settings, update: updateSettings } = useLocationSettings();
  const [open, setOpen] = useState(false);

  // Memoised, not a bare `?? []`: that literal is a NEW empty array on
  // every render, so every hook downstream that lists `presets` as a
  // dependency re-ran every time this chip drew.
  const presets = useMemo(
    () => settings.locationPresets ?? [],
    [settings.locationPresets],
  );
  const activePreset = useMemo(
    () => findPreset(presets, settings.activeLocationPresetId),
    [presets, settings.activeLocationPresetId],
  );

  // Automatic mode is anything that isn't explicit manual entry (GPS).
  const isAuto = settings.locationMode !== 'manual';
  // "Auto" says the place follows the phone. When the last search for it
  // ended with no fresh position, the place is only the last one known, and
  // the badge says that instead (`locationFreshness.ts`).
  const notUpdated = useLocationFreshness().status === 'notUpdated';
  const autoBadge = notUpdated
    ? t('home.autoNotUpdated', 'Not updated')
    : t('home.autoBadge');

  const chipLabel = useMemo(() => {
    if (isAuto) {
      // Prefer the reverse-geocoded city name; fall back to last-known coords,
      // then to a "locating…" placeholder before the first fix lands.
      if (settings.autoLocationLabel) return settings.autoLocationLabel;
      if (
        settings.lastFetchedLatitude != null &&
        settings.lastFetchedLongitude != null
      ) {
        return `${settings.lastFetchedLatitude.toFixed(2)}°, ${settings.lastFetchedLongitude.toFixed(2)}°`;
      }
      return t('home.locating');
    }
    if (activePreset) return activePreset.name;
    if (settings.manualLocationLabel) return settings.manualLocationLabel;
    return `${settings.manualLatitude.toFixed(2)}°, ${settings.manualLongitude.toFixed(2)}°`;
  }, [
    isAuto,
    settings.autoLocationLabel,
    settings.lastFetchedLatitude,
    settings.lastFetchedLongitude,
    activePreset,
    settings.manualLocationLabel,
    settings.manualLatitude,
    settings.manualLongitude,
    t,
  ]);

  const onClose = useCallback(() => setOpen(false), []);

  // Tapping the chip always opens the location selector — even with no
  // saved presets, since the sheet always offers "Add new location".
  const onPressChip = useCallback(() => setOpen(true), []);

  const onAdd = useCallback(() => {
    setOpen(false);
    onAddLocation?.();
  }, [onAddLocation]);

  /**
   * Back to the GPS.
   *
   * The sheet could send you to a saved city and not bring you home: every
   * row switched the app to manual and none switched it back, so "check on
   * my family's city" was a one-way trip that ended in Settings. The active
   * preset id is cleared with it — nothing in the list is in use while the
   * app is following the phone.
   */
  const onUseAuto = useCallback(() => {
    // Already on it: nothing changes in the settings, so nothing would
    // look again — and "My location", tapped, should find the phone.
    if (isAuto) askLiveRecheck();
    updateSettings({
      locationMode: 'automatic',
      activeLocationPresetId: undefined,
    });
    setOpen(false);
  }, [isAuto, updateSettings]);

  // "Not updated", explained where the reader looks for it, with the way
  // to try again (Today's own search, `liveMove.ts`).
  const onRetryLocation = useCallback(() => {
    askLiveRecheck();
    setOpen(false);
  }, []);

  /**
   * The mosque's own timetable or the app's times, for the place on show and
   * under its row: only where the reader has loaded one that is not over
   * (Settings › Prayer times › Your mosque's timetable).
   */
  const now = new Date();
  const { table, used } = open ? tableHere(settings, now) : { table: null, used: false };
  const timesHere =
    table && standingOf(table, now).state !== 'over' ? (
      <View style={styles.timesHere}>
        <SegmentedControl
          testID="location-own-timetable"
          accessibilityLabel={t('ownTimetable.useHere')}
          segments={[
            { key: 'own', label: table.name || t('providers.own_timetable.name') },
            { key: 'app', label: t('ownTimetable.appTime', { time: '' }).trim() },
          ]}
          value={used ? 'own' : 'app'}
          onChange={key => updateSettings(switched(settings.ownTimetables, table, key === 'own', Date.now()))}
        />
      </View>
    ) : null;

  const onPick = useCallback(
    (id: string) => {
      const preset = findPreset(presets, id);
      if (!preset) return;
      updateSettings({
        // Picking a saved location switches to manual mode — so the chip
        // works as a real switcher even when currently on automatic.
        locationMode: 'manual',
        manualLatitude: preset.latitude,
        manualLongitude: preset.longitude,
        manualLocationLabel: preset.label,
        activeLocationPresetId: preset.id,
      });
      setOpen(false);
    },
    [presets, updateSettings],
  );

  // The chip always renders now — in manual mode it shows the saved
  // location, in automatic mode the reverse-geocoded city + an "Auto" badge
  // so the current location is always visible next to the gear.

  const autoFits =
    !besideQibla || (chipLabel.length + 2 + autoBadge.length) * LETTER * Math.min(fontScale, TABULAR_MAX_FONT_SCALE) <= winW - ROW_TAKEN;

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('home.switchLocation')}
        accessibilityHint={isAuto && notUpdated ? `${chipLabel}, ${autoBadge}` : chipLabel}
        onPress={onPressChip}
        hitSlop={compactHeader ? 10 : undefined}
        style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) =>
          column
            ? [
                styles.columnChip,
                { backgroundColor: palette.card, borderColor: palette.border },
                pressed && { opacity: 0.6 },
                hovered && { opacity: 0.85 },
              ]
            : compactHeader
            ? [
                styles.headerPin,
                pinMaxWidth != null && { maxWidth: pinMaxWidth },
                pressed && { opacity: 0.6 },
                hovered && { opacity: 0.85 },
              ]
            : [
                styles.chip,
                {
                  backgroundColor: palette.card,
                  borderRadius: RADIUS.full,
                  ...cardEdgeStyle(palette),
                },
                pressed && { opacity: 0.7 },
                hovered && { opacity: 0.92 },
              ]
        }>
        {column ? (
          <PinIcon color={ink ? (ink.glyph ?? ink.text) : palette.accentSolid} size={22} />
        ) : compactHeader ? (
          // Pin glyph + the active location's name. The label is
          // truncated to a single line with ellipsis so a long preset
          // name (e.g. "Stockholm, Sweden") doesn't push the Settings
          // gear off-screen on smaller iPhones; full name is in the
          // accessibilityHint above for screen-reader users.
          <View style={styles.headerPinRow}>
            <PinIcon color={ink ? (ink.glyph ?? ink.text) : palette.accentSolid} size={20} />
            {/* Not updated: a mark beside the pin, and the words in the
                sheet it opens. In words here they took the name's room, on
                the largest phones too ("Not updated Stockhol…"). */}
            {isAuto && notUpdated ? (
              <NotUpdatedIcon color={ink ? ink.muted : palette.accentSolid} size={14} />
            ) : null}
            {/* City name + an inline "· Auto" suffix in the accent colour.
                Nested Text (rather than a sibling pill) is used deliberately:
                iOS's native header wraps headerRight in a glass capsule that
                drops extra flex children, so a separate badge View vanished
                there. An inline nested Text always renders. */}
            <Text
              numberOfLines={1}
              ellipsizeMode="tail"
              // The hero's row: capped where the countdown is, so the
              // city is not pushed off the row by its own badge.
              maxFontSizeMultiplier={TABULAR_MAX_FONT_SCALE}
              style={[styles.headerPinLabel, { color: ink ? ink.text : palette.text }]}>
              {chipLabel}
              {isAuto && !notUpdated && autoFits ? (
                <Text style={{ color: ink ? ink.muted : palette.accentSolid }}>
                  {'  '}
                  {autoBadge}
                </Text>
              ) : null}
            </Text>
          </View>
        ) : (
          <>
            <View style={styles.chipLabelRow}>
              <Text
                numberOfLines={1}
                style={[typeStyle('callout'), styles.chipText, { color: palette.text }]}>
                {chipLabel}
              </Text>
              {isAuto ? (
                <Text
                  style={[
                    styles.autoBadge,
                    {
                      color: palette.accent,
                      backgroundColor: palette.accentBg,
                    },
                  ]}>
                  {autoBadge}
                </Text>
              ) : null}
            </View>
            <Text style={[typeStyle('caption'), { color: palette.muted }]}>
              {t('home.switchLocation')}
            </Text>
          </>
        )}
      </Pressable>

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={onClose}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('home.switchLocation')}
          style={[
            styles.backdrop,
            { paddingLeft: SPACING.md + sides.left, paddingRight: SPACING.md + sides.right }, // rtl-safe: physical edges
            { backgroundColor: palette.overlay },
          ]}
          onPress={onClose}>
          <Pressable
            // Inner Pressable swallows backdrop taps so the sheet stays open
            // when tapped on its own surface. Not interactive itself — the
            // children (preset rows) carry the accessible affordances.
            accessible={false}
            onPress={() => {}}
            style={[
              styles.sheet,
              {
                backgroundColor: palette.card,
                borderRadius: RADIUS.lg,
                ...cardEdgeStyle(palette),
              },
            ]}>
            <Text style={[typeStyle('headline'), { color: palette.text, marginBottom: SPACING.sm }]}>
              {t('locations.title')}
            </Text>
            {/* The GPS, as a row of its own — the way back from a saved
                city, and the only one there has ever needed to be. Always
                first: it is where most people are most of the time. */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('locations.useAuto', 'My location')}
              accessibilityState={{ selected: isAuto }}
              onPress={onUseAuto}
              style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                styles.row,
                isAuto && { backgroundColor: palette.accentBg },
                pressed && { opacity: 0.75 },
                hovered && { opacity: 0.92 },
              ]}>
              <View style={{ flex: 1 }}>
                <Text style={[typeStyle('body'), { color: palette.text }]} numberOfLines={1}>
                  {t('locations.useAuto', 'My location')}
                </Text>
                {/* Each location keeps its own source (`locationProviders.ts`). */}
                <Text style={[typeStyle('footnote'), { color: palette.muted }]} numberOfLines={1}>
                  {locationSourceLine(
                    settings,
                    MY_LOCATION_KEY,
                    settings.lastFetchedLatitude != null && settings.lastFetchedLongitude != null
                      ? { latitude: settings.lastFetchedLatitude, longitude: settings.lastFetchedLongitude }
                      : null,
                    t,
                  )}
                </Text>
              </View>
              {isAuto ? (
                <CheckIcon size={17} color={palette.accent} />
              ) : null}
            </Pressable>
            {isAuto && notUpdated ? (
              <View style={styles.notUpdated}>
                <Text style={[typeStyle('footnote'), { color: palette.muted }]}>
                  {t('locations.notUpdatedHelp')}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('common.retry')}
                  onPress={onRetryLocation}
                  style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                    styles.notUpdatedRetry,
                    pressed && { opacity: 0.6 },
                    hovered && { opacity: 0.85 },
                  ]}>
                  <Text style={[typeStyle('callout'), { color: palette.accent }]}>
                    {t('common.retry')}
                  </Text>
                </Pressable>
              </View>
            ) : null}
            {presets.length === 0 ? (
              <Text
                style={[
                  typeStyle('callout'),
                  { color: palette.muted, marginBottom: SPACING.sm },
                ]}>
                {t('locations.empty')}
              </Text>
            ) : null}
            {isAuto ? timesHere : null}
            {!isAuto && !activePreset ? timesHere : null}
            {presets.map(preset => {
              // Only while the app is actually on it. On automatic the
              // stored id is a memory of the last one used, not a claim
              // about what the times on screen are for.
              const isActive =
                !isAuto && preset.id === settings.activeLocationPresetId;
              return (
                <Fragment key={preset.id}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={preset.name}
                  accessibilityState={{ selected: isActive }}
                  onPress={() => onPick(preset.id)}
                  style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                    styles.row,
                    isActive && { backgroundColor: palette.accentBg },
                    pressed && { opacity: 0.75 }, hovered && { opacity: 0.92 },
                  ]}>
                  <View style={{ flex: 1 }}>
                    <Text style={[typeStyle('body'), { color: palette.text }]} numberOfLines={1}>
                      {preset.name}
                    </Text>
                    <Text style={[typeStyle('footnote'), { color: palette.muted }]} numberOfLines={1}>
                      {locationSourceLine(settings, preset.id, { latitude: preset.latitude, longitude: preset.longitude }, t)}
                    </Text>
                  </View>
                  {isActive ? (
                    <CheckIcon size={17} color={palette.accent} />
                  ) : null}
                </Pressable>
                {isActive ? timesHere : null}
                </Fragment>
              );
            })}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('locations.add')}
              onPress={onAdd}
              style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                styles.addRow,
                { borderTopColor: palette.border },
                pressed && { opacity: 0.7 },
                hovered && { opacity: 0.92 },
              ]}>
              <Text style={[typeStyle('body'), styles.addLabel, { color: palette.accent }]}>
                + {t('locations.add')}
              </Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

export const LocationChip = memo(LocationChipImpl);

const styles = StyleSheet.create({
  timesHere: { paddingHorizontal: SPACING.sm, paddingVertical: SPACING.xs },
  notUpdated: {
    paddingHorizontal: SPACING.sm,
    paddingTop: SPACING.xs,
  },
  notUpdatedRetry: {
    alignSelf: 'flex-start',
    minHeight: 44,
    justifyContent: 'center',
  },
  // Slim header-mounted variant: pin glyph + truncated location label,
  // sitting in the same icon-row context as HeaderToolbarIcons. The
  // maxWidth keeps a long preset name from pushing the Settings gear
  // off the right edge on the smallest supported iPhones (~375 pt).
  // A chip in a vertical bar's column, matching the Qibla chip under it.
  columnChip: {
    width: COLUMN_CHIP_W,
    height: COLUMN_CHIP_W,
    borderRadius: RADIUS.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerPin: {
    paddingHorizontal: SPACING.sm,
    // Gives way to the cog beside it in the header (HomeHeaderControls).
    flexShrink: 1,
    minWidth: 0,
    paddingVertical: SPACING.xs,
    alignItems: 'center',
    justifyContent: 'center',
    // Roomier than before so the city name AND the "Auto" badge both fit; the
    // label truncates (numberOfLines=1) before the badge gets squeezed out.
    maxWidth: 210,
  },
  headerPinRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    flexShrink: 1,
    // The pin centres its row, and a centred child is not shrunk to its
    // parent on the web (Yoga does it): without this a long name ran out
    // of the pin both ways, its start cut off by the screen's edge.
    maxWidth: '100%',
  },
  headerPinLabel: {
    fontSize: TYPE.callout.fontSize,
    fontWeight: '400',
    flexShrink: 1,
  },
  chipLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    flexShrink: 1,
  },
  // Small "Auto" pill shown when the app is on automatic (GPS) location.
  // flexShrink:0 so it never gets squeezed out — the city label truncates
  // instead (seen clipped on iOS where the name filled the whole chip).
  autoBadge: {
    fontSize: TYPE.label.fontSize,
    fontWeight: '400',
    paddingHorizontal: SPACING.xs,
    paddingVertical: 1,
    borderRadius: RADIUS.sm,
    overflow: 'hidden',
    flexShrink: 0,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.md,
    alignSelf: 'flex-start',
  },
  chipText: { fontWeight: '400', flexShrink: 1 },
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    padding: SPACING.md,
  },
  sheet: {
    padding: SPACING.md,
    gap: SPACING.xs,
  },
  row: {
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADIUS.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  addRow: {
    marginTop: SPACING.xs,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.xs,
    paddingHorizontal: SPACING.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  addLabel: {
    fontWeight: '400',
  },
});
