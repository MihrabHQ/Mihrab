/**
 * Settings → Notifications. What gets announced, in what voice, and how
 * far ahead — plus the custom adhan import, which lives here because the
 * sound picker is the only thing that can offer it.
 *
 * Everything that FIRES belongs on this page, which is the taxonomy the
 * app already claimed and did not keep: the Mālikī second-time alerts
 * were inside the Calculation card, on the screen about where the numbers
 * come from (#23). What is computed and what is printed stayed there;
 * what interrupts you is here.
 *
 * The per-prayer adhan / alert / silent choice lives on the prayer's own
 * row on the home screen, where it is a question about that prayer. The
 * "Prayer sounds" page under this one sets the same five choices in one
 * sitting; both read and write `prayerAlertModes`.
 */
import { useCallback, useEffect, useState, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useAllPrayerSettings } from '../../../context/PrayerSettingsContext';
import { useAppPalette } from '../../../hooks/useAppPalette';
import { MalikiAlertsCard } from '../MalikiAlertsCard';
import { IqamahCard } from '../IqamahCard';
import { RamadanAlertsGroup } from '../RamadanAlertsGroup';
import { NestedPageRows } from '../NestedPageRows';
import { NotificationsCard } from '../NotificationsCard';
import { AlertStayModal } from '../AlertStayModal';
import { PreReminderModal } from '../PreReminderModal';
import { SettingsPage } from '../SettingsPage';
import { SoundPickerModal } from '../SoundPickerModal';
import { ReminderSoundModal } from '../ReminderSoundModal';
import { adhanVoiceOf, chooseAdhanVoice } from '../../../settings/adhanVoice';
import type {
  CustomAdhanSound,
  NotificationSoundId,
} from '../../../notifications/notificationSounds';
import {
  pickCustomAdhan,
  pickReminderSound,
  pickSystemAlarmSound,
  pickSystemReminderSound,
  removeCustomAdhan,
  removeReminderSound,
  syncCustomAdhan,
  syncReminderSound,
} from '../../../native/CustomAdhan';
import { useKeepLatest } from '../../../hooks/useLatest';

export function NotificationSettingsScreen() {
  const { t } = useTranslation();
  const { settings, updateSettings } = useAllPrayerSettings();
  // The settings as they are when an import finishes, not as they were when it began.
  const settingsRef = useRef(settings);
  useKeepLatest(settingsRef, settings);
  const { palette } = useAppPalette();
  const [soundModal, setSoundModal] = useState(false);
  const [preReminderModal, setPreReminderModal] = useState(false);
  const [alertStayModal, setAlertStayModal] = useState(false);
  const [daruriLeadModal, setDaruriLeadModal] = useState(false);
  const [previewingId, setPreviewingId] = useState<NotificationSoundId | null>(
    null,
  );
  const [customAdhan, setCustomAdhan] = useState<CustomAdhanSound | null>(null);
  const [importingCustom, setImportingCustom] = useState(false);
  // The reminder's own sound (issue #165): a second file, apart from the adhan.
  const [reminderSoundModal, setReminderSoundModal] = useState(false);
  const [reminderSound, setReminderSound] = useState<CustomAdhanSound | null>(null);
  const [importingReminder, setImportingReminder] = useState(false);

  const anyModal = soundModal || preReminderModal || daruriLeadModal || reminderSoundModal;
  const deferBack = useRef(anyModal);
  useKeepLatest(deferBack, anyModal);

  const openSound = useCallback(() => setSoundModal(true), []);
  const closeSound = useCallback(() => setSoundModal(false), []);
  const openPreReminder = useCallback(() => setPreReminderModal(true), []);
  const closePreReminder = useCallback(() => setPreReminderModal(false), []);
  const openAlertStay = useCallback(() => setAlertStayModal(true), []);
  const closeAlertStay = useCallback(() => setAlertStayModal(false), []);
  const openDaruriLead = useCallback(() => setDaruriLeadModal(true), []);
  const closeDaruriLead = useCallback(() => setDaruriLeadModal(false), []);
  const openReminderSound = useCallback(() => setReminderSoundModal(true), []);
  const closeReminderSound = useCallback(() => setReminderSoundModal(false), []);
  // Read from disk rather than from the saved setting: the setting says
  // which sound is chosen, the filesystem says whether the recording is
  // still there. A reinstall drops the file and keeps the setting.
  useEffect(() => {
    let cancelled = false;
    void syncCustomAdhan().then(sound => {
      if (!cancelled) setCustomAdhan(sound);
    });
    void syncReminderSound().then(sound => {
      if (!cancelled) setReminderSound(sound);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleImportCustom = useCallback(() => {
    setImportingCustom(true);
    void pickCustomAdhan()
      .then(sound => {
        setCustomAdhan(sound);
        // Selecting it is the point of having imported it; leaving the
        // user to tap the row again would be a step that never has
        // another answer.
        if (sound) updateSettings(chooseAdhanVoice(settingsRef.current, 'custom'));
      })
      .catch(() => {
        // The import failed — the row stays a placeholder, which is honest.
        setCustomAdhan(null);
      })
      .finally(() => setImportingCustom(false));
  }, [updateSettings]);

  // One of the phone's alarm sounds (#135): the system's own picker, and
  // what it returns is imported as "Your own adhan", which is selected.
  const handleImportSystemSound = useCallback(() => {
    setImportingCustom(true);
    void pickSystemAlarmSound(t('settings.notificationSoundSystem'))
      .then(sound => {
        if (!sound) return; // cancelled: what was there stays
        setCustomAdhan(sound);
        updateSettings(chooseAdhanVoice(settingsRef.current, 'custom'));
      })
      .catch(() => {
        // The import failed; whatever was imported before is still there.
        void syncCustomAdhan().then(setCustomAdhan);
      })
      .finally(() => setImportingCustom(false));
  }, [t, updateSettings]);

  const handleRemoveCustom = useCallback(() => {
    void removeCustomAdhan().then(() => {
      void syncCustomAdhan().then(setCustomAdhan);
      // Leaving 'custom' selected with nothing behind it would schedule
      // silent prayers, so the choice goes back to the default sound.
      updateSettings({ notificationSound: 'default' });
    });
  }, [updateSettings]);

  // What a picker brought for the reminder: kept, and chosen. Bringing a
  // sound is the reader saying which one they want.
  const importReminder = useCallback(
    (pick: () => Promise<CustomAdhanSound | null>) => {
      setImportingReminder(true);
      void pick()
        .then(sound => {
          if (!sound) return; // cancelled: what was there stays
          setReminderSound(sound);
          updateSettings({ prePrayerReminderSoundToken: sound.token });
        })
        .catch(() => {
          // The import failed; whatever was there before is still there.
          void syncReminderSound().then(setReminderSound);
        })
        .finally(() => setImportingReminder(false));
    },
    [updateSettings],
  );
  const handleImportReminderFile = useCallback(
    () => importReminder(pickReminderSound),
    [importReminder],
  );
  const handleImportReminderSystem = useCallback(
    () => importReminder(() => pickSystemReminderSound(t('settings.prePrayerReminderSound'))),
    [importReminder, t],
  );
  const handleRemoveReminder = useCallback(() => {
    // The choice first: a reminder scheduled on a sound that is going away
    // must be rewritten onto the phone's tone.
    updateSettings({ prePrayerReminderSoundToken: null });
    void removeReminderSound().then(() => {
      void syncReminderSound().then(setReminderSound);
    });
  }, [updateSettings]);
  const reminderUsesOwn = settings.prePrayerReminderSoundToken != null && reminderSound != null;

  return (
    <>
      <SettingsPage deferBackRef={deferBack}>
        <NotificationsCard
          onOpenSoundPicker={openSound}
          onOpenPreReminderPicker={openPreReminder}
          onOpenAlertStayPicker={openAlertStay}
          onOpenReminderSoundPicker={openReminderSound}
          reminderSoundName={reminderUsesOwn ? reminderSound.name : null}
        />
        {/* The prayer sounds and the daily Qur'an reminders. Both were
            headings further down this same scroll, which is where a
            setting goes to be missed. */}
        <NestedPageRows parent="SettingsNotifications" />
        {/* Which of the Mālikī boundaries are announced, and how much
            warning — the part of that feature that fires. It lived inside
            the Calculation card on Prayer times until #23. */}
        <MalikiAlertsCard onOpenDaruriLeadPicker={openDaruriLead} />
        {/* The wait between an adhan and the iqamah (issue #149): off
            until switched on, with the minutes and its alert under it. */}
        <IqamahCard />
        {/* Silence the phone is a page under this one (Android), the Live
            Activity is with the widgets, and what the Log counts is on
            Settings → Log: this page had seven families in one scroll. */}
        <RamadanAlertsGroup />
      </SettingsPage>

      <SoundPickerModal
        visible={soundModal}
        currentSound={adhanVoiceOf(settings.notificationSound)}
        previewingId={previewingId}
        palette={palette}
        onSelect={id => updateSettings(chooseAdhanVoice(settings, id))}
        onSetPreviewingId={setPreviewingId}
        onClose={closeSound}
        customAdhan={customAdhan}
        importingCustom={importingCustom}
        onImportCustom={handleImportCustom}
        onRemoveCustom={handleRemoveCustom}
        onImportSystemSound={handleImportSystemSound}
      />
      <PreReminderModal
        visible={preReminderModal}
        current={settings.prePrayerReminderMinutes}
        palette={palette}
        onSelect={minutes =>
          updateSettings({ prePrayerReminderMinutes: minutes })
        }
        onClose={closePreReminder}
      />
      <AlertStayModal
        visible={alertStayModal}
        current={settings.prayerAlertStay}
        palette={palette}
        onSelect={stay => updateSettings({ prayerAlertStay: stay })}
        onClose={closeAlertStay}
      />
      <ReminderSoundModal
        visible={reminderSoundModal}
        palette={palette}
        customSelected={settings.prePrayerReminderSoundToken != null}
        sound={reminderSound}
        importing={importingReminder}
        onSelectDefault={() => updateSettings({ prePrayerReminderSoundToken: null })}
        onSelectCustom={() =>
          reminderSound && updateSettings({ prePrayerReminderSoundToken: reminderSound.token })
        }
        onImportFile={handleImportReminderFile}
        onImportSystemSound={handleImportReminderSystem}
        onRemove={handleRemoveReminder}
        onClose={closeReminderSound}
      />
      {/* The same picker as the pre-prayer reminder, asking the same
          question about a different boundary. */}
      <PreReminderModal
        visible={daruriLeadModal}
        current={settings.malikiSecondTimeAlertMinutes}
        palette={palette}
        title={t('settings.malikiAlertsLeadTitle')}
        offLabel={t('settings.malikiAlertsAtTime')}
        onSelect={minutes =>
          updateSettings({ malikiSecondTimeAlertMinutes: minutes })
        }
        onClose={closeDaruriLead}
      />
    </>
  );
}
