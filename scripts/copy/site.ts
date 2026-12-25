/**
 * The website's generated parts: every figure (`<!--fig:KEY-->…<!--/fig-->`),
 * the accuracy table, and the FAQ's JSON-LD — all written into the static
 * HTML at build time (scripts/build-site.ts). The site ships no JavaScript;
 * nothing here runs in a browser.
 *
 * The figures come from data/methods/certification.json, mihrab-methods'
 * record (scripts/copy/sync-certification.ts copies it in, with figures.mjs). A figure the
 * record lacks fails the build.
 */
import fs from 'fs';
import path from 'path';
import { AUTHORITY_NAMES, AUTHORITY_ORDER, figures, fillBlock, fillFigures, int, longDate, namedFigures, span } from './figures.mjs';

const CERT = path.join(import.meta.dirname, '..', '..', 'data', 'methods', 'certification.json');

function certification() {
  return JSON.parse(fs.readFileSync(CERT, 'utf-8'));
}

const esc = (s: string) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Words for the table, by language: the authorities and the column heads. */
const TABLE_WORDS: any = {
  en: {
    head: ['Matches the published timetable of', 'Places', 'Times checked', 'Off the printed minute', 'Checked over'],
    caption: 'Every time each method has been checked against',
    total: 'Total',
    checked: 'Last checked',
    names: {
      sweden: ['Sweden', 'Islamiska Förbundet’s tables'],
      diyanet: ['Diyanet', 'Diyanet’s tables, Türkiye and worldwide'],
      'diyanet-sweden': ['', 'Diyanet’s tables for Sweden'],
      morocco: ['Morocco', 'the Ministry of Habous and Islamic Affairs'],
      algeria: ['Algeria', 'the Ministry of Religious Affairs and Wakfs'],
      indonesia: ['Indonesia', 'Kemenag'],
      turkiyetakvimi: ['Türkiye Takvimi', 'Türkiye Takvimi (namazvakti.com)'],
      kazakhstan: ['Kazakhstan', 'the Spiritual Administration of Muslims of Kazakhstan'],
      egypt: ['Egypt', 'the Egyptian General Authority of Survey'],
      brunei: ['Brunei', 'the Ministry of Religious Affairs'],
      qatar: ['Qatar', 'Qatar Calendar House'],
      kuwait: ['Kuwait', 'the Ministry of Awqaf and Islamic Affairs'],
      jordan: ['Jordan', 'the Ministry of Awqaf, Islamic Affairs and Holy Places'],
      tatarstan: ['Tatarstan', 'the Spiritual Administration of Muslims of Tatarstan'],
      cdum: ['Russia', 'the Central Spiritual Administration of Muslims of Russia'],
      albania: ['Albania', 'the Muslim Community of Albania'],
      bulgaria: ['Bulgaria', 'the Grand Mufti’s Office'],
      banuri: ['Pakistan', 'Jamia Uloom-ul-Islamia, Banuri Town'],
      uae: ['United Arab Emirates', 'the General Authority of Islamic Affairs, Endowments and Zakat'],
      tehran: ['Iran', 'the Institute of Geophysics, University of Tehran'],
      wifaq: ['United Kingdom', 'Wifaqul Ulama (Britain)'],
      tunisia: ['Tunisia', 'the Institut National de la Météorologie'],
      saudi: ['Saudi Arabia', 'the Umm al-Qura calendar'],
      norway: ['Norway', 'Islamsk Råd Norge'],
      maldives: ['Maldives', 'the Ministry of Islamic Affairs'],
      srilanka: ['Sri Lanka', 'the All Ceylon Jamiyyathul Ulama'],
      iggo: ['Austria', 'IGGÖ (Diyanet’s tables)'],
      mjc: ['South Africa', 'the Muslim Judicial Council'],
      oman: ['Oman', 'the Ministry of Endowments and Religious Affairs'],
    },
  },
  sv: {
    head: ['Stämmer med den publicerade tidtabellen från', 'Orter', 'Kontrollerade tider', 'Fel på den tryckta minuten', 'Kontrollerat'],
    caption: 'Varje tid som varje metod har kontrollerats mot',
    total: 'Totalt',
    checked: 'Senast kontrollerat',
    names: {
      sweden: ['Sverige', 'Islamiska Förbundets tidtabeller'],
      diyanet: ['Diyanet', 'Diyanets tidtabeller, Turkiet och världen'],
      'diyanet-sweden': ['', 'Diyanets tidtabeller för Sverige'],
      morocco: ['Marocko', 'Ministeriet för habous och islamiska frågor'],
      algeria: ['Algeriet', 'Ministeriet för religiösa frågor och wakf'],
      indonesia: ['Indonesien', 'Kemenag'],
      turkiyetakvimi: ['Türkiye Takvimi', 'Türkiye Takvimi (namazvakti.com)'],
      kazakhstan: ['Kazakstan', 'Kazakstans muslimers andliga styrelse'],
      egypt: ['Egypten', 'Egyptens lantmäterimyndighet'],
      brunei: ['Brunei', 'Ministeriet för religiösa frågor'],
      qatar: ['Qatar', 'Qatars kalenderhus'],
      kuwait: ['Kuwait', 'Ministeriet för awqaf och islamiska frågor'],
      jordan: ['Jordanien', 'Ministeriet för awqaf, islamiska frågor och heliga platser'],
      tatarstan: ['Tatarstan', 'Tatarstans muslimers andliga styrelse'],
      cdum: ['Ryssland', 'Rysslands muslimers centrala andliga styrelse'],
      albania: ['Albanien', 'Albaniens muslimska samfund'],
      bulgaria: ['Bulgarien', 'Stormuftins kansli'],
      banuri: ['Pakistan', 'Jamia Uloom-ul-Islamia, Banuri Town'],
      uae: ['Förenade Arabemiraten', 'Allmänna myndigheten för islamiska frågor, stiftelser och zakat'],
      tehran: ['Iran', 'Geofysiska institutet vid Teherans universitet'],
      wifaq: ['Storbritannien', 'Wifaqul Ulama (Britain)'],
      tunisia: ['Tunisien', 'Institut National de la Météorologie'],
      saudi: ['Saudiarabien', 'Umm al-Qura-kalendern'],
      norway: ['Norge', 'Islamsk Råd Norge'],
      maldives: ['Maldiverna', 'ministeriet för islamiska frågor'],
      srilanka: ['Sri Lanka', 'All Ceylon Jamiyyathul Ulama'],
      iggo: ['Österrike', 'IGGÖ (Diyanets tabeller)'],
      mjc: ['Sydafrika', 'Muslim Judicial Council'],
      oman: ['Oman', 'ministeriet för religiösa stiftelser och religiösa frågor'],
    },
  },
};

/**
 * The table's words in the eleven generated languages: with the rest of
 * each page's strings (scripts/site/strings.json, `accuracy.table`), so a
 * translator finds a page's words in one place. A page whose language has
 * none falls back to English — which names an authority the translated
 * pages must not (the Swedish answer stays on the Swedish page), so every
 * page that carries the table has its own.
 */
function siteTableWords(lang: string) {
  const file = path.join(import.meta.dirname, '..', 'site', 'strings.json');
  const t = JSON.parse(fs.readFileSync(file, 'utf-8'))[lang];
  return (t && t.accuracy && t.accuracy.table) || null;
}

/** The accuracy table, in a language the table has words for. */
function accuracyTable(cert: { [x: string]: any; }, lang = 'en') {
  const w = TABLE_WORDS[lang] ?? siteTableWords(lang) ?? TABLE_WORDS.en;
  const { by, total }: any = figures(cert);
  const rows: string[] = [];
  for (const id of AUTHORITY_ORDER) {
    const a = by[id];
    a.checks.forEach((c: any, i: number) => {
      // Diyanet's second check is its own places in Sweden (Islamiska Förbundet's timetable is Sweden's row).
      const key = id === 'diyanet' && i === 1 ? 'diyanet-sweden' : id;
      // A method the page has no words for yet is named as the library names it,
      // so a new method never stops the figures from being renewed.
      const [name, tables]: any = w.names[key] ?? [AUTHORITY_NAMES[id].short, AUTHORITY_NAMES[id].authority];
      rows.push(
        `          <tr${i > 0 ? ' class="cont"' : ''}><th scope="row">${esc(i === 0 ? name : '')}</th><td>${esc(tables)}</td><td>${int(c.places, lang)}</td><td>${int(c.times, lang)}</td><td><strong>${int(c.off, lang)}</strong></td><td>${esc(span(c.from, c.to, lang))}</td></tr>`,
      );
    });
  }
  return `      <div class="table-scroll">
        <table class="accuracy">
          <caption>${esc(w.caption)}</caption>
          <thead><tr><th scope="col"></th>${w.head.map((h: any) => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead>
          <tbody>
${rows.join('\n')}
          </tbody>
          <tfoot><tr><th scope="row">${esc(w.total)}</th><td>${esc(w.checked)} ${esc(longDate(total.checkedAt, lang))}</td><td></td><td>${int(total.times, lang)}</td><td><strong>${int(total.off, lang)}</strong></td><td></td></tr></tfoot>
        </table>
      </div>`;
}

/** Plain text of an HTML fragment: tags and figure comments gone, entities read. */
function plain(html: string) {
  return html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * The FAQ's JSON-LD, read off the visible FAQ — so the answers a search
 * engine is given are, word for word, the answers on the page, figures
 * included.
 */
function faqLd(page: string, lang: any) {
  const sec = /<section class="faq"[^>]*>([\s\S]*?)<\/section>/.exec(page);
  if (!sec) throw new Error(`${lang}: no FAQ section`);
  const items = [];
  for (const card of sec[1].matchAll(/<article class="card[^"]*">([\s\S]*?)<\/article>/g)) {
    const q = /<h3>([\s\S]*?)<\/h3>/.exec(card[1]);
    const ps = [...card[1].matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)].map(m => plain(m[1]));
    if (q && ps.length) items.push({ '@type': 'Question', name: plain(q[1]), acceptedAnswer: { '@type': 'Answer', text: ps.join(' ') } });
  }
  const ld = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: items };
  return `<script type="application/ld+json">\n${JSON.stringify(ld, null, 2)}\n</script>`;
}

/**
 * Fill a page: figures in the page's language, the accuracy table where it
 * has one, and the FAQ's JSON-LD where it has those markers.
 */
function fillPage(text: string, lang: string | undefined, cert = certification()) {
  let out = fillFigures(text, namedFigures(cert, lang), `docs page (${lang})`);
  if (out.includes('<!-- accuracy-table:start -->')) out = fillBlock(out, 'accuracy-table', accuracyTable(cert, lang), lang);
  if (out.includes('<!-- faq-ld:start -->')) out = fillBlock(out, 'faq-ld', faqLd(out, lang), lang);
  return out;
}

/** `{fig:KEY}` in a strings.json text → the token the page fill writes the figure into. */
function figTokens(s: string) {
  return String(s).replace(/\{fig:([\w.]+)\}/g, '<!--fig:$1-->…<!--/fig-->');
}

export { certification, accuracyTable, faqLd, fillPage, figTokens, plain, esc };
