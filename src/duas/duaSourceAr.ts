/**
 * A dua's source for a reader in Arabic: "Sahih Muslim 234" is صحيح مسلم 234,
 * and what a card says of its hadith is said in Arabic.
 *
 * The source is written once, in English, and turned here piece by piece:
 * whole sentences first, then the names in them. `__tests__/duaSourceAr.test.ts`
 * fails when a source has a piece this does not know.
 */

import { LRI, PDI } from '../i18n/foreignText';

/** ʿ, ʾ and the marks over Latin letters: a name is written with and without them. */
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036fʿʾ’']/g, '');

/** In order: a longer piece before a shorter one it holds. */
const PIECES: ReadonlyArray<readonly [string, string]> = [
  // What a card says of its hadith.
  ['The Prophet ﷺ to Umar ibn Abi Salamah: "Say bismillah, eat with your right hand, and eat from what is closest to you" — ', 'قال النبي ﷺ لعمر بن أبي سلمة: «سمِّ الله، وكُل بيمينك، وكُل مما يليك» — '],
  ['Whoever says this after eating, his past sins are forgiven — ', 'من قاله بعد الطعام غُفر له ما تقدم من ذنبه — '],
  ['The Prophet ﷺ said this when the people of Taif rejected him (Sirat Ibn Hisham; al-Tabarani al-Kabir)', 'دعا به النبي ﷺ حين ردّه أهل الطائف (سيرة ابن هشام؛ الطبراني في الكبير)'],
  ['Recite when setting off on a journey. On the return, say it again and add the next dua "Ayibun taibun abidun li-rabbina hamidun"', 'يقال عند الخروج للسفر، وعند الرجوع يعاد ويزاد فيه الدعاء التالي: «آيبون تائبون عابدون لربنا حامدون»'],
  ['Pray two rakahs of voluntary prayer, then make this dua and name your specific need in place of "this matter"', 'صلِّ ركعتين من غير الفريضة، ثم ادعُ به، وسمِّ حاجتك مكان «هذا الأمر»'],
  ['The best of what the Prophet ﷺ and the prophets before him said; the best dua is that of this day', 'خير ما قاله النبي ﷺ والنبيون من قبله، وخير الدعاء دعاء هذا اليوم'],
  ['whoever says it after the adhan is granted the Prophets ﷺ intercession on the Day of Resurrection', 'من قاله بعد الأذان حلّت له شفاعة النبي ﷺ يوم القيامة'],
  ['The Prophet ﷺ told it to Dubaah, who was ill and wanted to go on hajj', 'قاله النبي ﷺ لضُباعة وكانت وجِعة تريد الحج'],
  ['He said it ﷺ to a girl, Umm Khalid; the words are in the form for a girl', 'قاله ﷺ لأم خالد وهي صغيرة، والخطاب فيه للمؤنث'],
  ['Rather than "if only I had …", which opens the way to Satans work', 'بدل «لو أني فعلت»، فإن «لو» تفتح عمل الشيطان'],
  ['the closing salawat as commonly recited (Dar al-Ifta al-Misriyyah, fatwa 15014)', 'والصلاة في آخره كما جرى عليه العمل (دار الإفتاء المصرية، فتوى 15014)'],
  ['Said by the Prophet ﷺ for Abu Salamah; name the one who has died', 'قاله النبي ﷺ لأبي سلمة، ويُسمّى الميت مكانه'],
  ['The Prophet ﷺ advised Muadh not to leave it after any prayer', 'أوصى النبي ﷺ معاذًا ألا يدعه دبر كل صلاة'],
  ['The Prophet ﷺ said it with a finger he had set on the ground', 'قاله النبي ﷺ وقد وضع إصبعه بالأرض'],
  ['He pointed to it and said the takbir each time he came to it', 'كلما أتى عليه أشار إليه وكبّر'],
  ['No dua a servant makes is better than this, the hadith says', 'وفيه: ما من دعوة يدعو بها العبد أفضل منها'],
  ['The familys name stands where it says "so-and-so"', 'ويُسمّى أهله مكان «فلان»'],
  ['The two names stand where it says "so-and-so"', 'ويُسمّى الميت وأبوه مكان «فلان بن فلان»'],
  ['the opening bismillah from Said ibn Mansur, see Fath al-Bari', 'والبسملة في أوله عند سعيد بن منصور، انظر فتح الباري'],
  ['recited by anyone troubled, with sincere certainty', 'يدعو به من أصابه همّ أو حزن'],
  ['recited by Prophet Muhammad in distress', 'قاله النبي ﷺ عند الشدة'],
  ['most-recited dua of the Prophet', 'أكثر دعاء النبي ﷺ'],
  ['Said by Abdullah ibn Amr when he broke his fast', 'كان يقوله عبد الله بن عمرو إذا أفطر'],
  ['The Prophet ﷺ said it often before his death', 'كان النبي ﷺ يكثر من قوله قبل أن يموت'],
  ['The Prophet ﷺ taught it to Abu Bakr', 'علّمه النبي ﷺ أبا بكر'],
  ['The Prophet ﷺ taught it to Aishah', 'علّمه النبي ﷺ عائشة'],
  ['The Prophets ﷺ dua for his community', 'دعاء النبي ﷺ لأمته'],
  ['The takbir with each of the seven pebbles', 'يكبّر مع كل حصاة من السبع'],
  ['The ṣa and the mudd are measures of food', 'الصاع والمدّ مكيالان للطعام'],
  ['Counted a hundred times in one sitting', 'كان يُعدّ له في المجلس الواحد مئة مرة'],
  ['Three times, making dua in between', 'ثلاث مرات، ويدعو بين ذلك'],
  ['Said quietly, not for them to hear', 'يقوله في نفسه ولا يُسمعه المبتلى'],
  ['Said instead of wishing for death', 'يقوله بدل تمني الموت'],
  ['Then ask for what you need', 'ثم اسأل حاجتك'],
  ['His dua ﷺ for Ibn Abbas', 'دعا به ﷺ لابن عباس'],
  ['His dua ﷺ for Jarir', 'دعا به ﷺ لجرير'],
  ['His dua ﷺ for Anas', 'دعا به ﷺ لأنس'],
  ['His dua ﷺ for Ali', 'دعا به ﷺ لعلي'],
  ['Said by Abu Hurayrah', 'من قول أبي هريرة'],
  ['Said by Ibn Umar', 'من قول ابن عمر'],
  ['Said by Alqamah', 'من قول علقمة'],
  ['The evening dua, said in the morning too', 'دعاء المساء، يقال في الصباح أيضًا'],
  ['Said after the Fajr prayer', 'يقال بعد صلاة الصبح'],
  ['seven times: ', 'سبع مرات: '],
  ['Said twice', 'يقال مرتين'],
  ['recited at sleep', 'عند النوم'],
  ['for the four times', 'وفيه أنه يقال أربعًا'],
  // The grades.
  [' and its chain hasan by Zubair Ali Zai', '، وحسّن إسناده زبير علي زئي'],
  ['Graded sahih or hasan by ', 'صححه أو حسّنه '],
  ['Graded sahih by ', 'صححه '],
  ['Graded hasan by ', 'حسّنه '],
  [', fabricated by ', '، وعدّه موضوعًا '],
  [', weak by ', '، وضعّفه '],
  [' and two others', ' واثنان غيره'],
  [' and three others', ' وثلاثة غيره'],
  // Who reported it.
  ['Narrated by ', 'رواه '],
  ['narrated by ', 'رواه '],
  ['Reported from the Companions — al-Mahamiliyyat', 'مأثور عن الصحابة — المحامليات'],
  ['Practice of Ibn Umar — Musannaf Ibn Abi Shaybah', 'من فعل ابن عمر — مصنف ابن أبي شيبة'],
  // The books.
  ['Sahih al-Bukhari', 'صحيح البخاري'],
  ['Sahih Muslim', 'صحيح مسلم'],
  ['Sahih al-Jami', 'صحيح الجامع'],
  ['Sunan Abi Dawud', 'سنن أبي داود'],
  ['Jami at-Tirmidhi', 'جامع الترمذي'],
  ['Sunan an-Nasai al-Kubra', 'السنن الكبرى للنسائي'],
  ['Sunan an-Nasai', 'سنن النسائي'],
  ['Sunan Ibn Majah', 'سنن ابن ماجه'],
  ['Muwatta Malik', 'موطأ مالك'],
  ['Musnad Ahmad', 'مسند أحمد'],
  ['al-Bazzar and at-Tabarani in al-Dua', 'البزار والطبراني في الدعاء'],
  ['at-Tabarani from Abu al-Darda', 'الطبراني عن أبي الدرداء'],
  ['al-Shafii, al-Umm', 'الشافعي في الأم'],
  ['al-Mahalli on Minhaj al-Talibin', 'المحلي على منهاج الطالبين'],
  ['Quran', 'القرآن'],
  // The people.
  ['Muhyi al-Din Abd al-Hamid', 'محيي الدين عبد الحميد'],
  ['Muhammad Fuad Abd al-Baqi', 'محمد فؤاد عبد الباقي'],
  ['Abd al-Fattah Abu Ghuddah', 'عبد الفتاح أبو غدة'],
  ['Bashar Awad Maarouf', 'بشار عواد معروف'],
  ['Shuaib al-Arnaut', 'شعيب الأرناؤوط'],
  ['Zubair Ali Zai', 'زبير علي زئي'],
  ['Ahmad Shakir', 'أحمد شاكر'],
  ['Ibn Abi Shaybah', 'ابن أبي شيبة'],
  ['al-Albani', 'الألباني'],
  ['al-Hakim', 'الحاكم'],
  ['Ibn Hibban', 'ابن حبان'],
  ['al-Bazzar', 'البزار'],
  ['al-Bukhari', 'البخاري'],
  ['at-Tirmidhi', 'الترمذي'],
  ['Ibn Majah', 'ابن ماجه'],
  ['Abu Dawud', 'أبو داود'],
  ['Muslim', 'مسلم'],
  ['Ahmad', 'أحمد'],
  // What joins them.
  [' and ', ' و'],
  ['see ', 'انظر '],
  [', ', '، '],
  ['; ', '؛ '],
];

const PLAIN_PIECES = PIECES.map(([english, arabic]) => [plain(english), arabic] as const);

export function sourceInArabic(source: string): string {
  const arabic = PLAIN_PIECES.reduce((s, [english, words]) => s.split(english).join(words), plain(source));
  // "3:191–194" and "1/276" keep their order in a line that runs the other way.
  return arabic.replace(/\d+[:/]\d+(?:[–-]\d+)?/g, ref => `${LRI}${ref}${PDI}`);
}
