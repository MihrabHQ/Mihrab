/**
 * Settings → Widgets & live activity: what Mihrab draws outside itself —
 * on the home screen, and the countdown pinned to the lock screen.
 *
 * The Live Activity was here once, under "Home screen", and was moved to
 * Notifications because nobody looked for it there. What was wrong was the
 * heading, not the company: this section's name now says it.
 */
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usePrayerSettings } from '../../../context/PrayerSettingsContext';
import { useAppPalette } from '../../../hooks/useAppPalette';
import { useKeepLatest } from '../../../hooks/useLatest';
import { LIVE_ACTIVITY_SHOW_BEFORE_OPTIONS } from '../../../settings/prePrayerReminder';
import { LiveActivityCard } from '../LiveActivityCard';
import { PrayerWidgetCard } from '../PrayerWidgetCard';
import { PreReminderModal } from '../PreReminderModal';
import { SettingsPage } from '../SettingsPage';
import { WidgetCard } from '../WidgetCard';
import { WidgetPreviews } from '../WidgetPreviews';
import { WidgetSinceAdhanCard } from '../WidgetSinceAdhanCard';

export function WidgetsSettingsScreen() {
  const { t } = useTranslation();
  const { settings, updateSettings } = usePrayerSettings('liveActivityShowBeforeMinutes');
  const { palette } = useAppPalette();
  const [showFromModal, setShowFromModal] = useState(false);
  const deferBack = useRef(showFromModal);
  useKeepLatest(deferBack, showFromModal);
  const openShowFrom = useCallback(() => setShowFromModal(true), []);
  const closeShowFrom = useCallback(() => setShowFromModal(false), []);

  return (
    <>
      <SettingsPage deferBackRef={deferBack}>
        {/* The cards as they are now — both prayer-times ones (WidgetPreviews). */}
        <WidgetPreviews />
        <WidgetCard />
        <PrayerWidgetCard />
        <WidgetSinceAdhanCard />
        <LiveActivityCard onOpenShowFromPicker={openShowFrom} />
      </SettingsPage>
      {/* The Live Activity's "show from": the reminder picker's "how far
          before" question, with longer answers and a different zero. */}
      <PreReminderModal
        visible={showFromModal}
        current={settings.liveActivityShowBeforeMinutes}
        options={LIVE_ACTIVITY_SHOW_BEFORE_OPTIONS}
        palette={palette}
        title={t('settings.laShowFromTitle')}
        offLabel={t('settings.laShowFromAlways')}
        onSelect={minutes =>
          updateSettings({ liveActivityShowBeforeMinutes: minutes })
        }
        onClose={closeShowFrom}
      />
    </>
  );
}
