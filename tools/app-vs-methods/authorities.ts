/**
 * The authorities the app computes on the phone, the source it serves each by, and the Asrs it offers
 * (`'printed'` alone where the app serves the one Asr the source prints whatever the reader's school —
 * `providerHidesHanafiAsr` in src/settings/providerUi.ts; the check then asks with both schools and
 * holds the app to that one Asr, and fails if the list here and the app's disagree).
 *
 * Not here: Diyanet worldwide (71 million times; its Swedish places are in the daily "app's methods"
 * check) and Türkiye Takvimi, which the app does not compute.
 */
export type AsrChoice = 'printed' | 'shafii' | 'hanafi';
export type Checked = {
  authority: string;
  provider: string;
  asrs: readonly AsrChoice[];
  /** The zone a phone in these places is set to, where mihrab-methods pins another (Morocco: 'Etc/GMT'). */
  phoneZone?: string;
  /** A prayer the app shows a fixed number of minutes from the printed time on purpose, with why. */
  appShift?: { prayer: 'Fajr' | 'Sunrise' | 'Dhuhr' | 'Asr' | 'Maghrib' | 'Isha'; minutes: number; why: string };
  /** Days the app answers differently on purpose, with why: not compared. */
  daysAside?: { from: string; to: string; why: string }[];
  /** Places of mihrab-methods the app does not serve at all, or that no reader can be given (scripts/sync-methods.js LEFT_OUT), with why. */
  leftOut?: Record<string, string>;
  /**
   * Places whose computation point the app's own source declines — it would ask the network there —
   * understood and accepted, with why. Any other such place fails the check.
   */
  notCoveredOk?: Record<string, string>;
};

const BOTH = ['shafii', 'hanafi'] as const;
const ONE = ['printed'] as const;
const ABROAD =
  "a town abroad (Kosovo, North Macedonia, Montenegro, Preševo) whose column the Community prints; the app carries Albania's own eleven towns only";

export const AUTHORITIES: readonly Checked[] = [
  { authority: 'sweden', provider: 'islamiska_forbundet', asrs: ONE },
  {
    authority: 'morocco',
    provider: 'habous',
    asrs: ONE,
    phoneZone: 'Africa/Casablanca',
    daysAside: [
      {
        from: '2026-09-17',
        to: '2026-09-19',
        why: "the Ministry printed GMT three days before the clocks moved (20 September); the app wrote those days on the phone's clock, still GMT+1",
      },
    ],
    leftOut: { '303': 'Tahla, listed twice: city 94 stands at the same point, so a reader there is always given 94' },
  },
  { authority: 'algeria', provider: 'marw', asrs: ONE },
  {
    authority: 'indonesia',
    provider: 'kemenag',
    asrs: BOTH,
    leftOut: {
      '32': 'OPEN: North Labuhanbatu has the same coordinates as Labuhanbatu (30) in the regency list, so a reader there is given 30',
      '40': 'OPEN: North Padang Lawas has the same coordinates as Padang Lawas (39) in the regency list, so a reader there is given 39',
    },
  },
  { authority: 'kazakhstan', provider: 'kazakhstan', asrs: ONE },
  { authority: 'egypt', provider: 'egypt', asrs: BOTH },
  { authority: 'brunei', provider: 'brunei', asrs: BOTH },
  { authority: 'qatar', provider: 'qatar', asrs: BOTH },
  { authority: 'kuwait', provider: 'kuwait', asrs: BOTH },
  {
    authority: 'jordan',
    provider: 'jordan',
    asrs: BOTH,
    leftOut: { '33': "Jerusalem: the Ministry prints it, outside the country's outline; the app does not serve it" },
  },
  { authority: 'tatarstan', provider: 'dumrt', asrs: ONE },
  { authority: 'cdum', provider: 'cdum', asrs: ONE },
  {
    authority: 'albania',
    provider: 'kmsh',
    asrs: BOTH,
    leftOut: {
      '12': ABROAD,
      '13': ABROAD,
      '14': ABROAD,
      '15': ABROAD,
      '16': ABROAD,
      '17': ABROAD,
      '18': ABROAD,
      '19': ABROAD,
      '20': ABROAD,
      '21': ABROAD,
      '22': ABROAD,
    },
  },
  { authority: 'bulgaria', provider: 'grandmufti', asrs: BOTH },
  {
    authority: 'banuri',
    provider: 'banuri',
    asrs: BOTH,
    appShift: { prayer: 'Dhuhr', minutes: 1, why: 'the page prints the zenith (zawal); the app shows Dhuhr as the minute after it' },
  },
  {
    authority: 'uae',
    provider: 'uae',
    asrs: BOTH,
    notCoveredOk: {
      '85': 'Greater and Lesser Tunb: held by Iran, outside the outline the app draws',
      '86': 'Abu Musa: held by Iran, outside the outline the app draws',
    },
  },
  { authority: 'tehran', provider: 'tehran', asrs: BOTH },
  { authority: 'wifaq', provider: 'wifaq', asrs: BOTH },
  { authority: 'tunisia', provider: 'tunisia', asrs: BOTH },
  { authority: 'saudi', provider: 'saudi', asrs: BOTH },
  { authority: 'norway', provider: 'norway', asrs: ONE },
  { authority: 'maldives', provider: 'maldives', asrs: BOTH },
  { authority: 'oman', provider: 'oman', asrs: BOTH },
  { authority: 'srilanka', provider: 'srilanka', asrs: BOTH },
  { authority: 'iggo', provider: 'iggo', asrs: BOTH },
  { authority: 'mjc', provider: 'mjc', asrs: BOTH },
];
