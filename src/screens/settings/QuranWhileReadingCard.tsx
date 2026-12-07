import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { setQuranPrefs, useQuranState } from '../../quran/quranState';
import { volumeKeysAvailable } from '../../native/volumeKeys';
import { SettingsGroup, SettingsToggleRow } from './SettingsGroup';

/**
 * Settings → Quran → While you read: the screen staying on, the volume
 * buttons turning pages, and the reading lock.
 *
 * Three groups of the Quran page (QuranCard) that are all about the HAND
 * and the phone while a surah is open, moved to a page of their own when
 * that page reached eleven groups.
 */
function QuranWhileReadingCardImpl() {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — volumeKeysAvailable() (Dimensions.get)
  // (tools/compiler-impure.js; babel.reactCompiler.js has why that matters).
  'use no memo';
  const { t } = useTranslation();
  const quran = useQuranState();

  return (
    <>
      {/* READING's own preference, not Tilāwah's coffee cup (#52). They
          shared one flag, which is a bug in the other direction: a cup
          switched off for an evening of listening left the muṣḥaf going
          dark days later, and nothing on the reader's side had said so.
          They hold the same counted lock; what differs is who asked. */}
      <SettingsGroup
        title={t('quran.screenTitle', 'While you read')}
        footer={t('quran.keepAwakeHelp', {
          defaultValue:
            'Holds the screen on while a surah or the mushaf is open, and lets go the moment you leave — so reading does not mean tapping the screen to keep it lit. Tilawah has its own coffee button for listening, and your phone’s own screen timeout is left alone.',
        })}>
        <SettingsToggleRow
          testID="settings-keep-awake"
          title={t('quran.keepAwake', 'Keep the screen on')}
          value={quran.prefs.readerKeepAwake}
          onValueChange={next => setQuranPrefs({ readerKeepAwake: next })}
        />
      </SettingsGroup>
      {/* Android phones only — see `volumeKeysAvailable`. Elsewhere the
          buttons cannot be taken from the system, or are the wrong gesture
          for a tablet held like a book, and a switch that did nothing
          would only be a thing to wonder about (#68). */}
      {volumeKeysAvailable() ? (
        <SettingsGroup
          title={t('quran.volumeKeysTitle', 'Page turning')}
          footer={t('quran.volumeKeysHelp', {
            defaultValue:
              'While the mushaf is open, volume down goes to the next page and volume up to the previous one. The buttons change the volume as usual again as soon as you select an ayah or leave the mushaf.',
          })}>
          <SettingsToggleRow
            testID="settings-volume-keys"
            title={t('quran.volumeKeys', 'Turn pages with the volume buttons')}
            value={quran.prefs.volumeKeyPaging}
            // The lock's button comes with the buttons: whoever turns
            // pages with them is holding the phone in one hand. Turning
            // them off leaves the button as it is.
            onValueChange={next =>
              setQuranPrefs(next ? { volumeKeyPaging: true, lockButton: true } : { volumeKeyPaging: false })
            }
          />
          {/* Only while the buttons turn pages (#72): the direction means
              nothing without them. */}
          {quran.prefs.volumeKeyPaging ? (
            <SettingsToggleRow
              testID="settings-volume-keys-up-forward"
              title={t('quran.volumeKeysUpForward', 'Volume up goes to the next page')}
              value={quran.prefs.volumeKeyUpForward}
              onValueChange={next => setQuranPrefs({ volumeKeyUpForward: next })}
            />
          ) : null}
        </SettingsGroup>
      ) : null}
      {/* THE READING LOCK (#72, #75), its own switch on every platform. It
          was a sub-switch of the volume buttons, on the reasoning that a
          locked page needs something else to turn it — but unlocking IS
          that, and the lock is wanted on an iPhone held in bed as much as
          on an Android phone. The muṣḥaf's page bar has the same switch
          when `lockButton` is on, and the badge on a locked page is the
          way out. */}
      <SettingsGroup
        title={t('quran.touchLockTitle', 'Reading lock')}
        footer={
          t('quran.touchLockHelp', {
            defaultValue:
              'A locked page does not turn or scroll away under your hand, and a tap does not hide or show the controls. A tap on a word still opens its ayah. Press and hold the page for the controls, and hold the lock in the corner of the page to unlock.',
          }) +
          (volumeKeysAvailable()
            ? ' ' +
              t(
                'quran.touchLockHelpButtons',
                'With the volume buttons turning pages, they still turn a locked page.',
              )
            : '')
        }>
        <SettingsToggleRow
          testID="settings-touch-lock"
          title={t('quran.touchLock', 'Lock the page to touch')}
          value={quran.prefs.touchLock}
          onValueChange={next => setQuranPrefs({ touchLock: next })}
        />
        {quran.prefs.touchLock ? (
          <SettingsToggleRow
            testID="settings-touch-lock-freeze"
            title={t('quran.touchLockFreeze', 'Also ignore taps on the words')}
            help={t(
              'quran.touchLockFreezeHelp',
              'For listening with the phone in a pocket, or a child: the page answers nothing but a press and hold.',
            )}
            value={quran.prefs.touchLockFreeze}
            onValueChange={next => setQuranPrefs({ touchLockFreeze: next })}
          />
        ) : null}
        <SettingsToggleRow
          testID="settings-lock-button"
          title={t('quran.lockButton', 'Show the lock button')}
          help={t('quran.lockButtonHelp', 'On the mushaf: a tap on it locks the page, a hold unlocks it.')}
          value={quran.prefs.lockButton}
          onValueChange={next => setQuranPrefs({ lockButton: next })}
        />
      </SettingsGroup>
    </>
  );
}

export const QuranWhileReadingCard = memo(QuranWhileReadingCardImpl);
