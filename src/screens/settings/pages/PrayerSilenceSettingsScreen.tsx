/**
 * Settings → Notifications → Silence the phone (issue #60, Android).
 *
 * The phone itself going quiet for the mosque: a switch, the prayers it
 * covers, how long before and after, Jumuʿah's own time, and the Do Not
 * Disturb access all of it needs. It was a card in the middle of the
 * Notifications page with four pickers behind it; it is a page's worth.
 */
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usePrayerSettings } from '../../../context/PrayerSettingsContext';
import { useAppPalette } from '../../../hooks/useAppPalette';
import { useKeepLatest } from '../../../hooks/useLatest';
import {
  SILENCE_DURATION_OPTIONS,
  SILENCE_JUMUAH_DURATION_OPTIONS,
} from '../../../settings/prayerSilence';
import { MinutesPickerModal } from '../MinutesPickerModal';
import { PrayerSilenceCard } from '../PrayerSilenceCard';
import { PreReminderModal } from '../PreReminderModal';
import { SettingsPage } from '../SettingsPage';
import { TimePickerSheet } from '../TimePickerSheet';

export function PrayerSilenceSettingsScreen() {
  const { t } = useTranslation();
  const { settings, updateSettings } = usePrayerSettings('prayerSilence');
  const { palette } = useAppPalette();
  // The quiet windows' four pickers: one sheet at a time.
  const [silenceModal, setSilenceModal] = useState<
    'lead' | 'duration' | 'jumuahDuration' | 'jumuahTime' | null
  >(null);
  const deferBack = useRef(silenceModal !== null);
  useKeepLatest(deferBack, silenceModal !== null);

  const openSilenceLead = useCallback(() => setSilenceModal('lead'), []);
  const openSilenceDuration = useCallback(() => setSilenceModal('duration'), []);
  const openSilenceJumuahDuration = useCallback(
    () => setSilenceModal('jumuahDuration'),
    [],
  );
  const openSilenceJumuahTime = useCallback(() => setSilenceModal('jumuahTime'), []);
  const closeSilence = useCallback(() => setSilenceModal(null), []);
  const silence = settings.prayerSilence;
  const patchSilence = useCallback(
    (part: Partial<typeof silence>) =>
      updateSettings({ prayerSilence: { ...silence, ...part } }),
    [silence, updateSettings],
  );
  const [jumuahHour = NaN, jumuahMinute = NaN] = (silence.jumuahTime ?? '13:00')
    .split(':')
    .map(Number);

  return (
    <>
      <SettingsPage deferBackRef={deferBack}>
        <PrayerSilenceCard
          onOpenLeadPicker={openSilenceLead}
          onOpenDurationPicker={openSilenceDuration}
          onOpenJumuahDurationPicker={openSilenceJumuahDuration}
          onOpenJumuahTimePicker={openSilenceJumuahTime}
        />
      </SettingsPage>
      {/* The lead is the reminder picker's question asked again — "how far
          before" — so it is the same sheet with a different zero. */}
      <PreReminderModal
        visible={silenceModal === 'lead'}
        current={silence.leadMinutes}
        palette={palette}
        title={t('settings.silenceLead')}
        offLabel={t('settings.silenceAtAdhan')}
        onSelect={minutes => patchSilence({ leadMinutes: minutes })}
        onClose={closeSilence}
      />
      <MinutesPickerModal
        visible={silenceModal === 'duration'}
        title={t('settings.silenceDuration')}
        options={SILENCE_DURATION_OPTIONS}
        current={silence.durationMinutes}
        palette={palette}
        onSelect={minutes => patchSilence({ durationMinutes: minutes })}
        onClose={closeSilence}
      />
      <MinutesPickerModal
        visible={silenceModal === 'jumuahDuration'}
        title={t('settings.silenceJumuahDuration')}
        options={SILENCE_JUMUAH_DURATION_OPTIONS}
        current={silence.jumuahDurationMinutes}
        palette={palette}
        onSelect={minutes => patchSilence({ jumuahDurationMinutes: minutes })}
        onClose={closeSilence}
      />
      <TimePickerSheet
        visible={silenceModal === 'jumuahTime'}
        hour={jumuahHour}
        minute={jumuahMinute}
        onChangeHour={h =>
          patchSilence({
            jumuahTime: `${String(h).padStart(2, '0')}:${String(jumuahMinute).padStart(2, '0')}`,
          })
        }
        onChangeMinute={m =>
          patchSilence({
            jumuahTime: `${String(jumuahHour).padStart(2, '0')}:${String(m).padStart(2, '0')}`,
          })
        }
        onClose={closeSilence}
      />
    </>
  );
}
