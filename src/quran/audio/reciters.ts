/**
 * Reciter registry — QR-15/16 (docs/quran-reader-plan.md).
 *
 * Forty-two mainstream reciters, every one verified to have a complete
 * EveryAyah per-ayah MP3 set (HTTP range probes: the original five on
 * 2026-07-04, sixteen more in v2.7.27 on 2026-07-05, twenty-one more in
 * v2.8.4 on 2026-07-30 — the last batch probed at 1:1, 2:286 and 114:6
 * so a partial set could not pass).
 *
 * `hasTimings` marks reciters with validated word-timing data from
 * cpfair/quran-align (CC BY 4.0), re-hosted on this repo's own
 * `quran-timings-v1` release (same trust model as the mushaf pages).
 * Reciters without timings still play perfectly — the reader falls back
 * from word-level to ayah-level highlighting (see `useWordTiming.ts`).
 *
 * Coverage note (v2.7.28 audit): quran-align's corpus covers 9 of our
 * 42 recordings — every timing set it publishes for an EveryAyah
 * murattal folder we ship is hosted and wired up. The other 33
 * recordings have NO public forced-alignment data (word timings are
 * per-recording; generating them needs an offline CMUSphinx alignment
 * run against each reciter's audio), so ayah-level highlight is the
 * honest ceiling for them today.
 *
 * Audio streams from everyayah.com on explicit user action, or plays
 * fully offline once a surah is downloaded (see `audioStore.ts`).
 *
 * ── A RECITATION BELONGS TO A READING ─────────────────────────────────
 *
 * The forty-two above are all Ḥafṣ, which went without saying while Ḥafṣ
 * was the only muṣḥaf in the app. It is not: a reader on a Warsh page had
 * no Warsh voice to hear it in (#46). `riwayah` names the reading a
 * recording is of, absent meaning Ḥafṣ, and the picker offers the
 * reader's own first.
 *
 * The ayah NUMBERING is the same in both, so nothing downstream changes —
 * the same 002255.mp3 is the same ayah. What differs is the wording, which
 * is the whole reason a Warsh reader wants a Warsh reciter.
 */

import type { RiwayahId } from '../riwayat';
import { hasSurahTable } from './surahRecitation';
import { IS_WEB_APP, WEB_APP_RECITER_ID } from '../../config/webApp';
import { sure } from '../../utils/sure';

export type Reciter = {
  /** Stable id used in settings + file paths. */
  id: string;
  /** Display name (proper noun — not translated). */
  name: string;
  /** Arabic display name. */
  arabicName: string;
  /** EveryAyah folder (also the timing-file basename). */
  folder: string;
  /** Word-level timing data available (quran-align). */
  hasTimings: boolean;
  /**
   * Extra spellings the search box should match (v2.8.4).
   *
   * Arabic names have no single Latin transliteration: العجمي is written
   * Ajmi, Ajami, Ajamy, Ajmy; الحصري is Husary, Husari, Hosary. Someone
   * searching "alajami" got an empty list and concluded the reciter was not
   * there — which is exactly the report that prompted this field. Only the
   * variants that a person would plausibly type, not every permutation;
   * `searchReciters` already ignores case, spaces, hyphens and the "al"
   * article, so those never need to be listed.
   */
  aliases?: readonly string[];
  /**
   * The reading this recording is of. Absent means Ḥafṣ — every reciter
   * in this file was one before Warsh audio existed here, and saying so
   * forty-two times would say nothing.
   */
  riwayah?: RiwayahId;
  /**
   * About how long this reciter takes over a word, in seconds — for the
   * memorisation drill's rest when a file's length was not measured
   * (rest.ts). Absent means a murattal pace, `DEFAULT_SECONDS_PER_WORD`;
   * the slow styles say so. An estimate only: the measured length
   * (recitationEdges.ts) is used wherever there is one.
   */
  secondsPerWord?: number;
  /**
   * A WHOLE-SURAH recitation: one file per surah, from mp3quran.net, cut
   * into ayahs by the boundaries in `data/surahRecitations/<id>.json`
   * (surahRecitation.ts). Absent for every EveryAyah reciter, whose files
   * are one per ayah already.
   *
   * These are played only from a full download — the whole recitation on
   * the device — and the app says so, and says that its ayah tracking is a
   * best attempt rather than a guarantee: see `isWholeSurah`.
   */
  surahFiles?: {
    /** The folder the surah files are in, ending in `/`. */
    server: string;
    /** mp3quran's id for this recording, whose ayah timings these are. */
    moshaf: number;
  };
};

/** A murattal pace, for a reciter that does not give its own. */
export const DEFAULT_SECONDS_PER_WORD = 0.55;
/** The slow styles: mujawwad, and the teaching recitation. */
const SLOW_SECONDS_PER_WORD = 0.9;

/**
 * Warsh ʿan Nāfiʿ — issue #46.
 *
 * EveryAyah keeps these under `warsh/`, which is why these two carry a
 * slash where every other folder is a bare name. Both were probed the
 * way the catalogue's own note requires, at 1:1, 2:286 and 114:6, plus
 * 18:10 and 36:1 — all 206.
 *
 * A THIRD ONE IS NOT HERE. `warsh/warsh_Abdul_Basit_128kbps` answers 206
 * at 1:1, 2:255, 2:285, 114:6 and 404 at 2:286 — the last ayah of
 * al-Baqarah is simply missing from the set. A reciter who stops mid-surah
 * once is a reciter who stops mid-surah, and the probe list exists exactly
 * so a partial set cannot pass.
 *
 * Neither has word timings: quran-align's corpus is Ḥafṣ, and timings are
 * per-recording. Ayah-level highlight is the honest ceiling, the same as
 * for the thirty-three Ḥafṣ recordings without them.
 */
export const WARSH_RECITERS: ReadonlyArray<Reciter> = [
  {
    id: 'warsh-dosari',
    name: 'Ibrahim Al-Dosari',
    arabicName: 'إبراهيم الدوسري',
    folder: 'warsh/warsh_ibrahim_aldosary_128kbps',
    hasTimings: false,
    riwayah: 'warsh',
    aliases: ['dosary', 'dossari', 'aldosari', 'ibrahim'],
  },
  {
    id: 'warsh-jazaery',
    name: 'Yassin Al-Jazaery',
    arabicName: 'ياسين الجزائري',
    folder: 'warsh/warsh_yassin_al_jazaery_64kbps',
    hasTimings: false,
    riwayah: 'warsh',
    aliases: ['jazairi', 'jazaeri', 'aljazaery', 'yasin', 'yassine'],
  },
];

/**
 * Whole-surah recitations — issue #110, and the readings that had no voice.
 *
 * mp3quran.net publishes these as one file per surah, with the time every
 * ayah starts and ends inside it. Each was checked against its own audio
 * before it went in (October 2026): every surah present, the ayah count
 * the reading's own (the Madani count for Warsh and Qālūn), the starts in
 * the pauses before their ayahs on eight sample surahs, and a constant
 * bitrate, so a jump to an ayah lands where it should. Seven recordings
 * offered by the same source failed that and are not here, and five more
 * that passed were left out as the least listened to and the most work to
 * place ayah by ayah (docs/data-sources.md).
 *
 * The publisher's boundaries are then moved onto the pause nearest each
 * of them by `tools/surah-audio/align.py`, which decodes every surah to
 * find them. That is the best the recording allows and no more: where a
 * reciter runs one ayah into the next without a breath there is nothing
 * to find, and the boundary is the publisher's. So the app labels these
 * as best-effort for ayah tracking, and plays them from a full download
 * only — the file has to be on the device to be cut at all reliably.
 *
 * The site's terms (its privacy policy's "Copyrights" section) allow any
 * developer to copy its material. Credited in RECITATION_ATTRIBUTION.
 */
const MQ = 'https://cdn.mp3quran.net/audio/';

export const SURAH_FILE_RECITERS: ReadonlyArray<Reciter> = [
  {
    id: 'husary-warsh',
    name: 'Mahmoud Khalil Al-Husary (Warsh)',
    arabicName: 'محمود خليل الحصري',
    folder: 'mp3quran/husary-warsh',
    hasTimings: false,
    riwayah: 'warsh',
    aliases: ['hosary', 'husari', 'hussary', 'hussari', 'alhusary'],
    surahFiles: { server: `${MQ}mahmoud-husary/r3/`, moshaf: 120 },
  },
  {
    id: 'warsh-koshi',
    name: 'Al-Oyoun Al-Koshi',
    arabicName: 'العيون الكوشي',
    folder: 'mp3quran/warsh-koshi',
    hasTimings: false,
    riwayah: 'warsh',
    aliases: ['kouchi', 'kushi', 'laayoun', 'ayoun', 'oyoon', 'alkoshi'],
    surahFiles: { server: `${MQ}laayoun-kouchi/r1/`, moshaf: 16 },
  },
  {
    id: 'husary-qalun',
    name: 'Mahmoud Khalil Al-Husary (Qalun)',
    arabicName: 'محمود خليل الحصري',
    folder: 'mp3quran/husary-qalun',
    hasTimings: false,
    riwayah: 'qalun',
    aliases: ['hosary', 'husari', 'hussary', 'hussari', 'alhusary', 'qaloon'],
    surahFiles: { server: `${MQ}mahmoud-husary/r5/`, moshaf: 270 },
  },
  {
    id: 'qalun-hudhaify',
    name: 'Ali Al-Hudhaify (Qalun)',
    arabicName: 'علي بن عبدالرحمن الحذيفي',
    folder: 'mp3quran/qalun-hudhaify',
    hasTimings: false,
    riwayah: 'qalun',
    aliases: ['huthaifi', 'hudhaifi', 'huzaifi', 'qaloon'],
    surahFiles: { server: `${MQ}ali-hudhaifi/r2/`, moshaf: 75 },
  },
  {
    id: 'shubah-hudhaify',
    name: "Ali Al-Hudhaify (Shu'bah)",
    arabicName: 'علي بن عبدالرحمن الحذيفي',
    folder: 'mp3quran/shubah-hudhaify',
    hasTimings: false,
    riwayah: 'shubah',
    aliases: ['huthaifi', 'hudhaifi', 'huzaifi', 'shuba', 'shouba'],
    surahFiles: { server: `${MQ}ali-hudhaifi/r3/`, moshaf: 305 },
  },
  {
    id: 'zahrani',
    name: 'Abdulaziz Az-Zahrani',
    arabicName: 'عبدالعزيز الزهراني',
    folder: 'mp3quran/zahrani',
    hasTimings: false,
    aliases: ['zahrany', 'alzahrani', 'abdulaziz'],
    surahFiles: { server: `${MQ}abdulaziz-zahrani/r1/`, moshaf: 56 },
  },
  {
    id: 'maasaraawi',
    name: 'Ahmad Issa Al-Maasaraawi',
    arabicName: 'أحمد عيسى المعصراوي',
    folder: 'mp3quran/maasaraawi',
    hasTimings: false,
    aliases: ['masarawi', 'maasarawi', 'masrawi', 'issa'],
    surahFiles: { server: `${MQ}ahmad-masarawi/r1/`, moshaf: 289 },
  },


  {
    id: 'balilah',
    name: 'Bandar Balilah',
    arabicName: 'بندر بليلة',
    folder: 'mp3quran/balilah',
    hasTimings: false,
    aliases: ['baleela', 'balila', 'baleelah', 'bandar'],
    surahFiles: { server: `${MQ}bandar-baleela/r1/`, moshaf: 217 },
  },
  {
    id: 'dosari-hafs',
    name: 'Ibrahim Al-Dosari (Hafs)',
    arabicName: 'إبراهيم الدوسري',
    folder: 'mp3quran/dosari-hafs',
    hasTimings: false,
    aliases: ['dosary', 'dossari', 'aldosari', 'ibrahim'],
    surahFiles: { server: `${MQ}ibrahim-dosari/r2/`, moshaf: 232 },
  },
  {
    id: 'salah-hashim',
    name: 'Salah Al-Hashim',
    arabicName: 'صلاح الهاشم',
    folder: 'mp3quran/salah-hashim',
    hasTimings: false,
    aliases: ['hashem', 'alhashim', 'salah'],
    surahFiles: { server: `${MQ}salah-hashim/r1/`, moshaf: 44 },
  },
  {
    id: 'tunaiji',
    name: 'Khalifa Al-Tunaiji',
    arabicName: 'خليفة الطنيجي',
    folder: 'mp3quran/tunaiji',
    hasTimings: false,
    aliases: ['tunaiji', 'tonaiji', 'tunaiji', 'khalifah'],
    surahFiles: { server: `${MQ}khalifa-tunaiji/r1/`, moshaf: 24 },
  },

  {
    id: 'salemi',
    name: 'Mansour Al-Salemi',
    arabicName: 'منصور السالمي',
    folder: 'mp3quran/salemi',
    hasTimings: false,
    aliases: ['salimi', 'mansur', 'mansoor'],
    surahFiles: { server: `${MQ}mansour-salimi/r1/`, moshaf: 245 },
  },

  {
    id: 'buaijan',
    name: "Abdullah Al-Bu'ayjan",
    arabicName: 'عبدالله البعيجان',
    folder: 'mp3quran/buaijan',
    hasTimings: false,
    aliases: ['buajan', 'buayjan', 'bueijan', 'albuajan'],
    surahFiles: { server: `${MQ}abdullah-buaijan/r1/`, moshaf: 58 },
  },
  {
    id: 'dukhain',
    name: 'Haitham Al-Dukhain',
    arabicName: 'هيثم الدخين',
    folder: 'mp3quran/dukhain',
    hasTimings: false,
    aliases: ['dukheen', 'dokhain', 'haytham'],
    surahFiles: { server: `${MQ}haitham-dukhain/r1/`, moshaf: 273 },
  },
  {
    id: 'wadee-yamani',
    name: "Wadee' Al-Yamani",
    arabicName: 'وديع اليمني',
    folder: 'mp3quran/wadee-yamani',
    hasTimings: false,
    aliases: ['wadeea', 'wadi', 'yemeni', 'yamani'],
    surahFiles: { server: `${MQ}wadee-yamani/r1/`, moshaf: 219 },
  },

];

const ALL_RECITERS: ReadonlyArray<Reciter> = [
  {
    id: 'husary',
    name: 'Mahmoud Khalil Al-Husary',
    arabicName: 'محمود خليل الحصري',
    folder: 'Husary_64kbps',
    hasTimings: true,
    aliases: ['hosary', 'husari', 'hussary', 'hussari', 'alhusary'],
  },
  {
    id: 'alafasy',
    name: 'Mishary Rashid Alafasy',
    arabicName: 'مشاري راشد العفاسي',
    folder: 'Alafasy_128kbps',
    hasTimings: true,
    aliases: ['afasy', 'mishari', 'meshari', 'mashary', 'alafasi'],
  },
  {
    id: 'abdulbasit',
    name: 'Abdul Basit Abdus-Samad',
    arabicName: 'عبد الباسط عبد الصمد',
    folder: 'Abdul_Basit_Murattal_64kbps',
    hasTimings: true,
    aliases: [
      'abdel basset',
      'abdulbasset',
      'abd al basit',
      'abdul baset',
      'samad',
    ],
  },
  {
    id: 'minshawi',
    name: 'Mohamed Siddiq El-Minshawi',
    arabicName: 'محمد صديق المنشاوي',
    folder: 'Minshawy_Murattal_128kbps',
    hasTimings: true,
    aliases: ['minshawy', 'menshawi', 'menshawy', 'minshawee'],
  },
  {
    id: 'shuraym',
    name: 'Saud Al-Shuraim',
    arabicName: 'سعود الشريم',
    folder: 'Saood_ash-Shuraym_128kbps',
    hasTimings: true,
    aliases: ['shuraim', 'shureim', 'shoraim', 'saud'],
  },
  {
    id: 'sudais',
    name: 'Abdurrahman As-Sudais',
    arabicName: 'عبد الرحمن السديس',
    folder: 'Abdurrahmaan_As-Sudais_192kbps',
    hasTimings: true,
    aliases: ['sudays', 'sedais', 'soudais', 'abdul rahman'],
  },
  {
    id: 'shatri',
    name: 'Abu Bakr Ash-Shatri',
    arabicName: 'أبو بكر الشاطري',
    folder: 'Abu_Bakr_Ash-Shaatree_128kbps',
    hasTimings: true,
    aliases: ['shaatri', 'shatry', 'shaatree', 'abubakr'],
  },
  {
    id: 'rifai',
    name: 'Hani Ar-Rifai',
    arabicName: 'هاني الرفاعي',
    folder: 'Hani_Rifai_192kbps',
    hasTimings: true,
    aliases: ['refai', 'rifaai', 'rifa3i', 'hani'],
  },
  {
    id: 'tablawi',
    name: 'Mohammad Al-Tablawi',
    arabicName: 'محمد الطبلاوي',
    folder: 'Mohammad_al_Tablaway_128kbps',
    hasTimings: true,
    aliases: ['tablaway', 'tablawy', 'tiblawi'],
  },
  {
    id: 'maher',
    name: 'Maher Al-Muaiqly',
    arabicName: 'ماهر المعيقلي',
    folder: 'Maher_AlMuaiqly_64kbps',
    hasTimings: false,
    aliases: ['muaiqly', 'moaiqly', 'muayqali', 'muaikly', 'almuaiqly'],
  },
  {
    id: 'ghamdi',
    name: 'Saad Al-Ghamdi',
    arabicName: 'سعد الغامدي',
    folder: 'Ghamadi_40kbps',
    hasTimings: false,
    aliases: ['ghamadi', 'ghamidi', 'saad'],
  },
  {
    id: 'ajmi',
    name: 'Ahmed Al-Ajmi',
    arabicName: 'أحمد بن علي العجمي',
    folder: 'ahmed_ibn_ali_al_ajamy_128kbps',
    hasTimings: false,
    aliases: [
      'ajami',
      'ajamy',
      'ajmy',
      'ahmad al ajmi',
      'ahmed alajami',
      'ibn ali',
    ],
  },
  {
    id: 'ayyub',
    name: 'Muhammad Ayyub',
    arabicName: 'محمد أيوب',
    folder: 'Muhammad_Ayyoub_128kbps',
    hasTimings: false,
    aliases: ['ayoub', 'ayyoub', 'ayub'],
  },
  {
    id: 'jibreel',
    name: 'Muhammad Jibreel',
    arabicName: 'محمد جبريل',
    folder: 'Muhammad_Jibreel_128kbps',
    hasTimings: false,
    aliases: ['jibril', 'gibril', 'jibreen'],
  },
  {
    id: 'dosari',
    name: 'Yasser Ad-Dossari',
    arabicName: 'ياسر الدوسري',
    folder: 'Yasser_Ad-Dussary_128kbps',
    hasTimings: false,
    aliases: ['dossari', 'dussary', 'dosary', 'yasser'],
  },
  {
    id: 'hudhaify',
    name: 'Ali Al-Hudhaify',
    arabicName: 'علي الحذيفي',
    folder: 'Hudhaify_128kbps',
    hasTimings: false,
    aliases: ['huthaify', 'hudhaifi', 'huzaifi', 'hothaifi'],
  },
  {
    id: 'qatami',
    name: 'Nasser Al-Qatami',
    arabicName: 'ناصر القطامي',
    folder: 'Nasser_Alqatami_128kbps',
    hasTimings: false,
    aliases: ['qattami', 'katami', 'nasser'],
  },
  {
    id: 'basfar',
    name: 'Abdullah Basfar',
    arabicName: 'عبد الله بصفر',
    folder: 'Abdullah_Basfar_64kbps',
    hasTimings: false,
    aliases: ['basfer', 'busfar'],
  },
  {
    id: 'abbad',
    name: 'Fares Abbad',
    arabicName: 'فارس عباد',
    folder: 'Fares_Abbad_64kbps',
    hasTimings: false,
    aliases: ['abad', 'fares'],
  },
  {
    id: 'budair',
    name: 'Salah Al-Budair',
    arabicName: 'صلاح البدير',
    folder: 'Salah_Al_Budair_128kbps',
    hasTimings: false,
    aliases: ['bodair', 'bdair', 'budayr'],
  },
  {
    id: 'juhany',
    name: 'Abdullah Al-Juhany',
    arabicName: 'عبد الله عواد الجهني',
    folder: 'Abdullaah_3awwaad_Al-Juhaynee_128kbps',
    hasTimings: false,
    aliases: ['juhaynee', 'juhani', 'jehani', 'awwad', 'awad'],
  },

  // ── Added in v2.8.4 ────────────────────────────────────────────────
  // Twenty-one more complete EveryAyah sets, each verified by HTTP range
  // probe on 2026-07-30 against three ayat spread across the mushaf
  // (1:1, 2:286, 114:6) — a folder that answers 206 for the first ayah
  // but 404 for the last is a partial set, and shipping one would strand
  // a listener mid-surah. `Mahmoud_Ali_Al_Banna_32kbps` is the working
  // spelling; the lower-case `mahmoud_ali_albanna_32kbps` seen in some
  // indexes is a 404.
  //
  // Three of these are MUJAWWAD (and one MUALLIM) readings by reciters
  // already listed in murattal: a different recording, a different style,
  // and the one people ask for by name — so they are separate entries,
  // labelled, rather than replacements.
  {
    id: 'abdulbasit-mujawwad',
    name: 'Abdul Basit Abdus-Samad (Mujawwad)',
    arabicName: 'عبد الباسط عبد الصمد — مجود',
    folder: 'Abdul_Basit_Mujawwad_128kbps',
    hasTimings: false,
    secondsPerWord: SLOW_SECONDS_PER_WORD,
    aliases: ['abdel basset mujawwad', 'mujawwad', 'mujawad'],
  },
  {
    id: 'minshawi-mujawwad',
    name: 'Mohamed Siddiq El-Minshawi (Mujawwad)',
    arabicName: 'محمد صديق المنشاوي — مجود',
    folder: 'Minshawy_Mujawwad_192kbps',
    hasTimings: false,
    secondsPerWord: SLOW_SECONDS_PER_WORD,
    aliases: ['minshawy', 'menshawi', 'mujawwad', 'mujawad'],
  },
  {
    id: 'husary-mujawwad',
    name: 'Mahmoud Khalil Al-Husary (Mujawwad)',
    arabicName: 'محمود خليل الحصري — مجود',
    folder: 'Husary_Mujawwad_64kbps',
    hasTimings: false,
    secondsPerWord: SLOW_SECONDS_PER_WORD,
    aliases: ['hosary', 'husari', 'mujawwad', 'mujawad'],
  },
  {
    id: 'husary-muallim',
    name: 'Mahmoud Khalil Al-Husary (Muallim)',
    arabicName: 'محمود خليل الحصري — المعلم',
    folder: 'Husary_Muallim_128kbps',
    hasTimings: false,
    secondsPerWord: SLOW_SECONDS_PER_WORD,
    aliases: ['hosary', 'husari', 'muallim', 'mualim', 'teacher'],
  },
  {
    id: 'jaber',
    name: 'Ali Jaber',
    arabicName: 'علي جابر',
    folder: 'Ali_Jaber_64kbps',
    hasTimings: false,
    aliases: ['jabir', 'jabr'],
  },
  {
    id: 'sowaid',
    name: 'Ayman Suwaid',
    arabicName: 'أيمن سويد',
    folder: 'Ayman_Sowaid_64kbps',
    hasTimings: false,
    aliases: ['suwayd', 'sowaid', 'swaid', 'tajweed'],
  },
  {
    id: 'akhdar',
    name: 'Ibrahim Al-Akhdar',
    arabicName: 'إبراهيم الأخضر',
    folder: 'Ibrahim_Akhdar_32kbps',
    hasTimings: false,
    aliases: ['akhder', 'akhdhar', 'ibrahim'],
  },
  {
    id: 'qahtani',
    name: 'Khalid Al-Qahtani',
    arabicName: 'خالد عبد الله القحطاني',
    folder: 'Khaalid_Abdullaah_al-Qahtaanee_192kbps',
    hasTimings: false,
    aliases: ['qahtaanee', 'kahtani', 'qahtany', 'khaled'],
  },
  {
    id: 'qasim',
    name: 'Muhsin Al-Qasim',
    arabicName: 'محسن القاسم',
    folder: 'Muhsin_Al_Qasim_192kbps',
    hasTimings: false,
    aliases: ['kasim', 'qassim', 'mohsen'],
  },
  {
    id: 'bukhatir',
    name: 'Salah Bukhatir',
    arabicName: 'صلاح بوخاطر',
    folder: 'Salaah_AbdulRahman_Bukhatir_128kbps',
    hasTimings: false,
    aliases: ['boukhatir', 'bukhatier', 'salah'],
  },
  {
    id: 'salamah',
    name: 'Yasser Salamah',
    arabicName: 'ياسر سلامة',
    folder: 'Yaser_Salamah_128kbps',
    hasTimings: false,
    aliases: ['salama', 'yaser'],
  },
  {
    id: 'alili',
    name: 'Aziz Alili',
    arabicName: 'عزيز عليلي',
    folder: 'aziz_alili_128kbps',
    hasTimings: false,
    aliases: ['aleeli', 'azeez'],
  },
  {
    id: 'banna',
    name: 'Mahmoud Ali Al-Banna',
    arabicName: 'محمود علي البنا',
    folder: 'Mahmoud_Ali_Al_Banna_32kbps',
    hasTimings: false,
    aliases: ['albanna', 'elbanna', 'bana'],
  },
  {
    id: 'matrood',
    name: 'Abdullah Al-Matrood',
    arabicName: 'عبد الله المطرود',
    folder: 'Abdullah_Matroud_128kbps',
    hasTimings: false,
    aliases: ['matroud', 'matrud', 'mtrood'],
  },
  {
    id: 'yassin',
    name: 'Sahl Yassin',
    arabicName: 'سهل ياسين',
    folder: 'Sahl_Yassin_128kbps',
    hasTimings: false,
    aliases: ['yasin', 'sahal'],
  },
  {
    id: 'neana',
    name: 'Ahmed Neana',
    arabicName: 'أحمد نعينع',
    folder: 'Ahmed_Neana_128kbps',
    hasTimings: false,
    aliases: ['nuaina', 'nuaynia', 'naina'],
  },
  {
    id: 'abdulkareem',
    name: 'Muhammad Abdul Kareem',
    arabicName: 'محمد عبد الكريم',
    folder: 'Muhammad_AbdulKareem_128kbps',
    hasTimings: false,
    aliases: ['abdulkarim', 'abdel karim'],
  },
  {
    id: 'nabil-rifai',
    name: 'Nabil Ar-Rifai',
    arabicName: 'نبيل الرفاعي',
    folder: 'Nabil_Rifa3i_48kbps',
    hasTimings: false,
    aliases: ['refai', 'rifa3i', 'rifaai', 'nabeel'],
  },
  {
    id: 'alaqimy',
    name: 'Akram Al-Alaqimy',
    arabicName: 'أكرم العلاقمي',
    folder: 'Akram_AlAlaqimy_128kbps',
    hasTimings: false,
    aliases: ['alaqmi', 'alaqemy', 'akram'],
  },
  {
    id: 'mansoori',
    name: 'Karim Mansouri',
    arabicName: 'كريم منصوري',
    folder: 'Karim_Mansoori_40kbps',
    hasTimings: false,
    aliases: ['mansoori', 'mansuri', 'kareem'],
  },
  {
    id: 'suesy',
    name: 'Ali Hajjaj Al-Suesy',
    arabicName: 'علي حجاج السويسي',
    folder: 'Ali_Hajjaj_AlSuesy_128kbps',
    hasTimings: false,
    aliases: ['suwaisy', 'sowesy', 'hajjaj', 'hajaj'],
  },
  ...WARSH_RECITERS,
  ...SURAH_FILE_RECITERS,
] as const;

/**
 * Every reciter the app offers. Mihrab Web offers one: it carries
 * the word timings of a single reciter, and a list of fifty that mostly
 * could not highlight a word would be a poor picture of the reader.
 */
export const RECITERS: ReadonlyArray<Reciter> = IS_WEB_APP
  ? ALL_RECITERS.filter(r => r.id === WEB_APP_RECITER_ID)
  : ALL_RECITERS;

/**
 * Fold a name or query down to what a search should actually compare.
 *
 * Latin: lower case, strip everything that is not a letter or digit, and
 * drop the leading "al"/"el" article — so "Al-Ajmi", "alajmi" and "ajmi"
 * are one string. Arabic: strip the harakat, which nobody types.
 */
export function foldForSearch(value: string): string {
  return (
    value
      .toLowerCase()
      .normalize('NFD')
      // Latin combining accents, then Arabic harakat / superscript alef /
      // Quranic marks / tatweel. Written as escapes on purpose: a combining
      // mark pasted literally into a character class is invisible in a diff.
      .replace(/[\u0300-\u036f\u064b-\u065f\u0670\u06d6-\u06ed\u0640]/g, '')
      .replace(/[^\p{Letter}\p{Number}]+/gu, '')
      .replace(/^(al|el)/, '')
  );
}

/** The reading a recording is of. Absent in the data means Ḥafṣ. */
export function reciterRiwayah(r: Reciter): RiwayahId {
  return r.riwayah ?? 'hafs';
}

/**
 * Reciters in the order the picker shows them: alphabetical by display
 * name. The catalog itself stays in the order they were added — it is the
 * provenance record, and `RECITERS[0]` is the default reciter — so the
 * sort lives here, where it is about reading a list of names.
 *
 * `prefer` puts the reader's own reading first — issue #46. Two Warsh
 * recordings alphabetised into forty-two Ḥafṣ ones are two rows a Warsh
 * reader has to already know the names of to find. Within each group the
 * order is the alphabet, as it always was, and nothing is hidden: a
 * Warsh reader who wants Ḥafṣ audio scrolls past, and a Ḥafṣ reader
 * still sees both Warsh voices at the end of the list.
 */
export function sortedReciters(
  list: ReadonlyArray<Reciter> = playableReciters(),
  prefer?: RiwayahId,
): Reciter[] {
  const rank = (r: Reciter) => (prefer && reciterRiwayah(r) === prefer ? 0 : 1);
  return [...list].sort((a, b) => {
    const byReading = rank(a) - rank(b);
    if (byReading) return byReading;
    const ka = alphabetKey(a);
    const kb = alphabetKey(b);
    return ka < kb ? -1 : ka > kb ? 1 : 0;
  });
}

/**
 * A name as the alphabet compares it: case and accents folded, once.
 *
 * This was `a.name.localeCompare(b.name, 'en', { sensitivity: 'base' })`
 * inside the sort. On Android that call goes out to the platform's collator
 * every time, and the list is sorted when the reader mounts (the voice hint)
 * and again when the ayah sheet does (the picker inside it): profiled on a
 * Pixel 10 Pro, 320 ms of the 540 ms the JavaScript thread was held after a
 * tap on an ayah was this one comparison. The order is the same — a test
 * holds it against the collator's — and a key is made once per name.
 */
const alphabetKeys = new Map<string, string>();
function alphabetKey(r: Reciter): string {
  let key = alphabetKeys.get(r.name);
  if (key === undefined) {
    key = r.name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    alphabetKeys.set(r.name, key);
  }
  return key;
}

/**
 * Filter the reciter list for the picker's search box. Matches the Latin
 * name, the Arabic name, the id and every declared alias, all folded, and
 * returns them alphabetically.
 */
export function searchReciters(
  query: string,
  list: ReadonlyArray<Reciter> = playableReciters(),
  prefer?: RiwayahId,
): Reciter[] {
  const q = foldForSearch(query);
  const sorted = sortedReciters(list, prefer);
  if (!q) return sorted;
  return sorted.filter(r =>
    [r.name, r.arabicName, r.id, ...(r.aliases ?? [])].some(field =>
      foldForSearch(field).includes(q),
    ),
  );
}

export const DEFAULT_RECITER_ID = 'husary';

/**
 * Whether a reciter can be played at all.
 *
 * Every EveryAyah voice can. A whole-surah recitation can only with its
 * boundaries in the app and whole (surahRecitation.ts): without them there
 * is nowhere to cut the surah, and a voice that cannot play is not offered.
 */
export function isPlayable(reciter: Reciter): boolean {
  return !isWholeSurah(reciter) || hasSurahTable(reciter.id);
}

/** The reciters the picker offers: every one that can be played. */
export function playableReciters(): Reciter[] {
  return RECITERS.filter(isPlayable);
}

/**
 * A reciter by id — and, for an id that is unknown or cannot be played,
 * the default one, so a choice the app can no longer honour falls back to
 * a voice rather than to silence.
 */
export function findReciter(id: string): Reciter {
  const found = RECITERS.find(r => r.id === id);
  if (found && isPlayable(found)) return found;
  return sure(
    RECITERS.find(r => r.id === DEFAULT_RECITER_ID) ?? RECITERS[0],
    'a reciter',
  );
}

function pad3(n: number): string {
  return String(n).padStart(3, '0');
}

/** Streaming URL for one ayah's MP3 on EveryAyah. */
export function ayahAudioUrl(
  reciter: Reciter,
  surah: number,
  ayah: number,
): string {
  return `https://everyayah.com/data/${reciter.folder}/${pad3(surah)}${pad3(
    ayah,
  )}.mp3`;
}

/**
 * A whole-surah recitation (`surahFiles`): played from a full download,
 * cut into ayahs by boundaries that are a best attempt — see
 * SURAH_FILE_RECITERS.
 */
export function isWholeSurah(reciter: Reciter): boolean {
  return reciter.surahFiles != null;
}

/** The one file a whole-surah recitation keeps a surah in. */
export function surahAudioUrl(reciter: Reciter, surah: number): string {
  return `${reciter.surahFiles?.server ?? ''}${pad3(surah)}.mp3`;
}

/** Local filename for one ayah's MP3 (relative to the reciter dir). */
export function ayahAudioFileName(surah: number, ayah: number): string {
  return `${pad3(surah)}${pad3(ayah)}.mp3`;
}

/** Word-timing JSON for a reciter, hosted on this repo's release. */
export function reciterTimingsUrl(reciter: Reciter): string {
  return `https://github.com/MihrabHQ/Mihrab/releases/download/quran-timings-v1/${reciter.folder}.timings.json`;
}

export const RECITATION_ATTRIBUTION =
  'Recitation audio courtesy of EveryAyah.com (44 reciters, two of them ' +
  'Warsh) and mp3quran.net (15 whole-surah recitations, among them Warsh, ' +
  'Qalun and Shu\u2019bah). Word timings derived from the quran-align ' +
  'project (Colin Fair), CC BY 4.0. Ayah timings for the mp3quran.net ' +
  'recitations from mp3quran.net, aligned to the audio by Mihrab.';
