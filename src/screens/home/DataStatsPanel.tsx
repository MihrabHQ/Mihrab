// tokens-ok: status semaphore (ok / warning) in a diagnostics panel — universal, not the accent
import { getProviderLabel } from '../../settings/providersCatalog';
import { memo, useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { usePrayerSettings } from '../../context/PrayerSettingsContext';
import { useAppPalette } from '../../hooks/useAppPalette';
import { useClockFormatter } from '../../hooks/useClockFormatter';
import type { AppPalette } from '../../theme/appPalette';
import { cardEdgeStyle } from '../../theme/chrome';
import { HOME_CARD_RADIUS } from './tokens';
import {
  getDataStatus,
  recordDataSource,
  type DataStatus,
  type ServerDatasetId,
} from '../../prayer/dataStatus';
import { bashkortostanTable, dagestanTable, jakimTable, kmdbTable, londonTable, muisTable, shuroTable } from '../../providers/nationalTables';
import { isMinistryTimetable } from '../../providers/ministryTimetables';
import {
  getNamazvaktiTimes,
  namazvaktiHeld,
  pollNamazvaktiIndexNow,
} from '../../providers/namazvakti';
import { getCacheStatus } from '../../prayer/prayerStorage';
import {
  getEffectiveDataProvider,
  resolveCoordsFromSettings,
} from '../../settings/effectiveProvider';
import {
  nextNamazvaktiServerRunAfter,
  nextNationalTableServerRunAfter,
} from '../../config/datasets';
import type { DataSource } from '../../providers/types';
import type { PrayerDataProviderId } from '../../settings/types';
import { RADIUS, SPACING } from '../../theme/tokens';
import { TYPE } from '../../theme/typography';
import { dateLocale } from '../../i18n/dateLocale';
import type { TextKey } from '../../i18n/textKey';

/**
 * The prepared datasets, in the order the panel lists them, each with the
 * provider that reads it and the server-run schedule to expect.
 */
const SERVERS: {
  id: ServerDatasetId;
  provider: PrayerDataProviderId;
  labelKey: TextKey;
  labelDefault: string;
  nextRun: () => Date;
  /**
   * Why this dataset's window is the size it is, where the number alone is
   * misleading — Malaysia's. It is the difference between "the
   * build is broken" and "that is everything the ministry publishes".
   */
  coverageNoteKey?: TextKey;
  coverageNoteDefault?: string;
}[] = [
  {
    id: 'muis',
    provider: 'muis',
    labelKey: 'dataStats.serverSingapore',
    labelDefault: 'Singapore · MUIS',
    nextRun: nextNationalTableServerRunAfter,
  },
  {
    id: 'jakim',
    provider: 'jakim',
    labelKey: 'dataStats.serverMalaysia',
    labelDefault: 'Malaysia · JAKIM e-Solat',
    nextRun: nextNationalTableServerRunAfter,
    coverageNoteKey: 'dataStats.jakimWindow',
    coverageNoteDefault:
      'JAKIM publishes the current year only, so this window ends on 31 December and starts again when the new year is published in the first days of January.',
  },
  {
    id: 'kmdb',
    provider: 'kmdb',
    labelKey: 'dataStats.serverKyrgyzstan',
    labelDefault: 'Kyrgyzstan · Spiritual Administration',
    nextRun: nextNationalTableServerRunAfter,
  },
  {
    id: 'shuro',
    provider: 'shuro',
    labelKey: 'dataStats.serverTajikistan',
    labelDefault: 'Tajikistan · Islamic Centre',
    nextRun: nextNationalTableServerRunAfter,
    coverageNoteKey: 'dataStats.shuroWindow',
    coverageNoteDefault:
      'The Centre sets its table year by year and publishes the last months late, so this window can be short near the end of a year.',
  },
  {
    id: 'dagestan',
    provider: 'dagestan',
    labelKey: 'dataStats.serverDagestan',
    labelDefault: 'Dagestan · Muftiate',
    nextRun: nextNationalTableServerRunAfter,
  },
  {
    id: 'bashkortostan',
    provider: 'bashkortostan',
    labelKey: 'dataStats.serverBashkortostan',
    labelDefault: 'Bashkortostan · DUM RB',
    nextRun: nextNationalTableServerRunAfter,
  },
  {
    id: 'london',
    provider: 'london',
    labelKey: 'dataStats.serverLondon',
    labelDefault: 'London · Unified Prayer Timetable',
    nextRun: nextNationalTableServerRunAfter,
    coverageNoteKey: 'dataStats.londonWindow',
    coverageNoteDefault:
      'The timetable is published a year at a time, so this window ends on 31 December and starts again when the new year is published.',
  },
  {
    // Not a mirror of times but an index of the site's cities: its coverage
    // is how many it has placed on the map, and each city's year comes from
    // the site itself, once a year.
    id: 'namazvakti',
    provider: 'namazvakti',
    labelKey: 'dataStats.serverNamazvakti',
    labelDefault: 'Türkiye Takvimi · namazvakti.com',
    nextRun: nextNamazvaktiServerRunAfter,
    coverageNoteKey: 'dataStats.namazvaktiIndex',
    coverageNoteDefault:
      'An index of the cities the site lists, not of times: the phone finds its nearest city here and fetches that city’s year from the site.',
  },
];

type DeviceCache = { total: number; lastFetchedAt: string | null };

// Semantic status colours — universal (not the user accent), used sparingly.
const OK_GREEN = '#3fae6b';
const WARN_AMBER = '#d99a2b';

/**
 * Home-screen data-diagnostics card (shown at the bottom when the hidden
 * `showDataStats` flag is on — unlocked via 5 taps on the version in Settings).
 */
function DataStatsPanelImpl() {
  'use no memo'; // reads the source in force, the reader's own timetables among them (settings/ownTimetable.ts)
  const { t, i18n } = useTranslation();
  const { settings, updateSettings } = usePrayerSettings('locationMode', 'manualLatitude', 'manualLongitude', 'lastFetchedLatitude', 'lastFetchedLongitude', 'dataProviderAuto', 'dataProvider', 'calculationMethod', 'school', 'dataStatsExpanded');
  const { palette } = useAppPalette();
  const clock = useClockFormatter();
  const [status, setStatus] = useState<DataStatus | null>(null);
  const [cache, setCache] = useState<DeviceCache | null>(null);
  // Which dataset this phone is actually being served by, so the panel can
  // mark it. Null when the effective provider is not a prepared dataset.
  const [active, setActive] = useState<ServerDatasetId | null>(null);
  // namazvakti.com: the city this phone is served by, and when its year came.
  const [nvHeld, setNvHeld] = useState<Awaited<ReturnType<typeof namazvaktiHeld>>>(null);

  const load = useCallback(() => {
    const coords = resolveCoordsFromSettings(settings);
    const provider = coords
      ? getEffectiveDataProvider(
          settings.dataProviderAuto,
          settings.dataProvider,
          coords,
          settings.calculationMethod,
        )
      : null;

    setActive(SERVERS.find(s => s.provider === provider)?.id ?? null);

    void (async () => {
      // Every server, whichever one is serving this phone. The panel reports
      // on all of them, and a dataset that is never polled reads "not checked
      // yet" for ever.
      await Promise.all(
        [
          pollNamazvaktiIndexNow(),
          muisTable.pollServerIndexNow(),
          jakimTable.pollServerIndexNow(),
          londonTable.pollServerIndexNow(),
          kmdbTable.pollServerIndexNow(),
          shuroTable.pollServerIndexNow(),
          dagestanTable.pollServerIndexNow(),
          bashkortostanTable.pollServerIndexNow(),
        ].map(p =>
          p.catch(() => {
            /* offline — keep whatever was recorded before */
          }),
        ),
      );
      if (coords && (provider === 'islamiska_forbundet' || provider === 'habous' || provider === 'marw' || provider === 'kemenag' || provider === 'diyanet' || provider === 'igmg' || provider === 'iggo' || provider === 'dumrt' || provider === 'cdum' || provider === 'kmsh' || provider === 'grandmufti' || provider === 'banuri' || provider === 'uae' || provider === 'tehran' || provider === 'wifaq' || provider === 'tunisia' || provider === 'saudi' || provider === 'norway' || provider === 'maldives' || provider === 'oman' || provider === 'srilanka' || provider === 'mjc' || (provider != null && isMinistryTimetable(provider)))) {
        // Calculated on the phone (the authority's method and correction list): nothing to poll or hold.
        await recordDataSource('local');
      }
      if (coords && provider === 'namazvakti') {
        try {
          // From what the phone holds — the panel asks the site nothing.
          const r = await getNamazvaktiTimes({
            latitude: coords.latitude,
            longitude: coords.longitude,
            date: new Date(),
            school: settings.school,
            offline: true,
          });
          if (r.source) await recordDataSource(r.source);
        } catch {
          /* no held day — leave the last recorded source */
        }
        setNvHeld(await namazvaktiHeld(coords.latitude, coords.longitude));
      } else {
        setNvHeld(null);
      }
      setStatus(await getDataStatus());
    })();

    if (!coords || !provider) {
      setCache(null);
      return;
    }
    getCacheStatus({
      provider,
      latitude: coords.latitude,
      longitude: coords.longitude,
      calculationMethod: settings.calculationMethod,
      school: settings.school,
    })
      .then(cs =>
        setCache({ total: cs.totalDaysCached, lastFetchedAt: cs.lastFetchedAt }),
      )
      .catch(() => setCache(null));
  }, [settings]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const dash = t('dataStats.never', '—');
  const fmt = (iso: string | null | undefined): string => {
    if (!iso) return dash;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return dash;
    try {
      return d.toLocaleString(dateLocale(i18n.language), {
        dateStyle: 'medium',
        timeStyle: 'short',
      });
    } catch {
      return d.toLocaleString(dateLocale(i18n.language));
    }
  };

  const sourceLabel = (src: DataSource | null | undefined): string => {
    switch (src) {
      case 'cdn':
        return t('dataStats.sourceCdn');
      case 'seed':
        return t('dataStats.sourceSeed');
      case 'namazvakti':
        return t('dataStats.sourceNamazvakti');
      case 'aladhan':
        return t('dataStats.sourceAladhan');
      case 'own':
        return getProviderLabel('own_timetable');
      case 'local':
        return t('dataStats.sourceLocal');
      default:
        return t('dataStats.sourceUnknown');
    }
  };

  // The pill reports the dataset in use, not "the last one that answered".
  const statusMeta = (): { color: string; label: string } => {
    switch (active ? status?.servers[active]?.status : undefined) {
      case 'ok':
        return { color: OK_GREEN, label: t('dataStats.serverOk') };
      case 'warning':
        return { color: WARN_AMBER, label: t('dataStats.serverWarning') };
      default:
        return { color: palette.mutedSolid, label: t('dataStats.serverUnknown') };
    }
  };

  const sm = statusMeta();
  const expanded = settings.dataStatsExpanded;
  const coverageOf = (id: ServerDatasetId): string => {
    if (id === 'namazvakti') {
      const s = status?.servers.namazvakti;
      if (s?.citiesLocated == null || s.citiesListed == null) return dash;
      return t('dataStats.citiesPlaced', {
        located: s.citiesLocated.toLocaleString(dateLocale(i18n.language)),
        listed: s.citiesListed.toLocaleString(dateLocale(i18n.language)),
      });
    }
    const days = status?.servers[id]?.minCoverageDays;
    return days != null ? `${days} ${t('dataStats.daysUnit')}` : dash;
  };

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: palette.card,
          borderRadius: HOME_CARD_RADIUS,
          ...cardEdgeStyle(palette),
        },
      ]}>
      {/* ── THE HEADER IS THE CONTROL ───────────────────────────────
          Folded, this row is the whole card. It keeps the status dot,
          which is the one fact worth a glance at a diagnostics panel;
          everything under it is for the visit where something looks
          wrong.

          `accessibilityState.expanded` rather than a pair of strings for
          "Expand" and "Collapse": both platforms' screen readers say it
          themselves, in the reader's own language, and a label that has
          to be translated thirteen times to say what the platform
          already says is a label that can drift. */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('dataStats.title')}
        accessibilityState={{ expanded }}
        onPress={() => updateSettings({ dataStatsExpanded: !expanded })}
        style={styles.header}>
        <Text style={[styles.title, { color: palette.muted }]}>
          {t('dataStats.title')}
        </Text>
        <View style={styles.statusPill}>
          <View style={[styles.dot, { backgroundColor: sm.color }]} />
          <Text style={[styles.statusText, { color: sm.color }]}>{sm.label}</Text>
        </View>
        <Text style={[styles.chevron, { color: palette.accentSolid }]}>
          {expanded ? '\u2303' : '\u2304'}
        </Text>
      </Pressable>

      {!expanded ? null : (
      <>
      {/* source — the headline fact, in an accent pill */}
      <View style={styles.sourceRow}>
        <Text style={[styles.sourceLabel, { color: palette.muted }]}>
          {t('dataStats.source')}
        </Text>
        <View style={[styles.sourcePill, { backgroundColor: palette.accentBg }]}>
          <Text
            style={[styles.sourceValue, { color: palette.accent }]}
            numberOfLines={1}>
            {sourceLabel(status?.lastSource)}
          </Text>
        </View>
      </View>

      <View style={[styles.groupGap, { borderTopColor: palette.border }]} />

      {/* When timings last landed from the provider. This used to be the
          last line of the Today hero — diagnostics in the most prominent
          card in the app — and it lives here now, with the rest of the
          facts about the data (docs/design/redesign-plan.md, B.1.2). */}
      <Row
        palette={palette}
        label={t('dataStats.lastUpdated')}
        value={
          cache?.lastFetchedAt
            ? `⁦${clock.fromDate(new Date(cache.lastFetchedAt))}⁩`
            : dash
        }
      />
      <Row palette={palette} label={t('dataStats.daysStored')} value={cache ? `${cache.total} ${t('dataStats.daysUnit')}` : dash} last />

      {/* One block per prepared dataset: each its own server, build job and
          window. They used to share a single set of rows, so a phone could be
          shown another country's coverage under a heading that named neither. */}
      {SERVERS.map(server => (
        <View key={server.id}>
          <View style={[styles.groupGap, { borderTopColor: palette.border }]} />
          <View style={styles.serverHead}>
            <Text style={[styles.serverName, { color: palette.muted }]}>
              {t(server.labelKey, { defaultValue: server.labelDefault })}
            </Text>
            {active === server.id && (
              <View
                style={[styles.activeTag, { backgroundColor: palette.accentBg }]}>
                <Text style={[styles.activeTagText, { color: palette.accent }]}>
                  {t('dataStats.inUse', { defaultValue: 'in use' })}
                </Text>
              </View>
            )}
          </View>
          <Row
            palette={palette}
            label={t('dataStats.serverCoverage')}
            value={coverageOf(server.id)}
          />
          {server.coverageNoteKey ? (
            <Text style={[styles.note, { color: palette.muted }]}>
              {t(server.coverageNoteKey, {
                defaultValue: server.coverageNoteDefault,
              })}
            </Text>
          ) : null}
          {server.id === 'namazvakti' && active === 'namazvakti' ? (
            <>
              <Row
                palette={palette}
                label={t('dataStats.nearestCity')}
                value={
                  nvHeld
                    ? `${nvHeld.city.name} · ${Math.round(nvHeld.city.distanceKm)} km`
                    : dash
                }
              />
              <Row
                palette={palette}
                label={t('dataStats.yearFetched')}
                value={fmt(nvHeld?.fetchedAt)}
              />
            </>
          ) : null}
          <Row
            palette={palette}
            label={t('dataStats.serverRun')}
            value={fmt(status?.servers[server.id]?.builtAt)}
          />
          <Row
            palette={palette}
            label={t('dataStats.nextServerRun')}
            value={fmt(server.nextRun().toISOString())}
          />
          <Row
            palette={palette}
            label={t('dataStats.nextCheck')}
            value={fmt(status?.servers[server.id]?.nextCheckDue)}
            last
          />
        </View>
      ))}
      </>
      )}
    </View>
  );
}

function Row({
  palette,
  label,
  value,
  last,
}: {
  palette: AppPalette;
  label: string;
  value: string;
  last?: boolean;
}) {
  return (
    <View
      style={[
        styles.row,
        !last && {
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: palette.border,
        },
      ]}>
      <Text style={[styles.rowLabel, { color: palette.muted }]}>{label}</Text>
      <Text style={[styles.rowValue, { color: palette.text }]} numberOfLines={2}>
        {value}
      </Text>
    </View>
  );
}

export const DataStatsPanel = memo(DataStatsPanelImpl);

const styles = StyleSheet.create({
  chevron: {
    fontSize: TYPE.callout.fontSize,
    lineHeight: 18,
    fontWeight: '500',
    marginStart: SPACING.sm,
    includeFontPadding: false,
  },
  card: {
    marginTop: SPACING.md,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.lg,
  },
  title: {
    fontSize: TYPE.label.fontSize,
    fontWeight: '400',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  dot: { width: 7, height: 7, borderRadius: RADIUS.xs },
  statusText: { fontSize: TYPE.label.fontSize, fontWeight: '500' },
  sourceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.xs,
    gap: SPACING.md,
  },
  sourceLabel: { fontSize: TYPE.callout.fontSize, fontWeight: '400' },
  sourcePill: {
    borderRadius: RADIUS.full,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    flexShrink: 1,
  },
  sourceValue: { fontSize: TYPE.footnote.fontSize, fontWeight: '500' },
  serverHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
    marginBottom: 2,
  },
  serverName: {
    fontSize: TYPE.label.fontSize,
    fontWeight: '400',
    flexShrink: 1,
  },
  activeTag: { borderRadius: RADIUS.full, paddingHorizontal: SPACING.sm, paddingVertical: 2 },
  activeTagText: { fontSize: TYPE.caption.fontSize, fontWeight: '500' },
  groupGap: {
    marginTop: SPACING.md,
    marginBottom: 2,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingVertical: SPACING.md,
    gap: SPACING.md,
  },
  // Sits under the coverage row it explains, not in the row's own grid.
  note: { fontSize: TYPE.caption.fontSize, lineHeight: 15, paddingBottom: SPACING.md },
  rowLabel: { fontSize: TYPE.footnote.fontSize, flexShrink: 0 },
  rowValue: {
    fontSize: TYPE.footnote.fontSize,
    fontWeight: '400',
    flexShrink: 1,
    textAlign: 'right',
  },
});
