/**
 * The long groups, divided: forty-four duas under "In the prayer" are read
 * by where they are said, not from the first to the last. The headings are
 * `duas.part.<id>` in the locales.
 *
 * Only what a group shows and in what order. `__tests__/duaParts.test.ts`
 * holds every divided group whole: each of its duas once, and no other.
 * Morning and evening are recited through, so they stay one list.
 */
import { duasByCategory, type Dua, type DuaCategory } from './duas';

type PartId =
  | 'adhan' | 'opening' | 'bowing' | 'rising' | 'prostrating' | 'between' | 'tashahhud' | 'salam' | 'night'
  | 'prophets' | 'forgiveness' | 'firmness' | 'rescue' | 'both_lives'
  | 'guidance' | 'love_fear' | 'praise'
  | 'leaving_home' | 'worry' | 'character' | 'harm';

type Part = readonly [id: PartId, duas: readonly string[]];

const PARTS: Partial<Record<DuaCategory, readonly Part[]>> = {
  prayer: [
    ['adhan', ['prayer_after_wudu', 'prayer_after_wudu_full', 'prayer_adhan_testimony', 'prayer_adhan_maghrib']],
    ['opening', ['prayer_open_distance', 'prayer_open_glory', 'prayer_open_face', 'prayer_open_greater', 'prayer_open_character', 'prayer_open_refuge']],
    ['bowing', ['prayer_ruku_azim', 'prayer_ruku_bowed', 'prayer_ruku_forgive', 'prayer_ruku_holy', 'prayer_sujud_praise']],
    ['rising', ['prayer_rise_praise', 'prayer_rise_fill', 'prayer_rise_purify']],
    ['prostrating', ['prayer_sujud_ala', 'prayer_sujud_prostrated', 'prayer_sujud_all_sins', 'prayer_sujud_hidden_open', 'prayer_sujud_refuge', 'prayer_sujud_recitation', 'prayer_sujud_recitation_reward']],
    ['between', ['prayer_between', 'prayer_between_mercy']],
    ['tashahhud', ['prayer_tashahhud', 'prayer_salawat', 'prayer_salawat_wives']],
    ['salam', ['prayer_end_four', 'prayer_end_sin_debt', 'prayer_end_wronged', 'prayer_end_before_after', 'prayer_end_one', 'prayer_end_garden', 'prayer_end_unseen', 'prayer_end_firmness']],
    ['night', ['prayer_night_light', 'prayer_night_begin', 'prayer_night_jibril', 'prayer_sujud_dominion', 'prayer_qunut', 'prayer_after_witr']],
  ],
  quran: [
    ['prophets', ['quran_2_127', 'quran_2_128', 'quran_3_38', 'quran_11_47', 'quran_12_101', 'quran_14_40_41', 'quran_20_25_28', 'quran_21_83', 'quran_21_89', 'quran_26_83_85', 'quran_27_19', 'quran_28_16', 'quran_28_21', 'quran_28_24', 'quran_29_30', 'quran_37_100', 'quran_71_28']],
    ['forgiveness', ['quran_2_286', 'quran_3_16', 'quran_3_147', 'quran_3_191_194', 'quran_23_109', 'quran_23_118', 'forgiveness_rabbi_ighfir', 'quran_40_7_9', 'quran_59_10']],
    ['firmness', ['quran_2_250', 'quran_3_53', 'quran_7_126', 'quran_18_10', 'quran_60_4_5', 'guidance_against_being_misled']],
    ['rescue', ['quran_7_47', 'quran_10_85_86', 'quran_23_97_98', 'quran_25_65', 'quran_66_11']],
    ['both_lives', ['guidance_rabbana_atina', 'quran_17_80', 'quran_23_29', 'quran_46_15', 'quran_66_8', 'family_for_offspring', 'family_for_parents', 'knowledge_seeking']],
  ],
  asking: [
    ['both_lives', ['asking_set_right', 'asking_five_words', 'asking_all_good', 'asking_wellbeing', 'asking_join_hearts', 'asking_early_hours']],
    ['guidance', ['asking_guidance_piety', 'asking_turner_of_hearts', 'asking_guide_steady', 'asking_help_me', 'asking_submitted', 'asking_right_mind']],
    ['love_fear', ['asking_your_love', 'asking_share_of_fear', 'asking_good_deeds', 'asking_poor', 'asking_rejoice', 'asking_martyrdom']],
    ['praise', ['asking_greatest_name', 'asking_bestower', 'asking_two_phrases', 'asking_glory_count', 'asking_ten_words']],
  ],
  protection: [
    ['leaving_home', ['protection_leaving_home', 'protection_going_out', 'protection_market']],
    ['worry', ['protection_morning_evening', 'protection_overpowered', 'protection_poverty', 'protection_hunger', 'protection_disbelief_poverty', 'protection_disbelief_debt', 'protection_loss_of_favour']],
    ['character', ['protection_knowledge_heart', 'protection_what_i_did', 'protection_bad_character', 'protection_hearing_sight', 'protection_laziness_sin', 'protection_prayer_benefit', 'protection_jibril_fire']],
    ['harm', ['protection_evil_eye', 'protection_illnesses', 'protection_sudden_death']],
  ],
};

export const DIVIDED = Object.keys(PARTS) as DuaCategory[];

export type DuaPart = { id: PartId; duas: Dua[] };

/** The parts of a divided group in the order they are shown, or null: one list. */
export function partsOf(category: DuaCategory): DuaPart[] | null {
  const parts = PARTS[category];
  if (!parts) return null;
  const all = duasByCategory(category);
  return parts.map(([id, ids]) => ({ id, duas: ids.flatMap(d => all.find(x => x.id === d) ?? []) }));
}

/**
 * A title under its heading: "Before the salam — refuge from four things" is
 * "Refuge from four things" there. Only where what comes before the dash (a
 * colon in some languages) is the heading's own words.
 */
export function titleUnder(heading: string, title: string, language: string): string {
  const m = /^(.+?)(?:\s*——\s*|\s+—\s+|:\s+)(.+)$/.exec(title);
  if (!m || m[1] !== heading) return title;
  const rest = m[2]!;
  return rest.charAt(0).toLocaleUpperCase(language) + rest.slice(1);
}
