/**
 * /palestine/, and the same page in the site's other languages — a short history of Palestine and how to
 * help, from the maintainer's own flyers. Every page's banner leads here.
 *
 * One template, and the words of each language: English and Swedish below, the
 * rest in palestine/<code>.json. Change a sentence or a figure in all of them;
 * the test fails while a figure or a source differs from the English.
 * Every claim
 * that can be checked carries the number of its source in the list at the
 * foot, and a company is listed only with the reason a named source gives.
 *
 * FIGURES THAT GROW ARE ROUNDED DOWN AND SAID AS "OVER": such a figure stays
 * true when nobody has touched the page for months, and an exact one is
 * wrong the next morning. Raise them now and then (the counts are at the
 * first two sources), and move `updated` with them.
 *
 * No script, no photo, no third-party request: the site's rules hold here.
 */
import fs from 'fs';
import path from 'path';

/** The row of the boycott list that is goods, not a company's name. */
const FRUIT = 3;
const REPO = 'https://github.com/MihrabHQ/help-palestine';
const UPDATED = '2026-12-23';
const esc = (s: string) => s.replace(/&(?!#?\w+;)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const attr = (s: string) => esc(s).replace(/"/g, '&quot;');

const SOURCES = [
  ['moh', 'https://data.techforpalestine.org/', { en: 'Gaza Ministry of Health, daily reports, in the Tech for Palestine datasets', sv: 'Gazas hälsoministerium, dagliga rapporter, i Tech for Palestines dataset' }],
  ['ocha', 'https://www.ochaopt.org/', { en: 'UN OCHA, occupied Palestinian territory, Reported Impact Snapshot, December 2026', sv: 'FN-organet OCHA, ockuperade palestinska områden, Reported Impact Snapshot, december 2026' }],
  ['coi', 'https://www.un.org/unispal/document/israel-has-committed-genocide-in-the-gaza-strip-un-commission-finds-16sep25/', { en: 'UN Independent International Commission of Inquiry, 16 September 2025', sv: 'FN:s oberoende internationella undersökningskommission, 16 september 2025' }],
  ['msf', 'https://www.doctorswithoutborders.org/what-we-do/where-we-work/palestine', { en: 'Doctors Without Borders, Palestine', sv: 'Läkare Utan Gränser, Palestina (på engelska)' }],
  ['zion', 'https://en.wikipedia.org/wiki/Haganah', { en: 'The first Zionist armed organisations, from 1907 (Wikipedia, Haganah)', sv: 'De första sionistiska väpnade organisationerna, från 1907 (Wikipedia, Haganah)' }],
  ['un', 'https://www.un.org/unispal/history/', { en: 'United Nations, History of the Question of Palestine', sv: 'Förenta nationerna, Palestinafrågans historia (på engelska)' }],
  ['mand', 'https://en.wikipedia.org/wiki/Mandatory_Palestine', { en: 'Palestine under British rule: its currency and administration (Wikipedia)', sv: 'Palestina under brittiskt styre: valuta och förvaltning (Wikipedia, på engelska)' }],
  ['pop', 'https://en.wikipedia.org/wiki/Village_Statistics,_1945', { en: 'Government of Palestine, Village Statistics, 1945 (Wikipedia)', sv: 'Palestinas regering, Village Statistics, 1945 (Wikipedia, på engelska)' }],
  ['arm', 'https://www.jewishvirtuallibrary.org/the-haganah', { en: 'British cooperation with the Haganah, 1936–1939 (Jewish Virtual Library)', sv: 'Britternas samarbete med Haganah, 1936–1939 (Jewish Virtual Library)' }],
  ['king', 'https://www.nam.ac.uk/explore/conflict-Palestine', { en: 'National Army Museum (UK), conflict in Palestine', sv: 'National Army Museum (Storbritannien), om konflikten i Palestina' }],
  ['mass', 'https://en.wikipedia.org/wiki/Killings_and_massacres_during_the_1948_Palestine_war', { en: 'Killings and massacres during the 1948 Palestine war (Wikipedia, after Benny Morris and Salman Abu Sitta)', sv: 'Dödande och massakrer under Palestinakriget 1948 (Wikipedia, efter Benny Morris och Salman Abu Sitta)' }],
  ['r57', 'https://www.un.org/unispal/document/auto-insert-190067', { en: 'UN Security Council, resolution 57 (1948)', sv: 'FN:s säkerhetsråd, resolution 57 (1948)' }],
  ['lehi', 'https://www.un.org/unispal/document/auto-insert-178527/', { en: 'Israel’s report to the UN Security Council on Lehi as a terrorist organisation, 1949', sv: 'Israels rapport till FN:s säkerhetsråd om Lehi som terroristorganisation, 1949' }],
  ['part', 'https://en.wikipedia.org/wiki/Nakba', { en: 'Population, land ownership and the partition plan (Wikipedia, Nakba)', sv: 'Befolkning, markägande och delningsplanen (Wikipedia, Nakba)' }],
  ['nakba', 'https://www.aljazeera.com/features/2023/5/15/nakba-mapping-palestinian-villages-destroyed-by-israel-in-1948', { en: 'Al Jazeera, What happened in Palestine in 1948?, after Salman Abu Sitta’s Atlas of Palestine', sv: 'Al Jazeera, What happened in Palestine in 1948?, efter Salman Abu Sittas Atlas of Palestine' }],
  ['un67', 'https://www.un.org/unispal/document/auto-insert-198325/', { en: 'UNRWA, Report of the Commissioner-General, 1966–1967', sv: 'UNRWA, generalkommissariens rapport 1966–1967' }],
  ['phos', 'https://www.hrw.org/news/2009/03/25/israel-white-phosphorus-use-evidence-war-crimes', { en: 'Human Rights Watch, Rain of Fire: Israel’s Unlawful Use of White Phosphorus in Gaza, 2009', sv: 'Human Rights Watch, Rain of Fire: Israels olagliga användning av vit fosfor i Gaza, 2009' }],
  ['y2014', 'https://www.ochaopt.org/content/key-figures-2014-hostilities', { en: 'UN OCHA, key figures on the 2014 hostilities', sv: 'FN-organet OCHA, siffror om kriget 2014' }],
  ['icjo', 'https://www.icj-cij.org/case/186', { en: 'International Court of Justice, advisory opinion of 19 July 2024', sv: 'Internationella domstolen, rådgivande yttrande den 19 juli 2024' }],
  ['r3743', 'https://www.un.org/unispal/document/auto-insert-185486', { en: 'UN General Assembly, resolution 37/43 (1982)', sv: 'FN:s generalförsamling, resolution 37/43 (1982)' }],
  ['unrwa', 'https://www.unrwa.org/what-we-do/eligibility-registration', { en: 'UNRWA, eligibility and registration', sv: 'UNRWA, registrerade flyktingar' }],
  ['bds', 'https://bdsmovement.net/Act-Now-Against-These-Companies-Profiting-From-Genocide', { en: 'BDS movement, Guide to BDS Boycott & Pressure Corporate Priority Targeting', sv: 'BDS-rörelsen, Guide to BDS Boycott & Pressure Corporate Priority Targeting' }],
  ['coke', 'https://www.bdsmovement.net/news/coca-cola-quenching-israel%E2%80%99s-genocidal-soldiers%E2%80%99-thirst', { en: 'BDS movement on Coca-Cola', sv: 'BDS-rörelsen om Coca-Cola' }],
  ['fast', 'https://bdsmovement.net/news/Ramadan-Escalate-Boycott', { en: 'BDS movement, boycott call for Ramadan 2026', sv: 'BDS-rörelsen, bojkottuppropet inför ramadan 2026' }],
  ['hut', 'https://brusselsmorning.com/does-pizza-hut-support-israel-boycotts-and-business-fallout/72269/', { en: 'Brussels Morning on Pizza Hut Israel', sv: 'Brussels Morning om Pizza Hut Israel' }],
  ['zara', 'https://www.elsaltodiario.com/israel/movimiento-bds-pide-boicot-zara-complicidad-regimen-israeli', { en: 'El Salto on the BDS movement’s Zara campaign (in Spanish)', sv: 'El Salto om BDS-rörelsens Zara-kampanj (på spanska)' }],
];
const NUM = Object.fromEntries(SOURCES.map(([k], i) => [k, i + 1]));

const words: any = {
  en: {
    path: '/palestine/', home: '/', source: 'Source', locale: 'en-GB',
    title: 'Palestine: a brief history, and how to help — Mihrab',
    description: 'A short history of Palestine from 1882 to today, with sources: the Nakba, the occupation and Gaza. And how to help: UNRWA, UNICEF, Doctors Without Borders and Tech for Palestine.',
    skip: 'Skip to content', h1: 'A brief history of Palestine',
    lead: '**History is not a moment, it is a story.** The Palestinian struggle cannot be understood by isolating a single event. It is the result of more than a century of displacement, violence and oppression.',
    ctaHelp: 'How to help', ctaHistory: 'Read the history',
    nowEye: 'Gaza', nowH: 'What is happening now',
    nums: [
      ['Over 74,000', 'Palestinians murdered in Gaza since October 2023 [[moh]]'],
      ['Over 21,000', 'of them identified as children [[ocha]]'],
      ['Over 1,800', 'murdered since the ceasefire of October 2025 [[moh]]'],
      ['Over 75%', 'of homes in Gaza damaged or destroyed [[ocha]]'],
    ],
    now: [
      'This is a genocide. The UN’s own Commission of Inquiry came to that conclusion in September 2025. [[coi]] And these are only the deaths that have been reported: many people are still under the rubble.',
    ],
    helpEye: 'Help', helpH: 'How to help', helpLede: 'Each button goes straight to the organisation. Mihrab takes no part of any gift and is not affiliated with any of them.',
    donate: 'Donate', read: 'Learn more',
    orgs: [
      ['UNRWA', 'The UN agency for Palestine refugees. Its teams in Gaza give families cash to buy what they need, run clinics, and keep shelters clean and supplied with water.', 'https://donate.unrwa.org/int/en/gaza', 'donate.unrwa.org'],
      ['UNICEF', 'Emergency aid and clean water, temporary classrooms, support for children in trauma, and help to bring separated children back to their families.', 'https://help.unicef.org/en/donate-monthly-for-children-gaza', 'help.unicef.org'],
      ['Doctors Without Borders', 'Runs and supports hospitals and clinics in Gaza. Israel did not renew its registration and blocks its supplies and international staff. Its Palestinian staff, over 1,400 people, carry on. [[msf]]', 'https://www.msf.org/donate', 'msf.org'],
      ['Tech for Palestine', 'Not a relief fund, but people in technology working for Palestine. Its page has facts to share, and ways to give your skills instead of money.', 'https://techforpalestine.org/learn-more', 'techforpalestine.org'],
    ],
    tipsH: 'Before you give', tips: [
      'A small gift every month lets aid workers plan ahead.',
      'Give on the organisation’s own website. Do not follow a donation link from a message or a stranger.',
      'Money is not the only way. Share what you learn, write to the people who represent you, and choose what you buy.',
    ],
    repo: 'The same ways to help, short enough to share, are on GitHub',
    histEye: '1882 to today', histH: 'A century in short',
    timeline: [
      ['1882–', 'Zionist settlement of Palestine begins, half a century before the Nazis came to power. It was not ordinary migration. From 1897 it was an organised movement whose aim was to make the land its own state, and from 1907 it had armed organisations of its own. [[zion]]'],
      ['1917', 'British troops took control of the territory from the Ottoman Empire. The British occupation of Palestine begins.'],
      ['1917', 'The Balfour Declaration is created: Britain promises a “national home for the Jewish people” in Palestine. [[un]] The declaration itself names the land, because Palestine was a country. It had its own people and, under Britain too, its own name and currency. [[mand]] Muslims, Christians and Jews had lived there side by side for centuries.'],
      ['1918–1947', 'Large-scale Jewish migration under the British occupation. Zionism called for the creation of a Jewish homeland. The British army trained and armed Zionist units. [[arm]] Even so, in 1945 the Palestinians were still over 1.2 million people, two thirds of everyone in the country. [[pop]]'],
      ['1946–1948', '**Massacre after massacre.** The Zionist terrorist groups Irgun and Lehi, and the Haganah, bomb and murder: the King David Hotel, over 90 killed; [[king]] Balad al-Shaykh; Deir Yassin, over 100; Tantura; Lydda, some 250. Researchers have counted dozens more. [[mass]] When Lehi murdered the UN’s own mediator, Folke Bernadotte, the Security Council called the killers “a criminal group of terrorists”, [[r57]] and Israel itself declared Lehi a terrorist organisation. [[lehi]]'],
      ['1947', 'The UN proposes to divide the land between the occupier and the people who own it. It was an absurd proposal: the Zionists owned about 7% of the land and were offered 55% of it. [[part]] The Palestinians refused, as any people would.'],
      ['1948', '**The Nakba.** 750,000 Palestinians ethnically cleansed. Over 80% of the Palestinians in what became Israel were expelled from their land, [[part]] and 78% of Palestine was seized by Zionists. [[nakba]]'],
      ['1967', '300,000 Palestinians displaced by the Six-Day War. [[un67]] Israel occupies the rest of Palestine: the West Bank, East Jerusalem and Gaza. [[un]]'],
      ['1980', 'Israel declared the annexation of East Jerusalem.'],
      ['1987–1993', 'First Intifada.'],
      ['1993', 'The Oslo Accords, with aims to achieve peace within five years.'],
      ['1994', 'Ibrahimi Mosque massacre.'],
      ['1995', 'Israeli settlements built on Palestinian land grew at a rapid pace.'],
      ['2000–2005', 'Second Intifada.'],
      ['2007', 'Israel imposed a blockade on Gaza.'],
      ['2008–2009', '23-day assault on Gaza. Israel fired white phosphorus, which burns through skin and flesh, over the civilian population, and hit a UN school where families had taken shelter. [[phos]]'],
      ['2012', '8-day assault on Gaza.'],
      ['2014', '50-day assault on Gaza, murdering over 2,200 Palestinians, more than 550 of them children. [[y2014]]'],
      ['2021', '11-day assault on Gaza.'],
      ['2023–', '**Genocide in Gaza**, murdering over 74,000 Palestinians. [[moh,coi]]'],
    ],
    landH: 'The land that was taken', landLede: 'How much of Palestine was left to the Palestinians.',
    land: [['Before 1948', 100, 'Palestine'], ['UN proposal, 1947', 43, 'What the UN proposed to leave the Palestinians: about 43%'], ['After 1948', 22, 'The West Bank and Gaza: 22% [[nakba]]'], ['Since 1967', 0, 'All of it is under Israeli occupation [[icjo]]']],
    nakbaEye: '1948', nakbaH: 'The Nakba',
    nakbaNums: [['At least 750,000', 'Palestinians forcibly displaced [[nakba]]'], ['Over 500', 'towns and villages destroyed [[nakba]]'], ['Some 15,000', 'Palestinians murdered, 1947–1949 [[nakba]]']],
    nakba: [
      'The Nakba — “the catastrophe” — refers to the forced displacement of over 750,000 Palestinians and the massacre of some 15,000 people between 1947 and 1949, when Zionist militias attacked over 500 towns and villages. [[nakba]] But the Nakba didn’t begin there. It was rooted in British colonialism and the 1917 Balfour Declaration, a colonial promise to give away land Britain didn’t own.',
      'European Zionist settlers began colonizing the land with support from the British army, which trained and armed them. [[arm]] Zionist groups like Irgun and Lehi committed brutal massacres, such as in Deir Yassin, even before the State of Israel was declared. [[mass]] Their leaders later led the State of Israel, and their militias became part of the Israeli army (IDF).',
      '**The Nakba is not history — it is ongoing.** What we see today in Gaza, over 74,000 Palestinians murdered, is not a new war. It is the continuation of the same project: a campaign of systematic ethnic cleansing. The same weapons, the same ideology, and the same global silence. The right to the land belongs to the people who have lived there for generations, not to an occupying force.',
      'Over 5 million Palestine refugees are registered with UNRWA today. [[unrwa]] They have never been allowed to return.',
    ],
    resEye: 'The law', resH: 'Resistance is a right',
    res: ['Palestine is occupied. The UN says so, and in 2024 the International Court of Justice found the occupation unlawful. [[icjo]]', 'Every people has the right to free itself from occupation. The UN General Assembly has confirmed that struggle as legitimate “by all available means, including armed struggle”, and named the Palestinian people. [[r3743]] When Palestinians and Arabs have fought against the taking of their land, that has been resistance. The same international law protects all civilians.'],
    boyEye: 'What you buy', boyH: 'Boycotting, and why we do it',
    boy: ['**Boycott is a simple but powerful tool for change.** By refusing to support companies and states that profit from oppression, we create economic consequences and political pressure.', 'Strategic and long-term boycotts, with broad support, can drive legal and policy changes. They allow every individual to contribute to a larger movement — and together we make a difference.', 'The companies below, and the reasons, are those given by the Palestinian-led BDS movement and the other sources named.'],
    list: [
      ['Coca-Cola', 'factory in the Atarot settlement; a subsidiary produces wine from grapes grown in settlements [[coke]]'],
      ['Disney+', 'for how its parent company Disney glorifies Israel in its productions [[bds]]'],
      ['HP (Hewlett Packard)', 'provides technology to Israel’s government, military, prisons and police that upholds apartheid [[bds]]'],
      ['Israeli fruits, vegetables and wine', 'often labelled “Product of Israel”, but come from stolen land [[bds]]'],
      ['McDonald’s', 'its Israeli franchise donated food to the IDF [[fast]]'],
      ['Burger King', 'its Israeli branch supported the IDF, and the company stayed silent [[bds,fast]]'],
      ['Pizza Hut', 'its Israeli branch mocked Palestinian prisoners on hunger strike and gave food to the IDF [[hut]]'],
      ['Siemens', 'builds an energy project linked to illegal settlements [[bds]]'],
      ['SodaStream', 'previously operated in a settlement, now in the Naqab desert, threatening Bedouins [[bds]]'],
      ['Wix', 'Israeli company on the BDS movement’s boycott list [[bds]]'],
      ['Zara', 'for its business in Israel; the BDS movement has a campaign against it [[zara]]'],
    ],
    boyEnd: 'Such lists change. The movement’s own page has the current one.', boyLink: 'See the current list',
    wantH: 'What we demand', want: 'An immediate end to the Israeli occupation of Palestine. An end to the genocide in Gaza and to decades of human rights abuses. A just and lasting solution that follows international law and leads to a viable and independent Palestinian state.',
    srcH: 'Sources', upd: 'Last reviewed', srcNote: 'Figures that keep growing are rounded down. If something here is wrong, please tell us.', srcLink: 'Report an error',
    foot: 'This page is part of Mihrab, a free and open-source prayer app:',
  },
  sv: {
    path: '/sv/palestine/', home: '/sv/', source: 'Källa', locale: 'sv-SE',
    title: 'Palestina: en kort historia, och hur du hjälper — Mihrab',
    description: 'Palestinas historia i korthet från 1882 till i dag, med källor: Nakban, ockupationen och Gaza. Och hur du hjälper: UNRWA, UNICEF, Läkare Utan Gränser och Tech for Palestine.',
    skip: 'Hoppa till innehållet', h1: 'En kort historia om Palestina',
    lead: '**Historien är inte ett ögonblick, den är en berättelse.** Den palestinska kampen kan inte förstås genom att isolera en enskild händelse. Den är resultatet av över ett sekel av fördrivning, våld och förtryck.',
    ctaHelp: 'Så hjälper du', ctaHistory: 'Läs historien',
    nowEye: 'Gaza', nowH: 'Vad som händer nu',
    nums: [
      ['Över 74 000', 'palestinier mördade i Gaza sedan oktober 2023 [[moh]]'],
      ['Över 21 000', 'av dem har identifierats som barn [[ocha]]'],
      ['Över 1 800', 'mördade sedan vapenvilan i oktober 2025 [[moh]]'],
      ['Över 75 %', 'av bostäderna i Gaza skadade eller förstörda [[ocha]]'],
    ],
    now: [
      'Det här är ett folkmord. FN:s egen undersökningskommission kom fram till det i september 2025. [[coi]] Och det här är bara de dödsfall som har rapporterats: många ligger fortfarande under rasmassorna.',
    ],
    helpEye: 'Hjälp', helpH: 'Så hjälper du', helpLede: 'Varje knapp går direkt till organisationen. Mihrab tar ingen del av någon gåva och är inte knutet till någon av dem.',
    donate: 'Skänk', read: 'Läs mer',
    orgs: [
      ['UNRWA', 'FN:s organ för Palestinaflyktingar. I Gaza ger de familjer kontanter till det de behöver, driver vårdcentraler och håller skydd rena och försedda med vatten.', 'https://donate.unrwa.org/int/en/gaza', 'donate.unrwa.org'],
      ['UNICEF', 'Nödhjälp och rent vatten, tillfälliga klassrum, stöd till traumatiserade barn och hjälp att återförena barn med sina familjer.', 'https://unicef.se/katastrofinsatser/hjalp-barnen-i-gazakrisen', 'unicef.se'],
      ['Läkare Utan Gränser', 'Driver och stöder sjukhus och kliniker i Gaza. Israel har inte förnyat organisationens registrering och stoppar dess förnödenheter och internationella personal. Dess palestinska personal, över 1 400 personer, fortsätter arbetet. [[msf]]', 'https://lakareutangranser.se/', 'lakareutangranser.se'],
      ['Tech for Palestine', 'Ingen insamling till nödhjälp, utan människor inom teknik som arbetar för Palestina. Sidan har fakta att dela, och sätt att bidra med din kunskap i stället för pengar.', 'https://techforpalestine.org/learn-more', 'techforpalestine.org'],
    ],
    tipsH: 'Innan du skänker', tips: [
      'En liten gåva varje månad gör att hjälparbetarna kan planera framåt.',
      'Skänk på organisationens egen webbplats. Följ inte en insamlingslänk från ett meddelande eller en främling.',
      'Pengar är inte det enda sättet. Dela det du lär dig, skriv till dem som representerar dig, och välj vad du köper.',
    ],
    repo: 'Samma sätt att hjälpa, kort nog att dela, finns på GitHub',
    histEye: '1882 till i dag', histH: 'Ett sekel i korthet',
    timeline: [
      ['1882–', 'Den sionistiska bosättningen i Palestina börjar, ett halvt sekel innan nazisterna kom till makten. Det var ingen vanlig migration. Från 1897 var det en organiserad rörelse med målet att göra landet till sin egen stat, och från 1907 hade den egna väpnade organisationer. [[zion]]'],
      ['1917', 'Brittiska trupper tog kontroll över området från Osmanska riket. Den brittiska ockupationen av Palestina börjar.'],
      ['1917', 'Balfourdeklarationen skapades och judar lovades ett ”nationellt hem” i Palestina av Storbritannien. [[un]] Deklarationen nämner själv landet vid namn, eftersom Palestina var ett land. Det hade sitt eget folk och, även under britterna, sitt eget namn och sin egen valuta. [[mand]] Muslimer, kristna och judar hade levt där sida vid sida i århundraden.'],
      ['1918–1947', 'Storskalig judisk migration under den brittiska ockupationen. Sionismen krävde skapandet av ett judiskt hemland. Den brittiska armén tränade och beväpnade sionistiska förband. [[arm]] Ändå var palestinierna 1945 fortfarande över 1,2 miljoner människor, två tredjedelar av alla i landet. [[pop]]'],
      ['1946–1948', '**Massaker efter massaker.** De sionistiska terroristgrupperna Irgun och Lehi, och Haganah, bombar och mördar: King David Hotel, över 90 döda; [[king]] Balad al-Shaykh; Deir Yassin, över 100; Tantura; Lydda, omkring 250. Forskare har räknat till dussintals fler. [[mass]] När Lehi mördade FN:s egen medlare, svensken Folke Bernadotte, kallade säkerhetsrådet mördarna för ”en kriminell grupp terrorister”, [[r57]] och Israel självt förklarade Lehi som terroristorganisation. [[lehi]]'],
      ['1947', 'FN föreslår att landet delas mellan ockupanten och folket som äger det. Det var ett absurt förslag: sionisterna ägde omkring 7 % av marken och erbjöds 55 % av den. [[part]] Palestinierna vägrade, som vilket folk som helst hade gjort.'],
      ['1948', '**Nakban.** 750 000 palestinier fördrevs i en etnisk rensning. Över 80 % av palestinierna i det som blev Israel fördrevs från sitt land, [[part]] och 78 % av Palestina beslagtogs av sionister. [[nakba]]'],
      ['1967', '300 000 palestinier fördrivna av sexdagarskriget. [[un67]] Israel ockuperar resten av Palestina: Västbanken, östra Jerusalem och Gaza. [[un]]'],
      ['1980', 'Israels annexion av östra Jerusalem.'],
      ['1987–1993', 'Första intifadan.'],
      ['1993', 'Osloavtalet, med mål att uppnå fred inom fem år.'],
      ['1994', 'Ibrahimi-moskémassakern.'],
      ['1995', 'Israeliska bosättningar byggda på palestinsk mark växte i snabb takt.'],
      ['2000–2005', 'Andra intifadan.'],
      ['2007', 'Israel införde en blockad mot Gaza.'],
      ['2008–2009', '23 dagars attack mot Gaza. Israel sköt vit fosfor, som bränner genom hud och kött, över civilbefolkningen och träffade en FN-skola där familjer hade sökt skydd. [[phos]]'],
      ['2012', '8 dagars attack mot Gaza.'],
      ['2014', '50 dagars attack mot Gaza, med över 2 200 mördade palestinier, fler än 550 av dem barn. [[y2014]]'],
      ['2021', '11 dagars attack mot Gaza.'],
      ['2023–', '**Folkmord i Gaza**, med över 74 000 mördade palestinier. [[moh,coi]]'],
    ],
    landH: 'Landet som togs', landLede: 'Hur mycket av Palestina som blev kvar åt palestinierna.',
    land: [['Före 1948', 100, 'Palestina'], ['FN:s förslag 1947', 43, 'Vad FN föreslog att lämna åt palestinierna: omkring 43 %'], ['Efter 1948', 22, 'Västbanken och Gaza: 22 % [[nakba]]'], ['Sedan 1967', 0, 'Allt är under israelisk ockupation [[icjo]]']],
    nakbaEye: '1948', nakbaH: 'Nakban',
    nakbaNums: [['Minst 750 000', 'palestinier tvångsförflyttade [[nakba]]'], ['Över 500', 'byar och städer förstörda [[nakba]]'], ['Cirka 15 000', 'palestinier mördade 1947–1949 [[nakba]]']],
    nakba: [
      'Nakba – ”katastrofen” – syftar på fördrivningen av över 750 000 palestinier och massakern på omkring 15 000 mellan 1947 och 1949, då sionistiska terrorgrupper angrep över 500 byar och städer. [[nakba]] Men Nakban började inte där – den har rötter i brittisk kolonialism och Balfourdeklarationen 1917, då britterna lovade bort ett land de inte ägde.',
      'Europeiska sionister började kolonisera Palestina, beväpnade och tränade av den brittiska armén. [[arm]] Sionistiska grupper som Irgun och Lehi hade redan innan staten Israel utropades genomfört brutala massakrer, som i Deir Yassin. [[mass]] Deras ledare kom senare att leda staten Israel, och deras miliser blev en del av den israeliska armén (IDF).',
      '**Nakban är inte ett avslutat kapitel – den pågår.** Det vi ser i Gaza i dag, där över 74 000 palestinier mördats, är inte ett nytt krig. Det är en fortsättning på samma projekt: en systematisk etnisk rensning. Det är samma ideologi, samma vapen och samma tystnad från omvärlden. Rätten till landet tillhör folket som levt där i generationer – inte en kolonisatörs armé.',
      'Över 5 miljoner Palestinaflyktingar är i dag registrerade hos UNRWA. [[unrwa]] De har aldrig fått återvända.',
    ],
    resEye: 'Rätten', resH: 'Motstånd är en rättighet',
    res: ['Palestina är ockuperat. Det säger FN, och 2024 slog Internationella domstolen fast att ockupationen är olaglig. [[icjo]]', 'Varje folk har rätt att befria sig från ockupation. FN:s generalförsamling har bekräftat att den kampen är legitim ”med alla tillgängliga medel, inklusive väpnad kamp”, och nämnt det palestinska folket. [[r3743]] När palestinier och araber har kämpat mot att deras land tas ifrån dem har det varit motstånd. Samma internationella rätt skyddar alla civila.'],
    boyEye: 'Vad du köper', boyH: 'Att bojkotta, och varför vi gör det',
    boy: ['**Bojkott är ett enkelt men kraftfullt verktyg för förändring.** Genom att vägra stödja företag och stater som tjänar på förtryck skapar vi ekonomiska konsekvenser och politiskt tryck.', 'Strategiska och långsiktiga bojkotter, med brett stöd, kan driva fram lagändringar och policyförändringar. De gör det möjligt för varje individ att bidra till en större rörelse – och tillsammans gör vi skillnad.', 'Företagen nedan, och skälen, är de som den palestinskledda BDS-rörelsen och de andra angivna källorna uppger.'],
    list: [
      ['Coca-Cola', 'fabrik i bosättningen Atarot; ett dotterbolag gör vin av druvor från bosättningar [[coke]]'],
      ['Disney+', 'för hur moderbolaget Disney förhärligar Israel i sina produktioner [[bds]]'],
      ['HP (Hewlett Packard)', 'levererar teknik till Israels regering, militär, fängelser och polis som upprätthåller apartheid [[bds]]'],
      ['Israeliska frukter, grönsaker och vin', 'ofta märkta ”Producerat i Israel”, men kommer från stulen mark [[bds]]'],
      ['McDonald’s', 'dess israeliska franchisetagare donerade mat till IDF [[fast]]'],
      ['Burger King', 'dess israeliska kedja stödde IDF, och företaget teg [[bds,fast]]'],
      ['Pizza Hut', 'dess israeliska kedja hånade hungerstrejkande palestinska fångar och gav mat till IDF [[hut]]'],
      ['Siemens', 'bygger ett energiprojekt kopplat till illegala bosättningar [[bds]]'],
      ['SodaStream', 'tidigare fabrik i en bosättning, nu i Naqab-öknen, som hotar beduiner [[bds]]'],
      ['Wix', 'israeliskt bolag på BDS-rörelsens bojkottlista [[bds]]'],
      ['Zara', 'för sin verksamhet i Israel; BDS-rörelsen har en kampanj mot företaget [[zara]]'],
    ],
    boyEnd: 'Sådana listor ändras. Rörelsens egen sida har den aktuella.', boyLink: 'Se den aktuella listan',
    wantH: 'Vad vi kräver', want: 'Ett omedelbart stopp på Israels ockupation av Palestina. Ett slut på folkmordet i Gaza och på årtionden av brott mot mänskliga rättigheter. En rättvis och varaktig lösning som följer internationell rätt och leder till en livskraftig och oberoende palestinsk stat.',
    srcH: 'Källor', upd: 'Senast granskad', srcNote: 'Siffror som fortsätter att växa är avrundade nedåt. Är något fel här, berätta det gärna för oss.', srcLink: 'Rapportera ett fel',
    foot: 'Sidan är en del av Mihrab, en gratis bönetidsapp med öppen källkod:',
  },
};

/**
 * The other eleven languages: scripts/site/palestine/<code>.json holds the
 * words and nothing else. Links, years, company names and the widths of the
 * land bars are the English page's, so a translation cannot drift from it.
 */
const site = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'strings.json'), 'utf-8'));
/** UNICEF asks in these languages too; every other link is the English one. */
const UNICEF: any = {
  es: 'https://help.unicef.org/es/donate-monthly-for-children-gaza',
  bn: 'https://help.unicef.org/bn/donate-monthly-for-children-gaza',
};
/** The site writes Bengali with its own digits, and everything else with 0–9. */
const digits = (code: string, s: string) => (code === 'bn' ? s.replace(/\d/g, (d: any) => '০১২৩৪৫৬৭৮৯'[d]) : s);
const pair = (code: string, what: string, a: any[], b: string | any[]) => {
  if (a.length !== b.length) throw new Error(`palestine: ${code} has ${b.length} ${what}, English ${a.length}`);
  return a.map((x, i) => [x, b[i]]);
};
for (const [code, l] of Object.entries<any>(site)) {
  if (words[code]) continue;
  const en = words.en;
  const w = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'palestine', `${code}.json`), 'utf-8'));
  const { fruit, ...rest } = w;
  words[code] = {
    ...rest,
    path: `${l.path}palestine/`,
    home: l.path,
    locale: code === 'bn' ? 'bn' : `${code}-u-ca-gregory-nu-latn`,
    skip: l.labels.skip,
    review: 'native',
    nakbaEye: digits(code, en.nakbaEye),
    orgs: pair(code, 'orgs', en.orgs, w.orgs).map(([e, [name, what]], i) => [name, what, (i === 1 && UNICEF[code]) || e[2], e[3]]),
    timeline: pair(code, 'timeline', en.timeline, w.timeline).map(([e, what]) => [digits(code, e[0]), what]),
    land: pair(code, 'land', en.land, w.land).map(([e, [when, what]]) => [when, e[1], what]),
    list: pair(code, 'list', en.list, w.list).map(([e, why], i) => [i === FRUIT ? fruit : e[0], why]),
  };
}
const LANGS: any = Object.fromEntries(Object.entries<any>(site).map(([code, l]) => [code, { ...l, path: words[code].path }]));
const PATHS = Object.fromEntries(Object.keys(site).map(code => [code, words[code].path]));

function page(code: string, { ORIGIN, CSS_V, picker, hreflang }: { ORIGIN: string; CSS_V: string; picker: (langs: { [s: string]: unknown; } | ArrayLike<unknown>, current: string) => string; hreflang: (langs: { [s: string]: unknown; } | ArrayLike<unknown>, fallback?: string) => string; }) {
  const t = words[code];
  const base = code === 'en' ? '../' : '../../';
  /** **x** is bold, and [[key]] the number of its source. */
  const r = (s: any) =>
    esc(s)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\s*\[\[([\w,]+)\]\]/g, (_, keys: string) =>
        `<sup class="ref">${keys.split(',').map((k) => {
          if (!NUM[k]) throw new Error(`palestine: no source "${k}"`);
          return `<a href="#s${NUM[k]}" aria-label="${t.source} ${NUM[k]}">${NUM[k]}</a>`;
        }).join(' ')}</sup>`);
  const p = (list: { map: (arg0: (s: any) => any) => { (): any; new(): any; join: { (arg0: string): any[]; new(): any; }; }; }) => list.map((s) => `    <p>${r(s)}</p>`).join('\n');
  const nums = (list: [any, any][], cls = '') => `    <dl class="pal-nums${cls}">\n${list.map(([n, s]) => `      <div><dt>${esc(n)}</dt><dd>${r(s)}</dd></div>`).join('\n')}\n    </dl>`;
  const head = (eye: any, h: any, id: string) => `    <p class="eyebrow">${esc(eye)}</p>\n    <h2 id="${id}-h">${esc(h)}</h2>`;
  // Hindi's comma comes and goes with the Node that builds the page: see
  // `steady` in scripts/copy/figures.mjs.
  const written = new Intl.DateTimeFormat(t.locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${UPDATED}T12:00:00Z`)).replace(/\.$/, '');
  const date = code === 'hi' ? written.replace(/,/g, '') : written;
  const stop = { zh: '。', hi: '।', bn: '।', ur: '۔' }[code] ?? '.';
  const upd = t.review ? `${t.upd}${code === 'zh' ? '：' : code === 'fr' ? '\u00a0: ' : ': '}` : `${t.upd} `;
  return `<!DOCTYPE html>
<html lang="${code}"${LANGS[code].dir === 'rtl' ? ' dir="rtl"' : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(t.title)}</title>
<meta name="description" content="${attr(t.description)}">
<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="#101010">
<link rel="canonical" href="${ORIGIN}${t.path}">
${hreflang(LANGS, PATHS.en)}
<link rel="icon" href="${base}assets/img/icon.png" type="image/png">
<link rel="apple-touch-icon" href="${base}assets/img/icon.png">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Mihrab">
<meta property="og:title" content="${attr(t.title)}">
<meta property="og:description" content="${attr(t.description)}">
<meta property="og:url" content="${ORIGIN}${t.path}">
<meta property="og:locale" content="${code}">
<meta name="twitter:card" content="summary">
<link rel="stylesheet" href="${base}assets/site.css${CSS_V}">
</head>
<body class="pal">
<a class="skip" href="#main">${esc(t.skip)}</a>

<header class="pal-hero">
  <div class="wrap">
    <nav class="pal-bar">
      <a class="pal-home" href="${t.home}"><img src="${base}assets/img/icon.png" width="32" height="32" alt=""><span>Mihrab</span></a>
${picker(LANGS, code)}
    </nav>
    <h1>${esc(t.h1)}</h1>
    <p class="pal-lead">${r(t.lead)}</p>
    <p class="pal-cta"><a class="pal-btn" href="#help">${esc(t.ctaHelp)}</a> <a class="pal-btn quiet" href="#history">${esc(t.ctaHistory)}</a></p>
  </div>
</header>

<main id="main"${t.review ? ` data-review="${t.review}"` : ''}>
<section id="now" aria-labelledby="now-h">
  <div class="wrap">
${head(t.nowEye, t.nowH, 'now')}
${nums(t.nums)}
${p(t.now)}
  </div>
</section>

<section id="help" aria-labelledby="help-h">
  <div class="wrap">
${head(t.helpEye, t.helpH, 'help')}
    <p class="lede">${r(t.helpLede)}</p>
    <ul class="pal-orgs">
${t.orgs.map(([name, what, url, host]: any, i: number) => {
    const act = i === 3 ? t.read : t.donate;
    return `      <li>
        <h3>${esc(name)}</h3>
        <p>${r(what)}</p>
        <a class="pal-btn" href="${url}" aria-label="${attr(`${act}: ${name}`)}">${esc(act)}</a>
        <span class="pal-host">${host}</span>
      </li>`;
  }).join('\n')}
    </ul>
    <h3>${esc(t.tipsH)}</h3>
    <ul class="pal-tips">
${t.tips.map((s: any) => `      <li>${r(s)}</li>`).join('\n')}
    </ul>
    <p><a href="${REPO}">${esc(t.repo)}</a></p>
  </div>
</section>

<section id="history" aria-labelledby="history-h">
  <div class="wrap">
${head(t.histEye, t.histH, 'history')}
    <ol class="pal-line">
${t.timeline.map(([y, s]: any) => `      <li><b>${esc(y)}</b><p>${r(s)}</p></li>`).join('\n')}
    </ol>
    <h3>${esc(t.landH)}</h3>
    <p class="lede">${r(t.landLede)}</p>
    <dl class="pal-land">
${t.land.map(([when, share, s]: any) => `      <div><dt>${esc(when)}</dt><dd><span class="bar" aria-hidden="true"><i style="width:${share}%"></i></span>${r(s)}</dd></div>`).join('\n')}
    </dl>
  </div>
</section>

<section id="nakba" aria-labelledby="nakba-h">
  <div class="wrap">
${head(t.nakbaEye, t.nakbaH, 'nakba')}
${nums(t.nakbaNums, ' three')}
${p(t.nakba)}
  </div>
</section>

<section id="resistance" aria-labelledby="resistance-h">
  <div class="wrap">
${head(t.resEye, t.resH, 'resistance')}
${p(t.res)}
  </div>
</section>

<section id="boycott" aria-labelledby="boycott-h">
  <div class="wrap">
${head(t.boyEye, t.boyH, 'boycott')}
${p(t.boy)}
    <ul class="pal-list">
${t.list.map(([who, why]: any) => `      <li><b>${esc(who)}</b> ${r(why)}</li>`).join('\n')}
    </ul>
    <p>${esc(t.boyEnd)} <a href="${SOURCES[NUM.bds - 1][1]}">${esc(t.boyLink)}</a></p>
  </div>
</section>

<section id="demand" aria-labelledby="demand-h">
  <div class="wrap">
    <h2 id="demand-h">${esc(t.wantH)}</h2>
    <p class="pal-want">${r(t.want)}</p>
    <p class="pal-cta"><a class="pal-btn" href="#help">${esc(t.ctaHelp)}</a></p>
  </div>
</section>
</main>

<footer class="pal-foot">
  <div class="wrap">
    <h2>${esc(t.srcH)}</h2>
    <ol>
${SOURCES.map(([, url, s]: any, i) => `      <li id="s${i + 1}"><a href="${url}">${esc(s[code] ?? s.en)}</a></li>`).join('\n')}
    </ol>
    <p>${esc(upd)}${date}${stop} ${esc(t.srcNote)} <a href="https://github.com/MihrabHQ/Mihrab/issues">${esc(t.srcLink)}</a></p>
    <p>${esc(t.foot)} <a href="${t.home}">mihrab.elghamri.se</a></p>
  </div>
</footer>
</body>
</html>
`;
}

export { page, PATHS, SOURCES, words, REPO, UPDATED };
