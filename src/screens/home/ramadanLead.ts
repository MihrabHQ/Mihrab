import type { PrayerDayState } from '../../hooks/prayerDayState';
import type { PrayerAppSettings } from '../../settings/types';
import type { TFunction } from 'i18next';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../navigation/types';
import { inCalendar } from '../../hijri/useHijriCalendarVersion';
import { startOfLocalDay as ramadanDayStart, eventAt as ramadanEventAt, combineLocalDateAndTime as ramadanClockAt } from '../../utils/prayerTimes';
import { ramadanRowsOnToday } from '../../ramadan/oddNights';
import { ramadanToday } from '../../ramadan/ramadanYear';
import { ramadanRows as ramadanRowsInForce } from '../../ramadan/ramadanSettings';
import { minimalRamadan } from '../../ramadan/minimalRamadan';
import type { useTodayView } from './useTodayView';

/** What the countdown leads with in Ramadan: the end of suhoor, the fast, an odd night. */
export function ramadanLead({
  hijriVersion,
  clock,
  phoneView,
  state,
  settings,
  skipFastInHero,
  t,
  navigation,
}: {
  hijriVersion: number;
  clock: number;
  phoneView: ReturnType<typeof useTodayView>['phoneView'];
  state: Extract<PrayerDayState, { phase: 'ready' }>;
  settings: PrayerAppSettings;
  skipFastInHero: (date: string) => boolean;
  t: TFunction<'translation', undefined>;
  navigation: NativeStackNavigationProp<RootStackParamList>;
}) {
  // Which of Ramadan's rows are on the page now: asked of the calendar
  // through `inCalendar`, so an answer re-sizes the page at once.
  const ramadanShown = inCalendar(hijriVersion, () => {
    const at = new Date(clock);
    const dayStart = ramadanDayStart(at);
    const t0 = phoneView?.today ?? state.today;
    return ramadanRowsOnToday(
      ramadanToday(
        at,
        {
          maghrib: t0?.Maghrib ? ramadanEventAt('Maghrib', t0, dayStart) : null,
          fajr: t0?.Fajr ? ramadanClockAt(dayStart, t0.Fajr) : null,
        },
        { confirmEdges: settings.ramadanConfirmEdges, rows: ramadanRowsInForce(settings.hijriUserMonthStarts) },
      ),
      settings.ramadanOddNightAlert,
    );
  });
  // Minimal has no Ramadan rows: the month changes the words already on
  // the page (`ramadan/minimalRamadan.ts`). Through `inCalendar`, as above.
  const ramadanOnMinimal = inCalendar(hijriVersion, () => {
        const at = new Date(clock);
        const dayStart = ramadanDayStart(at);
        const t0 = phoneView?.today ?? state.today;
        return minimalRamadan(
          ramadanToday(
            at,
            {
              maghrib: t0?.Maghrib ? ramadanEventAt('Maghrib', t0, dayStart) : null,
              fajr: t0?.Fajr ? ramadanClockAt(dayStart, t0.Fajr) : null,
            },
            { confirmEdges: settings.ramadanConfirmEdges, rows: ramadanRowsInForce(settings.hijriUserMonthStarts) },
          ),
          t0,
          phoneView ? phoneView.tomorrow : state.tomorrow,
          at,
          skipFastInHero,
        );
      });
  // THE HERO'S WORDS FOR THE FAST, on the full page as on Minimal
  // (`ramadan/minimalRamadan.ts` has the cases). The prayer's line takes
  // "Iftar" or "Imsak" when that is what is next; where Suhoor ends
  // before Fajr the hero counts to that moment instead (`suhoorEndsAt`),
  // and Fajr's line takes no lead.
  let heroLead: Record<string, string | undefined> | undefined;
  let suhoorEndsAt: number | undefined;
  {
    const { lead } = ramadanOnMinimal;
    if (lead?.prayer === 'Maghrib') heroLead = { Maghrib: t('ramadan.iftar', 'Iftar') };
    else if (lead?.prayer === 'Fajr') {
      if (lead.imsakAt) suhoorEndsAt = lead.imsakAt.getTime();
      else heroLead = { Fajr: t('ramadan.imsak', 'Imsak') };
    }
  }
  const oddNight = ramadanOnMinimal.night;
  const openNightDua = () =>
    (navigation as unknown as { navigate: (name: string, params: object) => void }).navigate('DhikrTab', {
      view: 'duas',
      category: 'forgiveness',
    });
  return { ramadanShown, heroLead, suhoorEndsAt, oddNight, openNightDua };
}
