/**
 * Settings → Prayer times → Your mosque's timetable.
 *
 * For a mosque that prays by times of its own (discussion #184). The app
 * writes the file, filled in with its own times; the reader changes them in a
 * spreadsheet and opens it here; it is held to the sun and shown beside the
 * app's times before it is used (`src/ownTimetable/`). From then on it is the
 * source for its place, for the day, the alerts and the widgets alike.
 */
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Button } from '../../../components/ui/Button';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { usePrayerSettings } from '../../../context/PrayerSettingsContext';
import { useAppPalette } from '../../../hooks/useAppPalette';
import { useClockFormatter } from '../../../hooks/useClockFormatter';
import { useRenderClock } from '../../../hooks/useRenderClock';
import { dateLocale } from '../../../i18n/dateLocale';
import type { TextKey } from '../../../i18n/textKey';
import { hasFilePicker, pickFile } from '../../../native/FilePicker';
import type { CsvProblem, OwnCell } from '../../../ownTimetable/csv';
import { readFor, templateFor, yearToFill, type LoadResult, type Preview } from '../../../ownTimetable/load';
import { getEffectiveDataProvider, resolveCoordsFromSettings } from '../../../settings/effectiveProvider';
import { MOST_TABLES, OWN_KEYS, WHOLE_YEAR, dateOfKey, liveTables, noteOwnTimetables, ownDayCount, ownLastDay, removedTable, standingOf, tableAt, tableOfPlace, withTable, type OwnTimetable } from '../../../settings/ownTimetable';
import type { PrayerAppSettings } from '../../../settings/types';
import { discardExportFile, handOver, writeTextFile } from '../../../sync/exportFile';
import { utf8Decode } from '../../../sync/secureRandom';
import { SPACING } from '../../../theme/tokens';
import { typeStyle } from '../../../theme/typography';
import { quiet } from '../../../utils/quiet';
import { SettingsBlock, SettingsGroup, SettingsLinkRow, SettingsToggleRow } from '../SettingsGroup';
import { SettingsPage } from '../SettingsPage';
import { sharedSettingsStyles as s } from '../sharedStyles';

const PROBLEM: Record<CsvProblem['code'], TextKey> = {
  spreadsheet: 'ownTimetable.errSpreadsheet',
  empty: 'ownTimetable.errEmpty',
  headings: 'ownTimetable.errHeadings',
  tooLong: 'ownTimetable.errTooLong',
  date: 'ownTimetable.errDate',
  time: 'ownTimetable.errTime',
  order: 'ownTimetable.errOrder',
  gap: 'ownTimetable.errGap',
};
/** Days named one by one; the rest are a number. */
const NAMED = 5;

function placeName(settings: Pick<PrayerAppSettings, 'locationMode' | 'activeLocationPresetId' | 'locationPresets' | 'manualLocationLabel' | 'autoLocationLabel'>): string {
  if (settings.locationMode !== 'manual') return settings.autoLocationLabel ?? '';
  return settings.locationPresets.find(p => p.id === settings.activeLocationPresetId)?.name ?? settings.manualLocationLabel ?? '';
}

/** What is wrong with a file, in words and with the rows or days to look at. */
function trouble(r: Exclude<LoadResult, { ok: true }>, t: TFunction, place: string, day: (key: string) => string, clock: (time: string) => string): string[] {
  if ('misfits' in r) {
    const more = r.misfits.length - NAMED;
    return [
      t('ownTimetable.errSun', { place }),
      ...r.misfits.slice(0, NAMED).map(m => t('ownTimetable.dayLine', { date: day(m.date), prayer: t(`prayer.${m.key}`), time: clock(m.time) })),
      ...(more > 0 ? [`+ ${more}`] : []),
    ];
  }
  const cell = (c: OwnCell) => (c.key ? t('ownTimetable.cell', { row: c.row, prayer: t(`prayer.${c.key}`) }) : t('ownTimetable.row', { row: c.row }));
  const p = r.problem;
  return [t(PROBLEM[p.code]), ...('rows' in p ? p.rows.map(cell) : [])];
}

export function OwnTimetableSettingsScreen() {
  'use no memo'; // reads the source in force, the reader's own timetables among them (settings/ownTimetable.ts)
  const { t, i18n } = useTranslation();
  const { palette } = useAppPalette();
  const clock = useClockFormatter();
  const now = useRenderClock();
  const { settings, updateSettings } = usePrayerSettings(
    'ownTimetables', 'prayerOffsets', 'dataProvider', 'dataProviderAuto', 'calculationMethod', 'school',
    'locationMode', 'activeLocationPresetId', 'locationPresets', 'manualLocationLabel', 'autoLocationLabel',
    'manualLatitude', 'manualLongitude', 'lastFetchedLatitude', 'lastFetchedLongitude',
  );
  const coords = useMemo(() => resolveCoordsFromSettings(settings), [settings]);
  const place = placeName(settings);
  const tables = settings.ownTimetables;
  // The one that answers for this place — its own, or a near place's — and the rest.
  const here = coords ? tableAt(tables, coords, new Date(now)) : null;
  const others = liveTables(tables).filter(o => o.id !== here?.id).sort((a, b) => a.place.localeCompare(b.place));
  const used = !!coords && getEffectiveDataProvider(settings.dataProviderAuto, settings.dataProvider, coords, settings.calculationMethod) === 'own_timetable';

  const [busy, setBusy] = useState<'save' | 'open' | null>(null);
  const [wrong, setWrong] = useState<string[] | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [name, setName] = useState('');
  const [pasted, setPasted] = useState('');
  const firstYear = new Date(now).getFullYear();
  const [year, setYear] = useState(() => yearToFill(new Date()));

  const day = useCallback(
    (key: string) => dateOfKey(key).toLocaleDateString(dateLocale(i18n.language), { day: 'numeric', month: 'long', year: 'numeric' }),
    [i18n.language],
  );

  const onSave = async () => {
    if (busy || !coords) return;
    setBusy('save');
    let path: string | null = null;
    try {
      const text = await templateFor(coords, settings, year);
      const file = await writeTextFile(`mihrab-timetable-${year}.csv`, text, 'text/csv');
      path = file.path;
      if (await handOver(file)) Alert.alert(t('sync.savedTitle', 'Saved'));
    } catch (e) {
      Alert.alert(t('sync.exportFailedTitle', 'Export failed'), String(e));
    } finally {
      if (path) void discardExportFile(path);
      setBusy(null);
    }
  };

  const read = async (text: string) => {
    if (!coords) return;
    setWrong(null);
    setPreview(null);
    const old = tableOfPlace(tables, coords);
    if (!old && liveTables(tables).length >= MOST_TABLES) {
      setWrong([t('ownTimetable.tooMany', { count: MOST_TABLES })]);
      return;
    }
    const r = await readFor(text, coords, settings, place, old);
    if (!r.ok) {
      setWrong(trouble(r, t, place || `${coords.latitude.toFixed(2)}, ${coords.longitude.toFixed(2)}`, day, clock));
      return;
    }
    setName(r.preview.table.name);
    setPreview(r.preview);
  };

  const onOpen = async () => {
    if (busy) return;
    setBusy('open');
    try {
      const picked = await pickFile();
      if (picked) await read(utf8Decode(picked.bytes));
    } catch (e) {
      quiet('settings/OwnTimetableSettingsScreen', e);
      setWrong([t('sync.importUnreadableTitle', 'Couldn’t read that')]);
    } finally {
      setBusy(null);
    }
  };

  const onPasted = async () => {
    if (busy || !pasted.trim()) return;
    setBusy('open');
    try {
      await read(pasted.trim());
    } finally {
      setBusy(null);
    }
  };

  /** Told before the settings change, so the screens that answer to them find it. */
  const put = (table: OwnTimetable, patch: Partial<PrayerAppSettings> = {}) => {
    const ownTimetables = withTable(tables, table);
    noteOwnTimetables(ownTimetables);
    updateSettings({ ownTimetables, ...patch });
  };
  /** Automatic takes the table for its place; named as well, for the screens that watch the source. */
  const ON = { dataProvider: 'own_timetable', dataProviderAuto: true } as const;
  const OFF = { dataProvider: 'aladhan', dataProviderAuto: true } as const;

  const onUse = () => {
    if (!preview) return;
    put({ ...preview.table, name: name.trim(), off: undefined, loadedAt: Date.now() }, ON);
    setPreview(null);
    setPasted('');
  };

  const onRemove = (table: OwnTimetable) => {
    Alert.alert(`${t('ownTimetable.remove')} · ${titleOf(table)}`, t('ownTimetable.removeHelp'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('ownTimetable.remove'), style: 'destructive', onPress: () => put(removedTable(table, Date.now()), table.id === here?.id && used ? OFF : {}) },
    ]);
  };

  const body = [typeStyle('callout'), { color: palette.text }];
  const small = [typeStyle('footnote'), { color: palette.muted }];
  const titleOf = (o: OwnTimetable) => o.name || t('providers.own_timetable.name');
  const daysOf = (o: OwnTimetable) => (o.repeats ? t('ownTimetable.everyYear') : `${day(o.from)} – ${day(ownLastDay(o))}`);
  const standing = here ? standingOf(here, new Date(now)) : null;
  const offsets = Object.values(settings.prayerOffsets).some(v => !!v);

  if (!coords) {
    return (
      <SettingsPage>
        <SettingsGroup>
          <SettingsBlock>
            <Text style={body}>{t('ownTimetable.noPlace')}</Text>
          </SettingsBlock>
        </SettingsGroup>
      </SettingsPage>
    );
  }

  // A page of its own while there is something to check, and each begins at its top.
  if (preview) {
    return (
      <SettingsPage key="check">
        <SettingsGroup title={t('ownTimetable.check')}>
          <SettingsBlock>
            <Text style={small}>{t('ownTimetable.name')}</Text>
            <TextInput
              testID="own-timetable-name"
              accessibilityLabel={t('ownTimetable.name')}
              value={name}
              onChangeText={setName}
              maxLength={80}
              style={[s.input, { color: palette.text, borderColor: palette.border, backgroundColor: palette.bg }]}
            />
          </SettingsBlock>
          {preview.days.map(d => (
            <SettingsBlock key={d.key}>
              <Text style={body}>{day(d.key)}</Text>
              <View style={styles.times}>
                {OWN_KEYS.map(k => (
                  <View key={k} accessible style={styles.time}>
                    <Text style={small}>{t(`prayer.${k}`)}</Text>
                    <Text style={body}>{clock(d.own[k])}</Text>
                    <Text style={small}>{t('ownTimetable.appTime', { time: clock(d.app[k]) })}</Text>
                  </View>
                ))}
              </View>
            </SettingsBlock>
          ))}
          {preview.jumps.length > 0 ? (
            <SettingsBlock>
              <Text style={[typeStyle('callout'), { color: palette.danger }]}>{t('ownTimetable.jumps')}</Text>
              {preview.jumps.slice(0, NAMED).map((j, i) => (
                <Text key={i} style={body}>
                  {t('ownTimetable.dayLine', { date: day(j.date), prayer: t(`prayer.${j.key}`), time: `${clock(j.before)} → ${clock(j.time)}` })}
                </Text>
              ))}
              {preview.jumps.length > NAMED ? <Text style={small}>{`+ ${preview.jumps.length - NAMED}`}</Text> : null}
            </SettingsBlock>
          ) : null}
          <SettingsBlock>
            <View style={styles.stack}>
              {preview.after ? <Text style={body}>{t('ownTimetable.after', { name: titleOf(preview.after), date: day(ownLastDay(preview.table)) })}</Text> : null}
              {preview.instead ? <Text style={[typeStyle('callout'), { color: palette.danger }]}>{t('ownTimetable.instead', { name: titleOf(preview.instead) })}</Text> : null}
              {offsets ? <Text style={small}>{t('ownTimetable.offsets')}</Text> : null}
              <Button label={t('ownTimetable.use')} onPress={onUse} />
              <Button variant="secondary" label={t('common.cancel')} onPress={() => setPreview(null)} />
            </View>
          </SettingsBlock>
        </SettingsGroup>
      </SettingsPage>
    );
  }

  return (
    <SettingsPage key="steps">
      {here && standing ? (
        <SettingsGroup title={here.place || place || undefined}>
          <SettingsBlock>
            <TableName key={here.id} name={here.name} onChange={next => put({ ...here, name: next, loadedAt: Date.now() })} />
            <Text style={[small, styles.under]}>{daysOf(here)}</Text>
            {standing.state === 'before' ? <Text style={small}>{t('ownTimetable.before', { date: day(standing.from) })}</Text> : null}
            {standing.state === 'over' ? <Text style={[typeStyle('footnote'), { color: palette.danger }]}>{t('ownTimetable.over', { date: day(standing.to) })}</Text> : null}
          </SettingsBlock>
          {standing.state === 'over' ? null : (
            <SettingsToggleRow
              testID="own-timetable-here"
              title={t('ownTimetable.useHere')}
              help={t('ownTimetable.useHereHelp')}
              value={used}
              onValueChange={on => put({ ...here, off: on ? undefined : true, loadedAt: Date.now() }, on ? ON : OFF)}
            />
          )}
          {ownDayCount(here) >= WHOLE_YEAR ? (
            <SettingsToggleRow
              testID="own-timetable-repeats"
              title={t('ownTimetable.everyYear')}
              help={t('ownTimetable.everyYearHelp')}
              value={here.repeats}
              onValueChange={repeats => put({ ...here, repeats, loadedAt: Date.now() })}
            />
          ) : null}
          <SettingsLinkRow testID="own-timetable-remove" title={t('ownTimetable.remove')} destructive onPress={() => onRemove(here)} />
        </SettingsGroup>
      ) : null}

      <SettingsGroup title={(place !== here?.place && place) || undefined}>
        <SettingsBlock>
          <Text style={body}>{t('ownTimetable.intro')}</Text>
        </SettingsBlock>
        <SettingsBlock>
          <View style={styles.stack}>
            <Text style={body}>{t('ownTimetable.saveHelp')}</Text>
            <SegmentedControl
              segments={[firstYear, firstYear + 1].map(y => ({ key: String(y), label: String(y) }))}
              value={String(year)}
              onChange={v => setYear(Number(v))}
            />
            <Button variant="secondary" label={t('ownTimetable.save')} loading={busy === 'save'} disabled={busy !== null} onPress={() => void onSave()} />
          </View>
        </SettingsBlock>
        <SettingsBlock>
          <View style={styles.stack}>
            <Text style={body}>{t('ownTimetable.openHelp')}</Text>
            {hasFilePicker() ? (
              <Button label={t('ownTimetable.open')} disabled={busy !== null} onPress={() => void onOpen()} />
            ) : (
              <>
                <TextInput
                  testID="own-timetable-paste"
                  accessibilityLabel={t('ownTimetable.paste')}
                  placeholder={t('ownTimetable.paste')}
                  placeholderTextColor={palette.mutedSolid}
                  value={pasted}
                  onChangeText={setPasted}
                  multiline
                  numberOfLines={5}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={[s.input, styles.paste, { color: palette.text, borderColor: palette.border, backgroundColor: palette.bg }]}
                />
                <Button label={t('ownTimetable.open')} disabled={busy !== null || !pasted.trim()} onPress={() => void onPasted()} />
              </>
            )}
            {busy === 'open' ? <ActivityIndicator color={palette.accentSolid} /> : null}
            {wrong ? (
              <View accessibilityLiveRegion="polite" testID="own-timetable-wrong">
                {wrong.map((line, i) => (
                  <Text key={i} style={[typeStyle(i === 0 ? 'callout' : 'footnote'), { color: i === 0 ? palette.danger : palette.text }]}>
                    {line}
                  </Text>
                ))}
              </View>
            ) : null}
          </View>
        </SettingsBlock>
      </SettingsGroup>

      {others.length > 0 ? (
        <SettingsGroup title={t('ownTimetable.other')}>
          {others.map(o => (
            <SettingsLinkRow
              key={o.id}
              testID={`own-timetable-${o.id}`}
              title={o.place && o.place !== o.name ? `${titleOf(o)} · ${o.place}` : titleOf(o)}
              value={daysOf(o)}
              accessory={<Text style={[typeStyle('footnote'), { color: palette.danger }]}>{t('ownTimetable.remove')}</Text>}
              onPress={() => onRemove(o)}
            />
          ))}
        </SettingsGroup>
      ) : null}
    </SettingsPage>
  );
}

/** The table's name, changed where it stands and kept when the field is left. */
function TableName({ name, onChange }: { name: string; onChange: (name: string) => void }) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const [text, setText] = useState(name);
  return (
    <TextInput
      testID="own-timetable-rename"
      accessibilityLabel={t('ownTimetable.name')}
      placeholder={t('ownTimetable.name')}
      placeholderTextColor={palette.mutedSolid}
      value={text}
      onChangeText={setText}
      onBlur={() => {
        if (text.trim() !== name) onChange(text.trim());
      }}
      returnKeyType="done"
      maxLength={80}
      style={[s.input, { color: palette.text, borderColor: palette.border, backgroundColor: palette.bg }]}
    />
  );
}

const styles = StyleSheet.create({
  stack: { gap: SPACING.md },
  under: { marginTop: SPACING.sm },
  paste: { minHeight: 96, textAlignVertical: 'top' },
  times: { flexDirection: 'row', flexWrap: 'wrap', marginTop: SPACING.sm, rowGap: SPACING.md },
  // Three to a row, two rows to a day: on the narrowest phone and the widest window alike.
  time: { width: '33.3%' },
});
