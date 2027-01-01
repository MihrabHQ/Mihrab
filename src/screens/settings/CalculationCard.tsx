// hover-ok: list-row / settings-row / sheet pressables. Hover-state
// treatment would visually noise these dense surfaces; the touch
// feedback (pressed opacity / ripple) is the right affordance here.
import { memo, useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { SPACING } from '../../theme/tokens';
import { useTranslation } from 'react-i18next';
import { useAllPrayerSettings } from '../../context/PrayerSettingsContext';
import { useAppPalette } from '../../hooks/useAppPalette';
import {
  getEffectiveDataProvider,
  isDiyanetByProximity,
  resolveCoordsFromSettings,
} from '../../settings/effectiveProvider';
import {
  providerHidesCalculationMethod,
  providerHidesHanafiAsr,
  isDiyanetSource,
  providerPrintsHanafiAsrOnly,
} from '../../settings/providerUi';
import { alatauHasChoice } from '../../providers/ministryTimetables';
import { getMethodLabel } from '../../settings/methods';
import { madhabMatches, selectedMadhab } from '../../prayer/madhab';
import type { PrayerOffsetMinutes } from '../../settings/prayerOffsets';
import {
  SettingsBlock,
  SettingsGroup,
  SettingsLinkRow,
  SettingsToggleRow,
} from './SettingsGroup';
import { sharedSettingsStyles as s } from './sharedStyles';
import { HelpText } from '../../components/ui/InfoSheet';
import { inputChromeStyle } from '../../theme/chrome';
import {
  coerceCustomAngle,
  CUSTOM_ANGLE_MAX,
  CUSTOM_ANGLE_MIN,
  CUSTOM_METHOD_ID,
  DEFAULT_CUSTOM_FAJR_ANGLE,
  DEFAULT_CUSTOM_ISHA_ANGLE,
} from '../../prayer/calculationPreferences';
import { HighLatitudeModal } from './HighLatitudeModal';
import { ImsakRuleModal, imsakRuleLabel } from './ImsakRuleModal';

type CalculationCardProps = {
  onOpenMethodPicker: () => void;
  onOpenOffsetsModal: () => void;
  /** Opens the school picker — issue #21. */
  onOpenMadhabPicker: () => void;
};

function CalculationCardImpl({
  onOpenMethodPicker,
  onOpenOffsetsModal,
  onOpenMadhabPicker,
}: CalculationCardProps) {
  const { t } = useTranslation();
  const { settings, updateSettings } = useAllPrayerSettings();
  const [today] = useState(() => new Date());
  // `school` is 1 for Ḥanafī ʿAṣr (2:1 shadow), 0 for the 1:1 the rest of
  // the madhāhib use — including Mālikī, which is why it matters here.
  const hanafiAsr = settings.school === 1;
  /** Custom, unless the stored school still describes the stored shadow. */
  const madhab = selectedMadhab(settings.madhab, settings.school);
  const { palette } = useAppPalette();
  const [highLatModal, setHighLatModal] = useState(false);
  const openHighLat = useCallback(() => setHighLatModal(true), []);
  const closeHighLat = useCallback(() => setHighLatModal(false), []);
  const [imsakModal, setImsakModal] = useState(false);
  const openImsak = useCallback(() => setImsakModal(true), []);
  const closeImsak = useCallback(() => setImsakModal(false), []);
  // The angle fields hold what is typed; the setting takes it once it is a
  // number in range, so a half-typed "1" does not become 10°.
  const [fajrDraft, setFajrDraft] = useState<string | null>(null);
  const [ishaDraft, setIshaDraft] = useState<string | null>(null);
  const commitAngle = useCallback(
    (
      key: 'customFajrAngle' | 'customIshaAngle',
      text: string,
      fallback: number,
    ) => {
      const n = Number(text.replace(',', '.'));
      if (
        Number.isFinite(n) &&
        n >= CUSTOM_ANGLE_MIN &&
        n <= CUSTOM_ANGLE_MAX
      ) {
        updateSettings({ [key]: coerceCustomAngle(n, fallback) });
      }
    },
    [updateSettings],
  );

  const coordsForEffective = useMemo(
    () => resolveCoordsFromSettings(settings),
    [settings],
  );
  const effectiveProvider = useMemo(
    () =>
      getEffectiveDataProvider(
        settings.dataProviderAuto,
        settings.dataProvider,
        coordsForEffective,
        settings.calculationMethod,
      ),
    [
      settings.dataProviderAuto,
      settings.dataProvider,
      coordsForEffective,
      settings.calculationMethod,
    ],
  );
  // Diyanet only for a listed place nearby: a method chosen here takes the
  // source back to AlAdhan with it, so the picker is offered.
  const hidesMethod = useMemo(
    () =>
      providerHidesCalculationMethod(effectiveProvider) &&
      !isDiyanetByProximity(
        settings.dataProviderAuto,
        settings.dataProvider,
        coordsForEffective,
        settings.calculationMethod,
      ),
    [
      effectiveProvider,
      settings.dataProviderAuto,
      settings.dataProvider,
      coordsForEffective,
      settings.calculationMethod,
    ],
  );

  return (
    <SettingsGroup title={t('settings.calculation')}>
      {/* THE SCHOOL FIRST, THE METHOD LAST — 2026-09-12.
       *
       * These were the other way round, which put the row people come
       * here looking for underneath a control most of them should never
       * touch. `calculationMethod` defaults to 'auto' and auto is right
       * for the overwhelming majority; the school is the thing the app
       * now asks on first launch and the thing somebody changes when
       * their ʿaṣr looks wrong. So it leads, and the method sits at the
       * foot of the card with the offsets.
       *
       * See docs/design/onboarding-remake.md §10.1. */}

      {/* THE SCHOOL, and then the shadow it implies — issue #21.
       *
       * The shadow switch stays underneath rather than being replaced by
       * this row: it is how Custom is reachable, and Custom is what every
       * existing install upgrades into. Changing it by hand drops the
       * school back to Custom rather than leaving a school's name on a
       * combination it does not describe. */}
      {/* THE SCHOOL IS SHOWN EVEN WHERE THE SHADOW IS NOT.
       *
       * A published timetable decides ʿaṣr for you — Islamiska Förbundet
       * prints one figure per city — so the shadow switch is hidden under
       * those providers. The SCHOOL is not only about the shadow: under
       * Mālikī the farḍ at dawn is Ṣubḥ (#22) and the second times are
       * offered, and neither of those is the provider's business. Hiding
       * this row with the switch would have left a Mālikī user in Sweden
       * unable to say so. */}
      <SettingsLinkRow
        title={t('settings.madhab', 'School')}
        value={
          madhab
            ? t(`settings.madhab_${madhab}`)
            : t('settings.madhabCustom', 'Custom')
        }
        onPress={onOpenMadhabPicker}
      />
      {providerHidesHanafiAsr(effectiveProvider) ? (
        // The source prints one Asr: say so to a reader who asked for the
        // Hanafi one, rather than leave the school row unexplained.
        (providerPrintsHanafiAsrOnly(effectiveProvider) ? settings.school !== 1 : settings.school === 1) ? (
          <SettingsBlock>
            <Text style={[s.help, { color: palette.muted }]}>
              {t(providerPrintsHanafiAsrOnly(effectiveProvider) ? 'settings.hanafiAsrOnlyPublished' : 'settings.hanafiAsrPublished')}
            </Text>
          </SettingsBlock>
        ) : null
      ) : (
        <>
          <SettingsToggleRow
            title={t('settings.hanafiAsr')}
            help={t('settings.hanafiAsrHelp')}
            value={settings.school === 1}
            onValueChange={v =>
              updateSettings({
                school: v ? 1 : 0,
                // Hand-editing the shadow is what Custom means.
                madhab: madhabMatches(settings.madhab, v ? 1 : 0)
                  ? settings.madhab
                  : null,
              })
            }
          />
        </>
      )}

      {/* Alatau's 2027 timetable changes its margin in August: the printed one unless the reader keeps the usual. */}
      {effectiveProvider === 'kazakhstan' && coordsForEffective && alatauHasChoice(coordsForEffective.latitude, coordsForEffective.longitude, today) ? (
        <SettingsToggleRow
          title={t('settings.alatauMargin')}
          help={t('settings.alatauMarginHelp')}
          value={settings.alatauUsualMargin}
          onValueChange={v => updateSettings({ alatauUsualMargin: v })}
        />
      ) : null}

      {/* Mālikī second times (issue #19).
       *
       * Here rather than with the other optional times, for two reasons.
       * Those four each schedule a notification and this one deliberately
       * does not — it is a line under a prayer, not an event. And the
       * sentence that matters most about it ("the 1:1 shadow whatever your
       * madhab setting says") only means anything sitting directly under
       * the Ḥanafī asr switch it overrides.
       *
       * On Ḥanafī ʿAṣr the card contradicts itself and it is worth saying
       * so BEFORE the switch is touched, not after. Ẓuhr's boundary is the
       * 1:1 shadow whatever this setting says (it has to be — it is a
       * Mālikī boundary), so it lands about half an hour before the 2:1
       * ʿAṣr on the row underneath it, and the two look like a bug rather
       * than like two madhhabs in one table. The switch is not hidden:
       * someone may want exactly this. They should just know they are
       * asking for it. */}
      {/* UNDER MĀLIKĪ, or to whoever already turned it on.
       *
       * The red warning this replaces existed because a Ḥanafī ʿaṣr and a
       * Mālikī boundary could be chosen together and then had to be
       * explained. Offering the switch where the reckoning is chosen means
       * that combination is no longer reachable by accident — but it stays
       * visible for anyone already using it, because taking a feature away
       * during an upgrade is worse than an odd-looking card. They see the
       * same warning they always did. */}
      {madhab === 'maliki' || settings.malikiSecondTimesEnabled ? (
        <SettingsToggleRow
          title={t('settings.malikiSecondTimes', 'Maliki second times')}
          help={
            hanafiAsr
              ? t('settings.malikiSecondTimesHanafiWarning')
              : t('settings.malikiSecondTimesHelp')
          }
          helpDanger={hanafiAsr}
          value={settings.malikiSecondTimesEnabled}
          onValueChange={v => updateSettings({ malikiSecondTimesEnabled: v })}
        />
      ) : null}

      {/* Only once it is on. Off, these are paragraphs explaining
          something the reader has not asked about; on, they are what the
          app is and is not claiming, which they are owed. */}
      {settings.malikiSecondTimesEnabled ? (
        <SettingsBlock>
          {/* What the app is and is not claiming, and its source. Two lines
              on the page and the whole of it one tap away — a six-line
              paragraph and a citation rendered as a settings row was the
              page reading as documentation (redesign-plan P7). */}
          <HelpText
            title={t('settings.malikiSecondTimes', 'Maliki second times')}
            text={`${t('settings.malikiSecondTimesModelled')}\n\n${t(
              'settings.malikiSecondTimesSource',
            )}`}
            style={s.help}
            color={palette.muted}
          />

          {/* SHOWING them and ANNOUNCING them are now two decisions.
           *
           * They used to be one, and the reporter of #19 wanted the
           * second without the first — "Having an additional time in the
           * rows will just make the UI compact and bad looking" — which
           * the app could not give him: the alerts hung off the same
           * switch as the rows, so the only way to be told about a
           * boundary was to also put it on the card. On by default, so
           * this changes nothing for anyone who already had it. */}
          <SettingsToggleRow
            title={t('settings.malikiRows', 'Show them in the day’s times')}
            help={t(
              'settings.malikiRowsHelp',
              'Off, the boundaries are only announced — nothing is added to the card or the month.',
            )}
            value={settings.malikiSecondTimeRows}
            onValueChange={v => updateSettings({ malikiSecondTimeRows: v })}
          />
          {/* Dhuhr's first time runs to Asr and Maghrib's to Isha: under
              those two the line only repeats the row below it. Offered
              where the lines are drawn at all. */}
          {settings.malikiSecondTimeRows ? (
            <SettingsToggleRow
              title={t(
                'settings.malikiHideMatching',
                'Hide a second time that matches the next prayer',
              )}
              help={t('settings.malikiHideMatchingHelp')}
              value={settings.malikiSecondTimeHideMatching}
              onValueChange={v => updateSettings({ malikiSecondTimeHideMatching: v })}
              testID="settings-maliki-hide-matching"
            />
          ) : null}
        </SettingsBlock>
      ) : null}

      {/* The method, at the foot of the card — see the note at the top of
          this group for why it is no longer the first row. */}
      {hidesMethod ? (
        <SettingsBlock>
          <Text style={[s.help, { color: palette.muted }]}>
            {effectiveProvider === 'islamiska_forbundet'
              ? t('settings.calcHiddenSweden')
              : effectiveProvider === 'namazvakti'
              ? t('settings.calcHiddenNamazvakti')
              : t('settings.calcHiddenPublished')}
          </Text>
        </SettingsBlock>
      ) : (
        <>
          <SettingsLinkRow
            title={t('settings.method')}
            value={getMethodLabel(settings.calculationMethod)}
            onPress={onOpenMethodPicker}
          />
          {settings.calculationMethod === CUSTOM_METHOD_ID ? (
            <SettingsBlock>
              <Text style={[s.help, { color: palette.muted }]}>
                {t('settings.customAnglesHelp')}
              </Text>
              <View style={styles.angleRow}>
                {(
                  [
                    [
                      'customFajrAngle',
                      'settings.customFajrAngle',
                      fajrDraft,
                      setFajrDraft,
                      DEFAULT_CUSTOM_FAJR_ANGLE,
                    ],
                    [
                      'customIshaAngle',
                      'settings.customIshaAngle',
                      ishaDraft,
                      setIshaDraft,
                      DEFAULT_CUSTOM_ISHA_ANGLE,
                    ],
                  ] as const
                ).map(([key, labelKey, draft, setDraft, fallback]) => (
                  <View key={key} style={styles.angleField}>
                    <Text style={[s.help, { color: palette.muted }]}>
                      {t(labelKey)}
                    </Text>
                    <TextInput
                      testID={`settings-${key}`}
                      accessibilityLabel={t(labelKey)}
                      value={draft ?? String(settings[key])}
                      onChangeText={text => {
                        setDraft(text);
                        commitAngle(key, text, fallback);
                      }}
                      onBlur={() => setDraft(null)}
                      keyboardType="decimal-pad"
                      maxLength={4}
                      style={[
                        s.input,
                        inputChromeStyle(palette),
                        { color: palette.text, backgroundColor: palette.bg },
                      ]}
                    />
                  </View>
                ))}
              </View>
            </SettingsBlock>
          ) : null}
          {/* The summer-night rule: only where a method is computed, since a
              published table has already decided — Diyanet's too, where
              the picker is offered only to leave it. */}
          {isDiyanetSource(effectiveProvider) ? null : (
            <>
              <SettingsLinkRow
                title={t('settings.highLatitudeRule')}
                value={t(`settings.highLatitude.${settings.highLatitudeRule}`)}
                help={t('settings.highLatitudeRuleHelp')}
                onPress={openHighLat}
              />
              <HighLatitudeModal
                visible={highLatModal}
                current={settings.highLatitudeRule}
                palette={palette}
                onSelect={id => updateSettings({ highLatitudeRule: id })}
                onClose={closeHighLat}
              />
            </>
          )}
        </>
      )}

      {/*
       * Per-prayer offsets — task #22. Always available regardless of
       * provider; the offsets are applied AFTER provider validation. The
       * row shows the count of non-zero offsets, so whether anything is
       * currently shifted is answered without opening it.
       */}
      <SettingsLinkRow
        title={t('settings.prayerOffsets')}
        value={
          effectiveProvider === 'own_timetable'
            ? t('ownTimetable.offsets')
            : countNonZero(settings.prayerOffsets) === 0
            ? t('settings.prayerOffsetsNone')
            : t('settings.prayerOffsetsCount', {
                count: countNonZero(settings.prayerOffsets),
              })
        }
        onPress={onOpenOffsetsModal}
      />
      {/* When the fast begins: the source's own Imsak (the default), or
          minutes before the Fajr shown — `providers/imsak.ts`. Asked once
          more the evening before Ramadan. */}
      <SettingsLinkRow
        title={t('settings.imsakRule', 'Imsak')}
        help={t('settings.imsakRuleHelp')}
        value={imsakRuleLabel(settings.imsakRule, t)}
        onPress={openImsak}
      />
      {/* Mounted only while open: a sheet that is not showing has no
          business asking for the safe area. */}
      {imsakModal ? (
        <ImsakRuleModal
          visible
          current={settings.imsakRule}
          palette={palette}
          onSelect={rule => updateSettings({ imsakRule: rule })}
          onClose={closeImsak}
        />
      ) : null}
    </SettingsGroup>
  );
}

const styles = StyleSheet.create({
  angleRow: { flexDirection: 'row', gap: SPACING.md, marginTop: SPACING.sm },
  angleField: { flex: 1, gap: SPACING.xs },
});

function countNonZero(offsets: PrayerOffsetMinutes | undefined): number {
  if (!offsets) return 0;
  return Object.values(offsets).filter(v => typeof v === 'number' && v !== 0)
    .length;
}

export const CalculationCard = memo(CalculationCardImpl);
