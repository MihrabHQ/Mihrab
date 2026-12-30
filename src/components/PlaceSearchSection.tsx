import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ColorValue,
} from 'react-native';
import { searchPlaces, type GeocodedPlace } from '../geocoding/nominatim';
import { suggestPlaces } from '../geocoding/suggestPlaces';
import { CheckIcon, SearchIcon } from '../theme/icons';
import {
  bannerEdgeStyle,
  cardEdgeStyle,
  inputChromeStyle,
  listRowBottomBorder,
} from '../theme/chrome';
import { RADIUS, SPACING } from '../theme/tokens';
import { TYPE } from '../theme/typography';

type Palette = {
  bg: ColorValue;
  text: ColorValue;
  muted: ColorValue;
  border: ColorValue;
  accent: ColorValue;
  accentBg: ColorValue;
  card: ColorValue;
  danger: ColorValue;
  flatChrome: boolean;
};

type Props = {
  /** Straight to the typing: on a page opened by asking to search. */
  autoFocus?: boolean;
  palette: Palette;
  onSelectPlace: (place: GeocodedPlace) => void;
  /**
   * What tapping a result means for the host. In an 'applied' host the tap
   * commits the location straight away (LocationCard, LocationSetup), so the
   * banner rightly says "Location applied". In a 'selected' host the tap only
   * fills a draft the user still has to name and save (SavedLocationsCard) —
   * where claiming "applied" was a lie that sent people back to a home screen
   * that had not changed. Default 'applied'.
   */
  confirmVariant?: 'applied' | 'selected';
};

export function PlaceSearchSection({
  palette,
  onSelectPlace,
  confirmVariant = 'applied',
  autoFocus = false,
}: Props) {
  const { t, i18n } = useTranslation();
  const [query, setQuery] = useState('');
  /** What the service answered to the last search pressed; null before one. */
  const [results, setResults] = useState<GeocodedPlace[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [appliedLabel, setAppliedLabel] = useState<string | null>(null);
  /** Counts the searches, and the letters typed since: an answer to an earlier one is not shown. */
  const asked = useRef(0);

  // While typing, the app's own places (`suggestPlaces`): OpenStreetMap's
  // service is asked when Search is pressed and never by itself. One letter
  // behind the typing is fine; a held-up field is not.
  const typed = useDeferredValue(query);
  const suggestions = useMemo(
    () => (results === null ? suggestPlaces(typed, i18n.language) : []),
    [typed, results, i18n.language],
  );
  const shown = results ?? suggestions;
  const canSearch = query.trim().length >= 2;

  const onType = (text: string) => {
    asked.current += 1;
    setQuery(text);
    setResults(null);
    setLoading(false);
    setFailed(false);
  };

  const onSearch = () => {
    if (!canSearch || loading) return;
    const mine = ++asked.current;
    setLoading(true);
    setFailed(false);
    setResults(null);
    // In the reader's language ("München" for de, "Munich" for en: #125).
    searchPlaces(query, i18n.language).then(
      rows => {
        if (mine !== asked.current) return;
        setResults(rows);
        setLoading(false);
      },
      e => {
        if (__DEV__) console.warn('searchPlaces failed:', e);
        if (mine !== asked.current) return;
        // Said in the reader's language, and with the places we have ourselves
        // still under it: the service's own words were English.
        setFailed(true);
        setLoading(false);
      },
    );
  };

  useEffect(() => {
    if (query.trim().length >= 2) {
      setAppliedLabel(null);
    }
  }, [query]);

  useEffect(() => {
    if (!appliedLabel) {
      return;
    }
    const t = setTimeout(() => setAppliedLabel(null), 5000);
    return () => clearTimeout(t);
  }, [appliedLabel]);

  const handleSelectPlace = (item: GeocodedPlace) => {
    const short = item.displayName.split(',').slice(0, 2).join(',').trim();
    onType('');
    setAppliedLabel(short);
    onSelectPlace(item);
  };

  return (
    <View style={styles.wrap}>
      <Text style={[styles.label, { color: palette.muted }]}>
        {t('placeSearch.label')}
      </Text>
      <View style={styles.field}>
        <TextInput
          testID="place-search"
          autoFocus={autoFocus}
          accessibilityLabel={t('placeSearch.label')}
          value={query}
          onChangeText={onType}
          onSubmitEditing={onSearch}
          returnKeyType="search"
          autoCorrect={false}
          autoCapitalize="none"
          placeholder={t('placeSearch.placeholder')}
          placeholderTextColor={palette.muted}
          style={[
            styles.input,
            inputChromeStyle(palette),
            {
              color: palette.text,
              backgroundColor: palette.bg,
            },
          ]}
        />
        <Pressable
          testID="place-search-go"
          accessibilityRole="button"
          accessibilityLabel={t('placeSearch.search')}
          accessibilityState={{ disabled: !canSearch, busy: loading }}
          disabled={!canSearch || loading}
          onPress={onSearch}
          style={({ pressed }) => [
            styles.go,
            { backgroundColor: palette.accentBg },
            (!canSearch || pressed) && styles.dim,
          ]}>
          {loading ? (
            <ActivityIndicator color={palette.accent} size="small" />
          ) : (
            <SearchIcon size={20} color={palette.accent} />
          )}
        </Pressable>
      </View>
      <Text style={[styles.hint, { color: palette.muted }]}>
        {/* Whose places they are is said where theirs are shown. */}
        {results !== null && results.length > 0 ? t('placeSearch.credit') : t('placeSearch.hint')}
      </Text>
      {appliedLabel != null && (
        <View
          style={[
            styles.appliedBanner,
            bannerEdgeStyle(palette),
            {
              backgroundColor: palette.accentBg,
            },
          ]}
          accessible
          accessibilityLiveRegion="polite"
          accessibilityLabel={`${
            confirmVariant === 'selected'
              ? t('placeSearch.selectedTitle')
              : t('placeSearch.appliedTitle')
          }: ${appliedLabel}`}>
          <CheckIcon size={19} color={palette.accent} />
          <View style={styles.appliedTextWrap}>
            <Text style={[styles.appliedTitle, { color: palette.text }]}>
              {confirmVariant === 'selected'
                ? t('placeSearch.selectedTitle')
                : t('placeSearch.appliedTitle')}
            </Text>
            <Text style={[styles.appliedSubtitle, { color: palette.muted }]}>
              {appliedLabel}
            </Text>
          </View>
        </View>
      )}
      {failed && (
        <Text accessibilityLiveRegion="polite" style={[styles.errorText, { color: palette.danger }]}>
          {t('placeSearch.searchFailed')}
        </Text>
      )}
      {!loading && results !== null && results.length === 0 && (
        <Text accessibilityLiveRegion="polite" style={[styles.noResults, { color: palette.muted }]}>
          {t('placeSearch.noResults')}
        </Text>
      )}
      {!loading && shown.length > 0 && (
        <View
          style={[
            styles.listCard,
            cardEdgeStyle(palette),
            { backgroundColor: palette.card },
          ]}>
          {shown.map((item, i) => (
            <Pressable
              key={`${item.latitude},${item.longitude},${i}`}
              accessibilityRole="button"
              accessibilityLabel={item.displayName}
              onPress={() => handleSelectPlace(item)}
              style={[
                styles.resultRow,
                listRowBottomBorder(palette, i === shown.length - 1),
              ]}>
              <Text style={[styles.resultTitle, { color: palette.text }]}>
                {(item.displayName.split(',')[0] ?? '').trim()}
              </Text>
              {/* What tells it from another of its name: the region and the country. */}
              <Text style={[styles.resultMeta, { color: palette.muted }]} numberOfLines={2}>
                {item.displayName.split(',').slice(1).join(',').trim() ||
                  `${item.latitude.toFixed(2)}°, ${item.longitude.toFixed(2)}°`}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: SPACING.sm,
  },
  label: {
    fontSize: TYPE.footnote.fontSize,
    marginBottom: 2,
  },
  field: { flexDirection: 'row', alignItems: 'stretch', gap: SPACING.sm },
  go: {
    width: 48,
    minHeight: 48,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dim: { opacity: 0.5 },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    fontSize: TYPE.body.fontSize,
  },
  hint: {
    fontSize: TYPE.label.fontSize,
    lineHeight: 16,
  },
  errorText: {
    fontSize: TYPE.callout.fontSize,
  },
  noResults: {
    fontSize: TYPE.footnote.fontSize,
    fontStyle: 'italic',
  },
  appliedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  appliedCheck: {
    fontSize: TYPE.title3.fontSize,
    fontWeight: '500',
  },
  appliedTextWrap: {
    flex: 1,
  },
  appliedTitle: {
    fontSize: TYPE.callout.fontSize,
    fontWeight: '400',
  },
  appliedSubtitle: {
    fontSize: TYPE.footnote.fontSize,
    marginTop: 2,
  },
  listCard: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    overflow: 'hidden',
  },
  resultRow: {
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  resultTitle: {
    fontSize: TYPE.callout.fontSize,
    fontWeight: '400',
  },
  resultMeta: {
    fontSize: TYPE.footnote.fontSize,
    marginTop: SPACING.xs,
  },
});
