/**
 * Every number the recitation follower runs on (docs/quran-recite-build.md
 * §2). Each was measured in tools/recite-t0; the Python name is in the
 * comment. Change one only with a new measurement in
 * docs/quran-recite-progress.md — the follower's fixtures were made with
 * these values and fail with any other.
 */

/** Hz, mono, float. */
export const SAMPLE_RATE = 16000;
/** The model runs every hop (s). `HOP` */
export const HOP_S = 0.4;
/**
 * …and twice as often on a phone fast enough for it (FAST_MAX_S). A word is
 * taken when two hops in a row hold it, so the wait for it is the hops:
 * measured with the shipped model (docs/quran-recite-progress.md, "Twice as
 * often"), 0.2 s takes the median delay on the maintainer's voice from
 * 0.64 s to 0.36 s and on studio audio from 0.30 s to none.
 */
export const FAST_HOP_S = 0.2;
/** Audio scored each hop (s). `WINDOW` */
export const WINDOW_S = 5.0;
/** One model frame (s). `FRAME` */
export const FRAME_S = 0.04;
/** Room noise appended after Stop, so the last word is scored (s). `TAIL` */
export const TAIL_S = 1.0;

/** Expected words kept behind the cursor. `BEHIND` */
export const BEHIND = 3;
/** Expected words ahead of the cursor. `AHEAD` */
export const AHEAD = 12;
/** Share of a word's letters present for "heard". `TH` */
export const WORD_TH = 0.6;
/** To repair a word behind, and for a lost-and-found run. `REPAIR_TH` */
export const REPAIR_TH = 0.8;
/** Heard words in a row needed to jump over unheard ones. `CONFIRM` */
export const CONFIRM = 2;
/** A jump's first word must end this long before the window's end (s). `EDGE_JUMP` */
export const EDGE_JUMP_S = 0.8;
/** Speech without progress before the portion is searched (s). `RELOCATE_AFTER` */
export const RELOCATE_AFTER_S = 2.4;
/** A lost-and-found run: words, letters; how far back counts as going back. */
export const RUN = 3;
export const RUN_LETTERS = 10;
export const BACK_MIN = 8;
/** Starting anywhere, before the first word: a shorter run finds the place sooner. `FIND_RUN` */
export const FIND_RUN = 2;
export const FIND_RUN_LETTERS = 8;
/**
 * Hops further apart than this are a slower phone's, one per pause (§3.6),
 * not live ones: the two windows that confirm a place then cover successive
 * stretches, so the second may begin anywhere from the first's start to a
 * reciter's pace (PAUSE_WORDS_PER_S, plus PAUSE_FIND_SLACK) past its end, and
 * a window too unclear to name a place does not undo the one before it.
 * Not in the Python: it scores live only.
 */
export const PAUSE_HOP_S = 1.5;
export const PAUSE_WORDS_PER_S = 3;
export const PAUSE_FIND_SLACK = 5;
/** Share of recent speech in fillers that sends the follower searching. `ELSEWHERE` */
export const ELSEWHERE = 0.5;

/**
 * forced.py: filler cost per frame below the best letter. `DELTA`
 * 0.5 since the model of step 169,604 (follower 2; it was 1.0): speech that is
 * not the expected words is taken by the filler more readily, so less of it is
 * heard as them. On learners' held-out recordings, against the model before
 * it: "another āyah" heard 13.0 % (was 14.5 %) and "not Qur'an" 10.3 %
 * (11.6 %) at the 0.4 s hop, 14.5 % (14.5 %) and 9.9 % (12.1 %) at 0.2 s,
 * with correct recitation heard as before (docs/quran-recite-progress.md,
 * 2026-12-10).
 */
export const DELTA = 0.5;
/** forced.py: a word not said. `SKIP` */
export const SKIP = -4.0;
/** forced.py: a letter is present at this probability; ≤ 2-letter words need SHORT_TAU. */
export const TAU = 0.1;
export const SHORT_TAU = 0.5;
/** forced.py: frames looked at for ELSEWHERE (2.4 s). `RECENT` */
export const RECENT_FRAMES = 60;

/** Speech that fits nothing for this long → stuck (s). `STUCK` */
export const STUCK_SPEECH_S = 4.0;
/** Silence with the text hidden → stuck (s). Plan E4. */
export const STUCK_SILENCE_S = 6.0;
/** Silence that ends a session (s). Plan E4. */
export const END_SILENCE_S = 120;
/** No touch and no speech this long → "Still reciting?" (s). */
export const NO_TOUCH_S = 1800;
/** A session that ended unasked can be continued for this long (s). Plan E10. */
export const RESUME_WITHIN_S = 3600;

/** speaking(): 100 ms frames above a tenth of the loud reference, over 60 % of the span. */
export const SPEECH_FRAME_S = 0.1;
export const SPEECH_REL = 0.1;
export const SPEECH_SHARE = 0.6;
/**
 * The loudness reference never sinks below this RMS (float samples). The
 * Python took the whole clip's loudest frames; live, before the reciter has
 * said anything, the reference would otherwise be the room, and the room
 * would count as speech.
 */
export const SPEECH_REF_FLOOR = 0.02;

/** "I said it" taps in a sitting before WORD_TH loosens to LOOSE_TH. Plan E6. */
export const LOOSEN_AFTER = 3;
export const LOOSE_TH = 0.5;
/** E7: the share of the words gone through that were heard, under which "check by tapping" is offered. */
export const STEP_ASIDE_SHARE = 0.2;

/** The device benchmark (s per 2 s window): live under the first, per pause under the second. */
export const LIVE_MAX_S = 0.25;
/**
 * The benchmark under which the hop is FAST_HOP_S: a five-second window then
 * takes about 0.125 s, inside the hop with room to spare. (A hop that runs
 * over is not a fault: the next one starts when it ends, on the newest audio.)
 */
export const FAST_MAX_S = 0.05;
export const PAUSE_MAX_S = 1.0;

/** The follower these constants describe; the model's manifest must name it. */
export const FOLLOWER_VERSION = 2;
