import { StackActions, useNavigation } from '@react-navigation/native';
import { memo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usePrayerSettings } from '../../context/PrayerSettingsContext';
import { setQuranPrefs, useQuranState } from '../../quran/quranState';
import { activeKhatmah, khatmahUnreadPages } from '../../quran/khatmahProgress';
import { khatmahDeadline } from '../../quran/khatmahSchedule';
import { khatmahDaysLeft } from '../../quran/khatmahStatus';
import {
  setKhatmahDeadline,
  setKhatmahDuration,
} from '../../quran/khatmahActions';
import {
  formatDeadline,
  KhatmahPacingSheet,
} from '../../quran/KhatmahPacingSheet';
import { SegmentedControl } from '../../components/ui';
import {
  SettingsBlock,
  SettingsGroup,
  SettingsLinkRow,
  SettingsToggleRow,
} from './SettingsGroup';
import { useRenderClock } from '../../hooks/useRenderClock';

/**
 * Settings → Quran → Khatmah & bookmarks: how a khatmah is paced, when its
 * day begins, and what a bookmark is when it is made.
 *
 * These were four groups of the Quran page (QuranCard), which had grown to
 * eleven. They are the ones about KEEPING A PLACE over days, as against
 * what a surah looks like while it is open.
 */
function QuranKhatmahCardImpl() {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — khatmahUnreadPages() (pageCache)
  // (tools/compiler-impure.ts; babel.reactCompiler.js has why that matters).
  'use no memo';
  // The time as of this render, as a value the React Compiler sees change
  // (hooks/useRenderClock.ts): the clock read here directly is kept stale.
  const clock = useRenderClock();
  const navigation = useNavigation();
  const { t, i18n } = useTranslation();
  const { settings, updateSettings } = usePrayerSettings('islamicDayFromMaghrib');
  const quran = useQuranState();
  const [pacingVisible, setPacingVisible] = useState(false);

  /**
   * THE KHATMAH'S PACING, ASKED WHERE SETTINGS ARE.
   *
   * The same decision as the ⋯ menu on the Quran page, and deliberately
   * the same sheet: a reader who thinks of "how long my khatmah takes" as
   * a setting looks here, and a reader who is standing in front of their
   * plan looks there. Only for a plan that is actually running — a
   * pacing row with no khatmah under it would be a setting for nothing,
   * so the group says where one comes from instead.
   */
  const plan = activeKhatmah(quran);
  const planDeadline = plan ? khatmahDeadline(plan) : null;
  const planDaysLeft = plan ? khatmahDaysLeft(plan, clock) : 0;

  return (
    <>
      <SettingsGroup
        title={t('quran.khatmahPacingSettingsTitle', 'Khatmah')}
        footer={
          plan
            ? t('quran.khatmahPacingHelp', {
                defaultValue:
                  'A khatmah is paced either by a length — the portions wait for you — or by a date, which re-cuts what is left over the days that remain. You can move between the two at any point; nothing you have read is affected.',
              })
            : undefined
        }>
        {plan ? (
          <SettingsLinkRow
            testID="settings-khatmah-pacing"
            title={t('quran.khatmahPacingTitle', 'How it is paced')}
            value={
              planDeadline
                ? t('quran.khatmahByDate', {
                    defaultValue: 'by {{date}}',
                    date: formatDeadline(planDeadline, i18n.language),
                  })
                : t('quran.khatmahDays', {
                    defaultValue: '{{count}} days',
                    count: planDaysLeft,
                  })
            }
            onPress={() => setPacingVisible(true)}
          />
        ) : (
          <SettingsLinkRow
            testID="settings-khatmah-start"
            title={t('quran.startKhatmah', 'Start a khatmah')}
            help={t('home.startKhatmahHint', 'The whole Qurʼan, at your pace')}
            onPress={() => navigation.dispatch(StackActions.popTo('Home', { screen: 'QuranTab', params: { khatmah: 'start' } }))}
          />
        )}
      </SettingsGroup>
      {/**
       * WHEN A DAY BEGINS, for the khatmah's own counting.
       *
       * The Islamic day begins at sunset: tarawih belongs to the day that
       * has just started, and a sitting that runs past midnight is one
       * night's reading rather than two days'. Opt-in, because it moves a
       * boundary people have a habit around — and the first evening after
       * switching it on shows today's reading starting over, since the
       * stored snapshot was taken under the other rule.
       *
       * Here rather than with the prayer times because what it changes is
       * what gets COUNTED in a day. The prayer table is deliberately not
       * affected: it turns after the last time of the day, as it always
       * has. See `hijri/islamicDay`.
       */}
      <SettingsGroup
        title={t('quran.dayStartTitle', 'Counting a day')}
        footer={t('quran.dayStartHelp', {
          defaultValue:
            'The Islamic day begins at sunset, so an evening of reading counts towards the day that has just begun and a session that runs past midnight stays one day. Off, days are counted from midnight. This changes the khatmah’s daily portion only — the prayer table still turns after the last time of the day.',
        })}>
        <SettingsToggleRow
          testID="settings-islamic-day"
          title={t('quran.dayStartFromMaghrib', 'Start the day at sunset')}
          value={settings.islamicDayFromMaghrib}
          onValueChange={next =>
            updateSettings({ islamicDayFromMaghrib: next })
          }
        />
      </SettingsGroup>
      {/**
       * WHAT A NEW BOOKMARK DOES.
       *
       * A star already says "this ayah matters to me", so a bookmark is a
       * PLACE — and a place that keeps itself is what a place is for,
       * which is why following is the default for a new install. This
       * decides only how a new one STARTS: the switch on each bookmark's
       * own row still overrides it, for that bookmark, forever.
       *
       * "Ask each time" is offered and not imposed. It does not open a
       * dialog on the way to a bookmark — the ayah sheet shows the choice
       * as a line under the colours, emphasised, and answering it is the
       * tap it was already going to take.
       */}
      <SettingsGroup
        title={t('quran.newBookmarksTitle', 'New bookmarks')}
        footer={t('quran.newBookmarksHelp', {
          defaultValue:
            'A bookmark that follows moves along as you read, so it is where you stopped; a fixed one stays on the ayah you put it on. This sets what a new bookmark starts as — each bookmark keeps its own switch in the Bookmarks list.',
        })}>
        <SettingsBlock>
          <SegmentedControl
            accessibilityLabel={t('quran.newBookmarksTitle', 'New bookmarks')}
            segments={[
              {
                key: 'follow',
                label: t('quran.newBookmarksFollow', 'Follow'),
              },
              { key: 'fixed', label: t('quran.newBookmarksFixed', 'Stay put') },
              { key: 'ask', label: t('quran.newBookmarksAsk', 'Ask') },
            ]}
            value={quran.prefs.bookmarkFollowDefault}
            onChange={bookmarkFollowDefault =>
              setQuranPrefs({ bookmarkFollowDefault })
            }
          />
        </SettingsBlock>
      </SettingsGroup>
      <SettingsGroup
        title={t('quran.bookmarksSettingsTitle', 'Bookmarks')}
        footer={t('quran.bookmarkColourReuseHelp', {
          defaultValue:
            'Off, each colour is one bookmark: choosing a colour that is already on another verse moves that bookmark. On, a colour can be used again and again — for every passage of one kind, say.',
        })}>
        <SettingsToggleRow
          testID="settings-bookmark-colour-reuse"
          title={t('quran.bookmarkColourReuse', 'Reuse colours')}
          value={quran.prefs.bookmarkColourReuse}
          onValueChange={next => setQuranPrefs({ bookmarkColourReuse: next })}
        />
      </SettingsGroup>
      {/* MOUNTED ONLY WHILE IT IS OPEN, for the reason the Quran page
          mounts it that way: the sheet seeds itself from the plan in
          `useState`, which runs once when it mounts. Left mounted with
          the card it would hold the pacing the plan had when Settings
          was opened. */}
      {plan && pacingVisible ? (
        <KhatmahPacingSheet
          visible
          mode="change"
          current={planDeadline}
          currentDays={planDaysLeft}
          unreadPages={khatmahUnreadPages(plan, quran.prefs.riwayah)}
          onClose={() => setPacingVisible(false)}
          onChoose={choice => {
            setPacingVisible(false);
            if (choice.kind === 'days') setKhatmahDuration(choice.days);
            else setKhatmahDeadline(choice.deadline);
          }}
        />
      ) : null}
    </>
  );
}

export const QuranKhatmahCard = memo(QuranKhatmahCardImpl);
