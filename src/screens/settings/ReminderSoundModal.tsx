// hover-ok: list-row / settings-row / sheet pressables. Hover-state
// treatment would visually noise these dense surfaces; the touch
// feedback (pressed opacity / ripple) is the right affordance here.
/**
 * The sound of the reminder before a prayer (issue #165).
 *
 * Two choices and the ways to fill the second: the phone's own
 * notification tone, or a sound the reader brought — an audio file, or on
 * Android one of the phone's notification sounds. The adhans are not on
 * this list: the reminder comes before the time, and the call to prayer is
 * for when it enters.
 *
 * The reader's sound is kept apart from "Your own adhan": bringing one
 * never replaces the other.
 */
import React, { memo, useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { cardEdgeStyle, rowDividerStyle } from '../../theme/chrome';
import type { AppPalette } from '../../theme/appPalette';
import type { CustomAdhanSound } from '../../notifications/notificationSounds';
import {
  REMINDER_SOUND_SUPPORTED,
  REMINDER_SYSTEM_SOUND_SUPPORTED,
} from '../../native/CustomAdhan';
import { AdhanPlayer, AdhanPreview } from '../../native/AdhanPlayer';
import { useSystemNavigationReserve } from '../../navigation/tabBarInset';
import { modalStyles } from './modalStyles';
import { useSheetPadding } from '../../responsive/sheetSides';
import { CloseIcon } from '../../theme/icons';

type Props = {
  visible: boolean;
  palette: AppPalette;
  /** True while the reader's own sound is the one chosen. */
  customSelected: boolean;
  /** The sound the reader brought, or null when there is none. */
  sound: CustomAdhanSound | null;
  /** True while a picker is open or the file is being copied or converted. */
  importing: boolean;
  onSelectDefault: () => void;
  onSelectCustom: () => void;
  onImportFile: () => void;
  onImportSystemSound: () => void;
  onRemove: () => void;
  onClose: () => void;
};

/** Play the reader's file itself, as media: a phone on vibrate plays no notification sound. */
function play(path: string): Promise<unknown> {
  return Platform.OS === 'ios' ? AdhanPlayer.playPath(path) : AdhanPreview.playPath(path);
}

function stop(): void {
  void AdhanPlayer.stop();
  void AdhanPreview.stop();
}

export const ReminderSoundModal = memo(function ReminderSoundModal({
  visible,
  palette,
  customSelected,
  sound,
  importing,
  onSelectDefault,
  onSelectCustom,
  onImportFile,
  onImportSystemSound,
  onRemove,
  onClose,
}: Props) {
  const { t } = useTranslation();
  const sheetPad = useSheetPadding();
  const navigationReserve = useSystemNavigationReserve();
  const [playing, setPlaying] = useState(false);
  const title = t('settings.prePrayerReminderSound');
  const usesCustom = customSelected && sound != null;

  // The stop button goes back to play when the sound has run out.
  const ended = useRef<ReturnType<typeof setTimeout> | null>(null);
  const forgetEnd = () => {
    if (ended.current) clearTimeout(ended.current);
    ended.current = null;
  };
  useEffect(() => forgetEnd, []);

  const quiet = () => {
    forgetEnd();
    stop();
    setPlaying(false);
  };
  const close = () => {
    quiet();
    onClose();
  };

  const action = (label: string, help: string, onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={help}
      accessibilityState={{ disabled: importing, busy: importing }}
      style={[modalStyles.row, rowDividerStyle(palette)]}
      onPress={() => {
        quiet();
        if (!importing) onPress();
      }}
    >
      <View style={modalStyles.soundRowContent}>
        <View style={modalStyles.soundRowText}>
          <Text style={[modalStyles.rowLabel, { color: palette.text }]}>{label}</Text>
          <Text numberOfLines={2} style={[modalStyles.rowSub, { color: palette.muted }]}>
            {help}
          </Text>
        </View>
      </View>
    </Pressable>
  );

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={close}>
      <View style={[modalStyles.root, sheetPad]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
          style={[modalStyles.fill, { backgroundColor: palette.overlay }]}
          onPress={close}
        />
        <View
          style={[
            modalStyles.sheet,
            { backgroundColor: palette.card, ...cardEdgeStyle(palette) },
            // Under edge-to-edge the sheet's bottom edge is behind the
            // system's navigation; the last row must stay tappable.
            { paddingBottom: navigationReserve },
          ]}
        >
          <Text style={[modalStyles.title, { color: palette.text }]}>{title}</Text>
          <ScrollView>
            <View accessibilityRole="radiogroup" accessibilityLabel={title}>
              <Pressable
                accessibilityRole="radio"
                accessibilityLabel={t('settings.notificationSoundDefault')}
                accessibilityState={{ selected: !usesCustom }}
                style={[
                  modalStyles.row,
                  rowDividerStyle(palette),
                  !usesCustom && { backgroundColor: palette.bg },
                ]}
                onPress={() => {
                  quiet();
                  onSelectDefault();
                  onClose();
                }}
              >
                <View style={modalStyles.soundRowContent}>
                  <View style={modalStyles.soundRowText}>
                    <Text style={[modalStyles.rowLabel, { color: palette.text }]}>
                      {t('settings.notificationSoundDefault')}
                    </Text>
                    <Text numberOfLines={1} style={[modalStyles.rowSub, { color: palette.muted }]}>
                      {t('settings.notificationSoundDefaultHelp')}
                    </Text>
                  </View>
                </View>
              </Pressable>

              {sound ? (
                <Pressable
                  accessibilityRole="radio"
                  accessibilityLabel={t('settings.reminderSoundCustom')}
                  accessibilityState={{ selected: usesCustom }}
                  style={[
                    modalStyles.row,
                    rowDividerStyle(palette),
                    usesCustom && { backgroundColor: palette.bg },
                  ]}
                  onPress={() => {
                    quiet();
                    onSelectCustom();
                    onClose();
                  }}
                >
                  <View style={modalStyles.soundRowContent}>
                    <View style={modalStyles.soundRowText}>
                      <Text style={[modalStyles.rowLabel, { color: palette.text }]}>
                        {t('settings.reminderSoundCustom')}
                      </Text>
                      <Text numberOfLines={1} style={[modalStyles.rowSub, { color: palette.muted }]}>
                        {importing ? t('settings.notificationSoundCustomImporting') : sound.name}
                      </Text>
                      {sound.trimmed ? (
                        // Only iOS sets this: a notification sound stops at 30 seconds there.
                        <Text style={[modalStyles.rowSub, { color: palette.muted }]}>
                          {t('settings.reminderSoundTrimmed')}
                        </Text>
                      ) : null}
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('settings.reminderSoundRemove')}
                      hitSlop={10}
                      onPress={e => {
                        e.stopPropagation();
                        quiet();
                        onRemove();
                      }}
                      style={[modalStyles.soundPreviewBtn, { borderColor: palette.border }]}
                    >
                      <CloseIcon size={14} color={palette.muted} />
                    </Pressable>
                    {sound.path ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`${t('common.play')}: ${sound.name}`}
                        accessibilityState={{ selected: playing }}
                        hitSlop={10}
                        onPress={e => {
                          e.stopPropagation();
                          if (playing) {
                            quiet();
                          } else if (sound.path) {
                            setPlaying(true);
                            play(sound.path).catch(() => setPlaying(false));
                            forgetEnd();
                            if (sound.durationMs > 0) {
                              ended.current = setTimeout(() => setPlaying(false), sound.durationMs + 400);
                            }
                          }
                        }}
                        style={[modalStyles.soundPreviewBtn, { borderColor: palette.border }]}
                      >
                        <Text style={[modalStyles.soundPreviewIcon, { color: palette.accent }]}>
                          {playing ? '■' : '▶'}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                </Pressable>
              ) : null}
            </View>

            {/* Not choices but ways to bring a sound; what they bring becomes
                "Your own sound" above, chosen, in place of the one before. */}
            {REMINDER_SOUND_SUPPORTED
              ? action(
                  sound ? t('settings.reminderSoundReplace') : t('settings.reminderSoundCustom'),
                  importing
                    ? t('settings.notificationSoundCustomImporting')
                    : t('settings.notificationSoundCustomHelp'),
                  onImportFile,
                )
              : null}
            {REMINDER_SYSTEM_SOUND_SUPPORTED
              ? action(
                  t('settings.notificationSoundSystem'),
                  t('settings.reminderSoundSystemHelp'),
                  onImportSystemSound,
                )
              : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
});
