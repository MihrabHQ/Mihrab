import { memo, useEffect, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import {
  CompanionTextSheet,
  useCompanionChoice,
} from '../../quran/CompanionTextControls';
import { usePrayerSettings } from '../../context/PrayerSettingsContext';
import { setQuranPrefs, useQuranState } from '../../quran/quranState';
import { queueQuranDownload, quranDownloadState } from '../../quran/quranDownloadManager';
import { hasWordStudyFiles } from '../../quran/wordStudy/wordStudyStore';
import { RiwayahPicker } from '../../quran/RiwayahPicker';
import { hydrateRiwayahData, useRiwayahAvailability } from '../../quran/riwayahData';
import { NestedPageRows } from './NestedPageRows';
import {
  availableRiwayat,
  resolveRiwayah,
  riwayahById,
} from '../../quran/riwayat';
import { useSwitchRiwayah } from '../../quran/useSwitchRiwayah';
import type { RootStackParamList } from '../../navigation/types';
import { SegmentedControl } from '../../components/ui';
import {
  SettingsBlock,
  SettingsGroup,
  SettingsLinkRow,
  SettingsToggleRow,
} from './SettingsGroup';
import { IS_WEB_APP } from '../../config/webApp';

/**
 * Quran preferences — the app-wide companion-text choice (v2.7.40), and
 * whether a surah has one reader or two.
 *
 * ── UNDER EACH VERSE ────────────────────────────────────────────────
 *
 * One control for what renders beneath each ayah everywhere: the mode
 * (translation ⇄ tafsir) and the edition for that mode. Backed by the same
 * persisted stores as the pickers on the Quran page and in the reader
 * (`quranState.prefs.companionMode` / `tafsirEditionId`,
 * `settings.quranTranslationEdition`), so every entry point stays in sync.
 *
 * Shown as a one-line summary row that opens the same bottom sheet the
 * Quran page uses (task #97). It used to render the whole picker inline —
 * both mode segments plus every translation AND tafsir edition, grouped by
 * language — which was several screens of scrolling in the middle of
 * Settings for a choice most people make once.
 *
 * ── READING A SURAH ─────────────────────────────────────────────────
 *
 * The muṣḥaf is the reader. The verse-by-verse list is the other one,
 * and this is the only place it can be asked for — `QuranSurahScreen`
 * reads `settings.quranVerseByVerseEnabled` and the muṣḥaf header shows
 * the switch between them only while it is on.
 */
function QuranCardImpl() {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — resolveRiwayah() (pageCache); availableRiwayat() (pageCache)
  // (tools/compiler-impure.js; babel.reactCompiler.js has why that matters).
  'use no memo';
  const { t } = useTranslation();
  const { settings, updateSettings } = usePrayerSettings('quranVerseByVerseEnabled');
  const { mode, editionLabel } = useCompanionChoice();
  const quran = useQuranState();
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [sheetVisible, setSheetVisible] = useState(false);
  const [riwayahVisible, setRiwayahVisible] = useState(false);
  /**
   * WHICH MUṢḤAF, ASKED WHERE SETTINGS ARE (issue #53 follow-on).
   *
   * The choice has only ever been reachable from the muṣḥaf's own header,
   * and only once a second tradition was already on the device — so the
   * reader who has not downloaded one has no way to find out from the app
   * that there is anything to choose. Here it is a row like any other,
   * always shown: the picker lists every tradition and sends the ones
   * that are not installed to the downloads screen, which is where they
   * are added and removed.
   *
   * The availability caches are in memory and filled by a hydrate call no
   * settings screen was making, so a riwayah installed on this device
   * would have read as absent here. Subscribed AND hydrated.
   */
  useRiwayahAvailability();
  useEffect(() => {
    void hydrateRiwayahData();
  }, []);
  const riwayah = resolveRiwayah(quran.prefs.riwayah);
  const { switchRiwayah, notice: riwayahNotice } = useSwitchRiwayah();
  const onDevice = availableRiwayat().length;

  const modeLabel =
    mode === 'tafsir'
      ? t('quran.tafsir', 'Tafsir')
      : t('quran.viewToggleTranslation', 'Translation');

  return (
    <>
      {/* First, because it is a choice about the TEXT — everything below
          is about what is shown around it. */}
      <SettingsGroup
        title={t('quran.riwayahSettingsTitle', 'Reading tradition')}
        footer={t('quran.riwayahSettingsHelp', {
          defaultValue:
            'Which muṣḥaf the reader draws. Ḥafṣ is built in; the other reading traditions are downloaded once and can be removed again. Your place, your bookmarks and your khatmah are kept in verses, so they follow you from one to another.',
        })}>
        <SettingsLinkRow
          testID="settings-riwayah-row"
          title={t('quran.riwayahSettingsTitle', 'Reading tradition')}
          value={t(riwayahById(riwayah).nameKey, riwayahById(riwayah).arabic)}
          onPress={() => setRiwayahVisible(true)}
        />
        {IS_WEB_APP ? null : (
        <SettingsLinkRow
          testID="settings-riwayah-manage"
          title={t('quran.riwayahManage', 'Add or remove traditions')}
          value={t('quran.riwayahOnDevice', {
            defaultValue: '{{count}} on this device',
            count: onDevice,
          })}
          onPress={() => navigation.navigate('SettingsDownloads')}
        />
        )}
      </SettingsGroup>
      <SettingsGroup
        title={t('quran.companionTitle', 'Under each verse')}
        footer={t('quran.companionHelp', {
          defaultValue:
            'Applies everywhere a verse is shown — the reader, the verse of the day, and the daily-ayah notification. Also changeable from any verse.',
        })}>
        <SettingsLinkRow
          testID="settings-companion-row"
          title={modeLabel}
          value={editionLabel}
          onPress={() => setSheetVisible(true)}
        />
      </SettingsGroup>
      {/* The verse of the day, as a card on the Qur'an page: off unless
          asked for. It was there for everyone, one more row above the
          surah list; the daily notification is its own switch. */}
      <SettingsGroup
        title={t('quran.verseOfDay', 'Verse of the day')}
        footer={t('quran.verseOfDaySettingHelp', {
          defaultValue:
            'Shows a verse at the top of the Quran page, with its translation or tafsir, changing each day. The daily-ayah notification is separate — see Notifications.',
        })}>
        <SettingsToggleRow
          testID="settings-verse-of-day"
          title={t('quran.verseOfDayOnQuranPage', 'Show on the Quran page')}
          value={quran.prefs.verseOfDay}
          onValueChange={next => setQuranPrefs({ verseOfDay: next })}
        />
      </SettingsGroup>
      {/* The second reader, and whether there is one. Below the companion
          choice deliberately: what sits under each ayah is a decision
          nearly everybody makes, and this is one most people never will. */}
      <SettingsGroup
        title={t('quran.readerTitle', 'Reading a surah')}
        footer={t('quran.verseByVerseHelp', {
          defaultValue:
            'Off, a surah opens as the mushaf and stays there. On, it can also be read as a list of verses with the translation under each one, and the reader’s header carries a button to move between the two.',
        })}>
        <SettingsToggleRow
          testID="settings-verse-by-verse"
          title={t('quran.verseByVerse', 'Verse-by-verse view')}
          value={settings.quranVerseByVerseEnabled}
          onValueChange={next =>
            updateSettings({ quranVerseByVerseEnabled: next })
          }
        />
      </SettingsGroup>
      {/* Word by word (docs/quran-word-study-plan.md §5.4, §5.8): the verse
          view's switch, here too, and what is under each word. Only where
          that view is on, and only on Ḥafṣ, whose words the set describes
          (§5: no switch under another riwayah). Turning it on without the set queues its
          download, as the footer says — the verse view's own switch asks
          first, this one has said it already. */}
      {settings.quranVerseByVerseEnabled && !IS_WEB_APP && riwayah === 'hafs' ? (
        <SettingsGroup
          footer={t('wordStudy.wordByWordSub', {
            defaultValue:
              'In the verse view, each āyah word by word, with its meaning or root under each word. Ḥafṣ only. Turning it on downloads word study (about 5 MB) if it is not on this device.',
          })}>
          <SettingsToggleRow
            testID="settings-word-by-word"
            title={t('wordStudy.wordByWord', 'Word by word')}
            value={quran.prefs.wordByWord}
            onValueChange={next => {
              setQuranPrefs({ wordByWord: next });
              if (next) {
                void hasWordStudyFiles().then(here => {
                  if (!here && quranDownloadState().running?.kind !== 'wordStudy') {
                    queueQuranDownload({ kind: 'wordStudy' });
                  }
                });
              }
            }}
          />
        </SettingsGroup>
      ) : null}
      {settings.quranVerseByVerseEnabled && !IS_WEB_APP && riwayah === 'hafs' ? (
        <SettingsGroup
          title={t('wordStudy.underEachWord', 'Under each word')}
          footer={t('wordStudy.lineAutoSub', 'The root when the app is in Arabic, the meaning otherwise')}>
          <SettingsBlock>
            <SegmentedControl
              accessibilityLabel={t('wordStudy.underEachWord', 'Under each word')}
              segments={[
                { key: 'auto', label: t('wordStudy.lineAuto', 'Automatic') },
                { key: 'meaning', label: t('wordStudy.lineMeaning', 'Meaning') },
                { key: 'root', label: t('wordStudy.lineRoot', 'Root') },
              ]}
              value={quran.prefs.wordByWordLine}
              onChange={wordByWordLine => setQuranPrefs({ wordByWordLine })}
            />
          </SettingsBlock>
        </SettingsGroup>
      ) : null}
      {/* While you read, Khatmah & bookmarks, the word reader, tajweed:
          each its own page. They were seven more groups down this one,
          eleven in all, and the last of them was three screens from the
          first. */}
      <NestedPageRows parent="SettingsQuran" />
      {/* The same picker the muṣḥaf header opens, so the two entry
          points cannot drift apart — including the one-time notice that
          a reflowing muṣḥaf breaks its lines differently
          (`useSwitchRiwayah`). A tradition that is not on the device
          sends the reader to the downloads screen instead of doing
          nothing, which is what `onManage` is for. */}
      <RiwayahPicker
        visible={riwayahVisible}
        current={riwayah}
        onClose={() => setRiwayahVisible(false)}
        onPick={id => {
          setRiwayahVisible(false);
          if (id !== riwayah) switchRiwayah(id);
        }}
        onManage={() => {
          setRiwayahVisible(false);
          navigation.navigate('SettingsDownloads');
        }}
      />
      {riwayahNotice}
      <CompanionTextSheet
        visible={sheetVisible}
        onClose={() => setSheetVisible(false)}
      />
    </>
  );
}

export const QuranCard = memo(QuranCardImpl);
