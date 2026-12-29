/**
 * The cities most often looked for, by the names people type.
 *
 * The app's own list of places (Diyanet's, src/providers/data/diyanetPlaces.json)
 * spells many of them the Turkish way or without accents: Mekke, Cidde,
 * Kopenhagen. Someone who types "Mecca", "København" or مكة would find
 * nothing. These come first in the suggestions, whatever the list has.
 *
 * latitude | longitude | country | name shown | Arabic name | other spellings.
 * '-' for the country where naming one would say more than a place search
 * should.
 */
const ROWS = `
21.4225|39.8262|SA|Makkah|مكة المكرمة|Mecca,Mekka,La Mecque,La Meca,Mekke,Мекка,मक्का,মক্কা,麦加,مکہ
24.4672|39.6111|SA|Madinah|المدينة المنورة|Medina,Médine,Medine,Медина,मदीना,মদিনা,麦地那,مدینہ
31.7767|35.2345|-|Jerusalem (al-Quds)|القدس|Al Quds,Kudus,Jérusalem,Jerusalén,Иерусалим,耶路撒冷
24.7136|46.6753|SA|Riyadh|الرياض|Riyad,Riad
21.5433|39.1728|SA|Jeddah|جدة|Jidda,Cidde,Djeddah
30.0444|31.2357|EG|Cairo|القاهرة|Kairo,Le Caire,El Cairo,Kahire,Каир,开罗
31.2001|29.9187|EG|Alexandria|الإسكندرية|Alexandrie,Iskenderiye
31.9539|35.9106|JO|Amman|عمّان|
33.5138|36.2765|SY|Damascus|دمشق|Damas,Damaskus,Sam
36.2021|37.1343|SY|Aleppo|حلب|Halep,Alep
33.8938|35.5018|LB|Beirut|بيروت|Beyrouth,Beyrut
33.3152|44.3661|IQ|Baghdad|بغداد|Bagdad
30.5085|47.7804|IQ|Basra|البصرة|Basrah
36.1911|44.0092|IQ|Erbil|أربيل|Hewler,Arbil
31.5017|34.4668|PS|Gaza|غزة|Gazze
31.9038|35.2034|PS|Ramallah|رام الله|
25.2048|55.2708|AE|Dubai|دبي|Dubaï
24.4539|54.3773|AE|Abu Dhabi|أبوظبي|
25.2854|51.5310|QA|Doha|الدوحة|
29.3759|47.9774|KW|Kuwait City|مدينة الكويت|Kuwait,Kuveyt
26.2285|50.5860|BH|Manama|المنامة|Bahrain
23.5880|58.3829|OM|Muscat|مسقط|Maskat
15.3694|44.1910|YE|Sanaa|صنعاء|Sana
15.5007|32.5599|SD|Khartoum|الخرطوم|Hartum
32.8872|13.1913|LY|Tripoli|طرابلس|
36.8065|10.1815|TN|Tunis|تونس|
36.7538|3.0588|DZ|Algiers|الجزائر|Alger,Argel,Cezayir
35.6971|-0.6308|DZ|Oran|وهران|
34.0209|-6.8416|MA|Rabat|الرباط|
33.5731|-7.5898|MA|Casablanca|الدار البيضاء|Dar el Beida
31.6295|-7.9811|MA|Marrakesh|مراكش|Marrakech
34.0181|-5.0078|MA|Fes|فاس|Fez,Fès
35.7595|-5.8340|MA|Tangier|طنجة|Tanger
18.0735|-15.9582|MR|Nouakchott|نواكشوط|
14.7167|-17.4677|SN|Dakar|داكار|
6.5244|3.3792|NG|Lagos|لاغوس|
12.0022|8.5920|NG|Kano|كانو|
2.0469|45.3182|SO|Mogadishu|مقديشو|Muqdisho
9.5624|44.0770|SO|Hargeisa|هرجيسا|
9.0300|38.7400|ET|Addis Ababa|أديس أبابا|Addis Abeba
-1.2921|36.8219|KE|Nairobi|نيروبي|
-33.9249|18.4241|ZA|Cape Town|كيب تاون|Kaapstad
-26.2041|28.0473|ZA|Johannesburg|جوهانسبرغ|
-29.8587|31.0218|ZA|Durban|ديربان|
41.0082|28.9784|TR|Istanbul|إسطنبول|İstanbul,Стамбул
39.9334|32.8597|TR|Ankara|أنقرة|
38.4237|27.1428|TR|Izmir|إزمير|İzmir
35.6892|51.3890|IR|Tehran|طهران|Teheran,Téhéran,Tahran
34.5553|69.2075|AF|Kabul|كابل|Kaboul,Kabil
24.8607|67.0011|PK|Karachi|كراتشي|کراچی,कराची,করাচি
31.5204|74.3587|PK|Lahore|لاهور|لاہور
33.6844|73.0479|PK|Islamabad|إسلام أباد|اسلام آباد
28.6139|77.2090|IN|Delhi|دلهي|New Delhi,दिल्ली,দিল্লি,دہلی
19.0760|72.8777|IN|Mumbai|مومباي|Bombay,मुंबई
17.3850|78.4867|IN|Hyderabad|حيدر أباد|हैदराबाद
22.5726|88.3639|IN|Kolkata|كلكتا|Calcutta,কলকাতা
12.9716|77.5946|IN|Bangalore|بنغالور|Bengaluru
23.8103|90.4125|BD|Dhaka|دكا|Dacca,ঢাকা
22.3569|91.7832|BD|Chittagong|شيتاغونغ|Chattogram,চট্টগ্রাম
24.8949|91.8687|BD|Sylhet|سيلهيت|সিলেট
6.9271|79.8612|LK|Colombo|كولومبو|
-6.2088|106.8456|ID|Jakarta|جاكرتا|雅加达
-7.2575|112.7521|ID|Surabaya|سورابايا|
-6.9175|107.6191|ID|Bandung|باندونغ|
3.1390|101.6869|MY|Kuala Lumpur|كوالالمبور|吉隆坡
1.3521|103.8198|SG|Singapore|سنغافورة|Singapur,Singapour,新加坡
39.9042|116.4074|CN|Beijing|بكين|Peking,Pékin,北京
43.8256|87.6168|CN|Urumqi|أورومتشي|Ürümqi,乌鲁木齐
55.7558|37.6173|RU|Moscow|موسكو|Moskva,Moskau,Moscou,Moskova,Москва
55.7963|49.1088|RU|Kazan|قازان|Казань
59.9343|30.3351|RU|Saint Petersburg|سانت بطرسبرغ|Санкт-Петербург,Sankt Petersburg
41.2995|69.2401|UZ|Tashkent|طشقند|Ташкент
43.2220|76.8512|KZ|Almaty|ألماتي|Алматы
40.4093|49.8671|AZ|Baku|باكو|Bakı,Баку
43.8563|18.4131|BA|Sarajevo|سراييفو|Saraybosna
41.3275|19.8187|AL|Tirana|تيرانا|Tiranë
42.6629|21.1655|XK|Pristina|بريشتينا|Prishtina
51.5074|-0.1278|GB|London|لندن|Londres,Londra,Лондон,लंदन,লন্ডন,伦敦
52.4862|-1.8904|GB|Birmingham|برمنغهام|
53.4808|-2.2426|GB|Manchester|مانشستر|
53.7960|-1.7594|GB|Bradford|برادفورد|
55.8642|-4.2518|GB|Glasgow|غلاسكو|
53.3498|-6.2603|IE|Dublin|دبلن|
48.8566|2.3522|FR|Paris|باريس|Париж,巴黎
45.7640|4.8357|FR|Lyon|ليون|
43.2965|5.3698|FR|Marseille|مرسيليا|
50.8503|4.3517|BE|Brussels|بروكسل|Bruxelles,Brussel,Brüssel
52.3676|4.9041|NL|Amsterdam|أمستردام|
51.9244|4.4777|NL|Rotterdam|روتردام|
52.5200|13.4050|DE|Berlin|برلين|
53.5511|9.9937|DE|Hamburg|هامبورغ|
50.9375|6.9603|DE|Cologne|كولونيا|Köln
48.1351|11.5820|DE|Munich|ميونخ|München
50.1109|8.6821|DE|Frankfurt|فرانكفورت|
48.2082|16.3738|AT|Vienna|فيينا|Wien,Vienne
47.3769|8.5417|CH|Zurich|زيورخ|Zürich
40.4168|-3.7038|ES|Madrid|مدريد|
41.3874|2.1686|ES|Barcelona|برشلونة|
38.7223|-9.1393|PT|Lisbon|لشبونة|Lisboa,Lisbonne
41.9028|12.4964|IT|Rome|روما|Roma,Rom
45.4642|9.1900|IT|Milan|ميلانو|Milano
37.9838|23.7275|GR|Athens|أثينا|Athina,Athen,Atina
59.3293|18.0686|SE|Stockholm|ستوكهولم|
57.7089|11.9746|SE|Göteborg|غوتنبرغ|Gothenburg
55.6050|13.0038|SE|Malmö|مالمو|
59.9139|10.7522|NO|Oslo|أوسلو|
55.6761|12.5683|DK|Copenhagen|كوبنهاغن|København,Kopenhagen,Köpenhamn
60.1699|24.9384|FI|Helsinki|هلسنكي|Helsingfors
52.2297|21.0122|PL|Warsaw|وارسو|Warszawa
40.7128|-74.0060|US|New York|نيويورك|NYC
41.8781|-87.6298|US|Chicago|شيكاغو|
42.3314|-83.0458|US|Detroit|ديترويت|
29.7604|-95.3698|US|Houston|هيوستن|
34.0522|-118.2437|US|Los Angeles|لوس أنجلوس|LA
38.9072|-77.0369|US|Washington DC|واشنطن|
43.6532|-79.3832|CA|Toronto|تورونتو|
45.5017|-73.5673|CA|Montreal|مونتريال|Montréal
-33.8688|151.2093|AU|Sydney|سيدني|
-37.8136|144.9631|AU|Melbourne|ملبورن|
35.6762|139.6503|JP|Tokyo|طوكيو|東京,东京
`;

export type BigCity = {
  latitude: number;
  longitude: number;
  iso: string | null;
  name: string;
  arabic: string;
  also: string[];
};

let read: BigCity[] | null = null;

/** Split when first asked for, not when the app starts. */
export function bigCities(): BigCity[] {
  read ??= ROWS.trim()
    .split('\n')
    .map(row => {
      const [lat, lon, iso, name = '', arabic = '', also = ''] = row.split('|');
      return {
        latitude: Number(lat),
        longitude: Number(lon),
        iso: iso && iso !== '-' ? iso : null,
        name,
        arabic,
        also: also ? also.split(',') : [],
      };
    });
  return read;
}
