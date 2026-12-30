/**
 * The card editor (docs/daily-cards-plan.md §4.2, §4.4, §12.6 step 7).
 *
 * One card, previewed at the largest size the screen allows, and the
 * controls that change it: format, background (Mihrab's own first), text
 * tone, dim, blur, and the translation and tafsir toggles. Everything the
 * card shows goes through the same pieces the export will use: the text
 * from `cardText`, the credits from `credits`, the fitting from
 * `useCardFit`, the tone from §5's `chooseTone`.
 *
 * ── LAYOUT ────────────────────────────────────────────────────────────
 *
 * Narrow: the card on top, the controls below. Wide or landscape: the card
 * on the start side at the largest size that fits, the controls in a panel
 * on the end side (§4.7: the editor follows the app's direction; the card
 * follows its content). The editor measures the page it is given
 * (`onLayout`), not the window: the navigator already pads pushed pages
 * clear of the iPhone Duo's vertical bar and off a half-open foldable's
 * crease (`RootNavigator`'s `screenLayout`, AGENTS.md §8), and the window
 * is wider than the page by exactly that much. Until the first layout the
 * window's size stands in, which is the page's on every other device.
 *
 * ── WHAT IS REMEMBERED ────────────────────────────────────────────────
 *
 * The style, format, tone, dim, blur, toggles and the picture last chosen,
 * in `QuranPrefs.cardEditor` (read through `coerceCardChoices`): the same
 * for every way in. The first card opens on one of Mihrab's own pictures.
 *
 * Paper and Soft Glass (step 8), the photo library (Phase B, once
 * reviewed) and export (step 9) come next; the controls for them are not
 * shown until they exist.
 */
import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Image, Platform, Pressable, ScrollView, Share, StyleSheet, Switch, Text, View } from 'react-native';
import { HeaderHeightContext } from '@react-navigation/elements';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';

import { Slider } from '../../components/Slider';
import { useAppPalette } from '../../hooks/useAppPalette';
import { solidColor } from '../../theme/appPalette';
import { useLayoutRtl } from '../../i18n/useLayoutRtl';
import type { RootStackParamList } from '../../navigation/types';
import { setQuranPrefs, useQuranState } from '../../quran/quranState';
import { resolveRiwayah } from '../../quran/riwayat';
import { findTafsirEdition, resolveTafsirEdition, tafsirEditionsForLocale } from '../../quran/tafsir';
import { useActiveEdition } from '../../quran/useActiveEdition';
import { QURAN_TRANSLATIONS } from '../../quran/translations';
import { useResponsive } from '../../responsive/breakpoints';
import { BLUR_MAX, CARD_FORMATS, DIM_MAX, type CardFormat } from '../constants';
import { firstBackground, GENERATED_BACKGROUNDS, type GeneratedBackground } from '../generated';
import { recommendedCategories, BACKGROUND_CATEGORIES, type BackgroundCategory } from '../pairing';
import { coerceCardChoices, type CardChoices, type CardStyle, type CardSubject } from '../types';
import { composeCard, loadCardBase, type CardBase } from './cardContent';
import DAILY_LIST from '../../quran/daily-list.json';
import type { DailyAyahPick } from '../../quran/dailyAyah';
import { cardUnitFor, offeredTafsirEditions } from '../entry';
import { CardView, type CardContent } from './CardView';
import { GeneratedBackgroundView } from './GeneratedBackgroundView';
import { CardExportStage, ScaledCard, canSaveToGallery, exportLayout, type ExportJob } from './CardExport';
import { sharedText } from './cardText';
import { useCardTone } from './useCardTone';
import { computeSeasonalTreatment } from '../../seasonal/treatments';
import { CardVideoStage, canSaveVideoToGallery, type VideoDone, type VideoJob, type VideoStep } from '../video/CardVideoStage';
import { defaultVideoReciter, prepareVideo, videoReciters } from '../video/prepareVideo';
import { useKeepAwake } from '../../quran/keepAwakeLock';
import { highlightFor } from '../video/highlight';
import { MAX_AYAT } from '../video/timeline';
import { pagesOf, useCardFit } from './useCardFit';
import { useHadithLanguage } from '../../hadith/hadithLang';
import { readyPackKeys, usePacksReadyKey } from '../../hadith/packs';
import { LAST_RESORT_EDITION, ayahCardLanguages, cardLanguage, cardLanguageName, cardTranslationEdition, hadithCardLanguage, hadithCardLanguages, hadithCardLanguagesOffered } from './cardLanguage';
import { HADITH_LANGUAGES, WHOLE_PACK, hencPackKey } from '../../hadith/catalog';
import { ensurePacks } from '../../hadith/hadithDownloads';
import { shapeFor, smallerType, splitPoint } from './shapes';
import type { FitResult } from './fit';
import { ConfirmModal } from '../../components/ConfirmModal';
import { CloudDownloadIcon } from '../../theme/icons';
import { formatBytes } from '../../quran/downloadsUi';
import { PHOTOS, findPhoto, isBundled, OPENING_PICTURES, isFramed, photoBackground, photoThumb, photosIn, toCardBackground, type AnyBackground, type PhotoItem } from '../photoBackgrounds';
import { backgroundStore } from '../backgroundStoreDevice';
import { tierFiles } from '../backgroundStore';
import { startBackgroundTier, useBackgroundRun } from '../BackgroundDownloadsSection';
import type { TextKey } from '../../i18n/textKey';
import { sure } from '../../utils/sure';

/** Windows and Linux have nothing that makes a video (§8): the switch stood there and always failed. */
const VIDEO_CARDS = Platform.OS !== 'web';

type Props = NativeStackScreenProps<RootStackParamList, 'CardEditor'>;

const FORMATS: CardFormat[] = ['9:16', '4:5', '1:1', '16:9'];
/** `dailyCard.catNature`: a kind of background's name. */
const categoryKey = (c: BackgroundCategory) => `dailyCard.cat${(c.charAt(0).toUpperCase() + c.slice(1)) as Capitalize<BackgroundCategory>}` as const;

const STYLES: [CardStyle, TextKey][] = [
  ['atmospheric', 'dailyCard.styleAtmospheric'],
  ['paper', 'dailyCard.stylePaper'],
  ['glass', 'dailyCard.styleGlass'],
];

/** The unreadable parts of the tone track, as [from, to] stretches, from the readable tones (steps of 1/50). */
export function unreadableStretches(readable: readonly number[]): [number, number][] {
  const out: [number, number][] = [];
  const ok = new Set(readable.map(t => Math.round(t * 50)));
  let start = -1;
  for (let i = 0; i <= 51; i++) {
    const bad = i <= 50 && !ok.has(i);
    if (bad && start < 0) start = i;
    if (!bad && start >= 0) {
      out.push([Math.max(0, (start - 0.5) / 50), Math.min(1, (i - 0.5) / 50)]);
      start = -1;
    }
  }
  return out;
}

/** The nearest readable tone to `t`, or `t` where none reads (§5 rule 4 then decides). */
export function nearestReadable(t: number, readable: readonly number[]): number {
  if (!readable.length) return t;
  return readable.reduce((a, b) => (Math.abs(b - t) < Math.abs(a - t) ? b : a));
}

/**
 * The rows of the background picker: Mihrab's own pictures (`standard`, the
 * ones that ship in the app), everything, then each kind of scene.
 */
export type PickerCategory = BackgroundCategory | 'standard' | 'all';
export function isPickerCategory(v: unknown): v is PickerCategory {
  return v === 'standard' || v === 'all' || (BACKGROUND_CATEGORIES as readonly unknown[]).includes(v);
}

/** The same list with the chosen item moved to the front; the rest keep their order. Pure. */
export function chosenFirst<T>(items: readonly T[], chosen: (item: T) => boolean): T[] {
  return [...items.filter(chosen), ...items.filter(i => !chosen(i))];
}

/**
 * The size of one style's thumbnail: 132 tall, or less where three of them
 * beside each other would not fit the panel. A wide card's ran past its
 * edge, and the last style could not be reached.
 */
export function styleThumb(layout: { w: number; h: number }, panelWidth: number): { w: number; h: number } {
  // The panel's padding, the two gaps, and each frame's border.
  const widest = (panelWidth - 2 * 16 - 2 * 12) / 3 - 2 * 2;
  const w = Math.min((132 * layout.w) / layout.h, widest);
  return { w: Math.floor(w), h: Math.round((w * layout.h) / layout.w) };
}

/** True for a picture that is Mihrab's own: drawn in code, or shipped in the app. */
export function ownPicture(id: string): boolean {
  const photo = findPhoto(id);
  return photo ? isBundled(photo) : GENERATED_BACKGROUNDS.some(b => b.id === id);
}

/** The same list with what is on the phone before what is not; each part keeps its order. Pure. */
export function hereFirst<T>(items: readonly T[], here: (item: T) => boolean): T[] {
  return [...items.filter(here), ...items.filter(i => !here(i))];
}

/** The remembered choices, whichever way in opened the editor, and how to change them. */
function useChoices(): [CardChoices, (p: Partial<CardChoices>) => void] {
  const state = useQuranState();
  const saved = useMemo(() => coerceCardChoices(state.prefs.cardEditor), [state.prefs.cardEditor]);
  return [saved, (p: Partial<CardChoices>) => setQuranPrefs({ cardEditor: { ...saved, ...p } })];
}

export function CardEditorScreen({ route }: Props) {
  const asked: CardSubject = route.params.subject;
  const { t, i18n } = useTranslation();
  const { palette } = useAppPalette();
  const rtl = useLayoutRtl();
  const [page0, setPage0] = useState<{ w: number; h: number } | null>(null);
  const screen = useResponsive();
  // The title bar is see-through on iOS and the Mac and lies over the page.
  // Narrow, the page is one scroll view, which starts below it by itself;
  // beside the card the panel does not, and its first row (Still, Video) was
  // under the bar, where no click reached it.
  const headerHeight = useContext(HeaderHeightContext);
  const headerRoom = Platform.OS === 'ios' ? headerHeight ?? 0 : 0;
  const quran = useQuranState();
  const editionId = useActiveEdition();
  const [choices, setChoices] = useChoices();
  const appLang = i18n.language;
  // A hadith is read in the hadith language (Settings → Hadith), which can
  // differ from the app's: the packs on the phone are in that one. Asked in
  // the app's language instead, a phone set to English with its hadith in
  // Arabic found no text and drew an empty card (2026-12-16).
  const hadithLang = useHadithLanguage();
  // Read again once the hadith packs are registered: opened from a link or a
  // notification as the app starts, the editor asked before they were and
  // said the hadith was not on the phone (2026-12-16).
  const packsHere = usePacksReadyKey();
  // The language of the words under the Arabic is the reader's to choose,
  // among those with something in them (cardLanguage.ts).
  // A hadith's languages: those on the phone first, then the rest of the
  // shelf, each fetched when it is chosen (cardLanguage.ts).
  const hadithLangsHere = useMemo(
    () => hadithCardLanguages(readyPackKeys()),
    // packsHere: the packs on the phone are the hadith languages there are.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [packsHere],
  );
  const offeredLangs = useMemo(
    () =>
      asked.kind === 'hadith'
        ? hadithCardLanguagesOffered(hadithLangsHere, HADITH_LANGUAGES.map(l => l.code))
        : ayahCardLanguages(),
    [asked.kind, hadithLangsHere],
  );
  const lang =
    asked.kind === 'hadith'
      ? hadithCardLanguage(choices.hadithLanguage, hadithLang, hadithLangsHere, offeredLangs)
      : cardLanguage(
          choices.language,
          // Unchosen, an ayah card is in the language of the reader's own
          // translation, which need not be the app's: a card made on a phone set
          // to English by somebody who reads the Qur'an in Turkish was in Turkish
          // before there was a choice, and still is.
          QURAN_TRANSLATIONS.find(e => e.id === editionId)?.locale ?? appLang,
          offeredLangs,
        );
  // The chosen hadith language is not on the phone: said under the row,
  // with the way to fetch it. Never fetched without being asked for.
  const hadithLangMissing = asked.kind === 'hadith' && !hadithLangsHere.includes(lang);
  const [langFetch, setLangFetch] = useState<{ lang: string; state: 'busy' | 'failed' } | null>(null);
  const fetchHadithLang = useCallback(() => {
    const wanted = lang;
    setLangFetch({ lang: wanted, state: 'busy' });
    void ensurePacks([hencPackKey(WHOLE_PACK, wanted)])
      .then(ok => setLangFetch(ok ? null : { lang: wanted, state: 'failed' }))
      .catch(() => setLangFetch({ lang: wanted, state: 'failed' }));
  }, [lang]);
  // Editions found to have no text on this phone (not downloaded): the card
  // moves to the next one, and to English at the last, and is never blank.
  const [noTextIn, setNoTextIn] = useState<ReadonlySet<string>>(() => new Set());
  const readersEdition = editionId;
  const cardEdition = asked.kind === 'ayah' ? cardTranslationEdition(lang, readersEdition, noTextIn) : readersEdition;

  // ── What the card says ──────────────────────────────────────────────
  const riwayah = resolveRiwayah(quran.prefs.riwayah);
  // The day's pick behind a daily card: its tafsir editions are offered only
  // where their commentary's ayat make a unit within the cap (§1.1, D1), and
  // the card shows the ayat the chosen edition explains together.
  const pick = useMemo(
    () => (asked.kind === 'ayah' && asked.daily?.anchor ? (DAILY_LIST.picks as unknown as DailyAyahPick[]).find(p => p.s === asked.surah && p.a === asked.daily!.anchor) : undefined),
    [asked],
  );
  const tafsirEdition = useMemo(() => {
    const chosen = (choices.tafsirEdition ? findTafsirEdition(choices.tafsirEdition) : undefined) ?? resolveTafsirEdition(quran.prefs.tafsirEditionId, lang);
    if (offeredTafsirEditions(pick, [chosen]).length) return chosen;
    return offeredTafsirEditions(pick, tafsirEditionsForLocale(lang))[0] ?? chosen;
  }, [choices.tafsirEdition, lang, pick, quran.prefs.tafsirEditionId]);
  // A video has no tafsir (D11), and its preview shows what the video will.
  const tafsirOn = choices.tafsir && !(VIDEO_CARDS && asked.kind === 'ayah' && choices.mode === 'video');
  // What the card shows: the ayat asked for, or, with the tafsir on, the
  // union with the group its edition explains together, in the reader's numbers.
  const subject: CardSubject = useMemo(
    () => cardUnitFor(asked, pick, { tafsirOn, editionId: tafsirEdition.id, riwayah }),
    [asked, tafsirOn, pick, riwayah, tafsirEdition.id],
  );
  const [base, setBase] = useState<CardBase | null>(null);
  /** The text could not be had: for a hadith, its pack is not on the phone. */
  const [noText, setNoText] = useState(false);

  useEffect(() => {
    let live = true;
    void loadCardBase(subject, { riwayah, translationId: cardEdition, tafsir: tafsirEdition, language: lang })
      .then(b => {
        if (!live) return;
        if (b && subject.kind === 'ayah' && b.translationMissing === 'none' && cardEdition !== LAST_RESORT_EDITION) {
          setNoTextIn(prev => new Set(prev).add(cardEdition));
          return;
        }
        if (b) setBase(b);
        setNoText(!b);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [subject, riwayah, cardEdition, tafsirEdition, lang, packsHere]);

  const content: CardContent | null = useMemo(
    () =>
      base
        ? composeCard(subject, base, { translation: choices.translation, tafsir: tafsirOn, translationId: cardEdition, tafsirEdition, language: lang })
        : null,
    [base, tafsirOn, choices.translation, cardEdition, lang, subject, tafsirEdition],
  );

  // ── The format and the preview's size ───────────────────────────────
  const wanted: CardFormat = choices.format === 'auto' ? (screen.isWide && screen.isLandscape ? '16:9' : '9:16') : choices.format;
  // The shapes this card's text was found too long for (shapes.ts): kept
  // for this text only, and never saved — the next card asks again.
  const textKey = useMemo(() => (content ? JSON.stringify([content.arabic, content.translation, content.tafsir]) : ''), [content]);
  const [tooLongIn, setTooLongIn] = useState<{ key: string; formats: CardFormat[] }>({ key: '', formats: [] });
  const tooLongNow = tooLongIn.key === textKey ? tooLongIn.formats : [];
  const { format, noShapeFits } = shapeFor(wanted, tooLongNow);
  const fmt = CARD_FORMATS[format];
  const wide = screen.isWide || screen.isLandscape;
  // The page's own size, as laid out (see LAYOUT above).
  const pageW = page0?.w ?? screen.width;
  const pageH = (page0?.h ?? screen.height) - (screen.isWide || screen.isLandscape ? headerRoom : 0);
  const panelWidth = wide ? Math.min(380, pageW * 0.4) : pageW;
  const boxW = (wide ? pageW - panelWidth : pageW) - 32;
  const boxH = wide ? pageH - 120 : pageH * 0.55;
  const scale = Math.min(boxW / fmt.w, boxH / fmt.h);
  const cardW = Math.max(1, Math.floor(fmt.w * scale));
  const cardH = Math.max(1, Math.floor(fmt.h * scale));

  // ── Background ──────────────────────────────────────────────────────
  const recommended = useMemo(
    () => recommendedCategories(subject.daily?.area, subject.daily?.scene),
    [subject.daily?.area, subject.daily?.scene],
  );
  // THE FIRST CARD IS ONE OF MIHRAB'S OWN PICTURES, from every way in. Most
  // people share what they are first shown, and these are the app's to
  // give: no licence but its own, in the app already, and drawn once
  // upright and once wide with the quiet part where the words go. One that
  // suits the day's area where there is one, and otherwise the same picture
  // for the same ayah or hadith each time, so a card made twice is the
  // same card.
  const opening = useMemo(() => {
    const quiet = PHOTOS.filter(p => isBundled(p) && OPENING_PICTURES.includes(p.id));
    const suits = subject.daily ? quiet.filter(p => recommended.includes(p.category)) : [];
    // One that suits, unless that would be the same one every time.
    const pool = suits.length > 1 ? suits : quiet;
    if (!pool.length) return null;
    const key =
      subject.kind === 'ayah'
        ? subject.surah * 1000 + subject.from
        : [...subject.id].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) >>> 0, 7);
    return pool[key % pool.length];
    // Once, as the editor opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // THE PICTURE LAST CHOSEN IS THE PICTURE NEXT TIME, for an ayah and a
  // hadith alike. It was chosen fresh for each card, by a rule that took
  // the ayah's number or the hadith's id, so the two editors opened on
  // different pictures and neither on the one the reader had just picked.
  // Read as it stands, not once: opened from a link as the app starts, the
  // editor is drawn before the saved choices are, and a value taken at the
  // first draw was no choice at all.
  const remembered =
    choices.background && (findPhoto(choices.background) || GENERATED_BACKGROUNDS.some(b => b.id === choices.background)) ? choices.background : null;
  // The row shown: the one picked this time, else Mihrab's own while the
  // picture is one of them (the first card's always is), whichever row it was
  // chosen from: that row can be past the edge of the screen, and then none
  // looked chosen. A downloaded picture opens on the row it came from.
  const [pickedCategory, setCategory] = useState<PickerCategory | null>(null);
  const category: PickerCategory =
    pickedCategory ??
    (!remembered || ownPicture(remembered) ? 'standard' : isPickerCategory(choices.backgroundCategory) ? choices.backgroundCategory : 'all');
  // Which downloaded photos are on the phone: read again whenever a
  // background download ends, here or in Settings → Downloads.
  const bgRun = useBackgroundRun();
  const [local, setLocal] = useState<Record<string, { portrait: string | null; landscape: string | null }>>({});
  useEffect(() => {
    if (bgRun) return;
    let live = true;
    void (async () => {
      const out: Record<string, { portrait: string | null; landscape: string | null }> = {};
      // One look at the folder for all of them (backgroundStore.localPaths).
      const photos = PHOTOS.filter(p => !isBundled(p));
      const paths = await backgroundStore.localPaths(photos.flatMap(p => [p.crops.portrait, p.crops.landscape]));
      photos.forEach((p, i) => {
        const portrait = paths[2 * i];
        const landscape = paths[2 * i + 1];
        if (portrait && landscape) out[p.id] = { portrait, landscape };
      });
      if (live) setLocal(out);
    })();
    return () => {
      live = false;
    };
  }, [bgRun]);
  // A category's drawn backgrounds first (no bytes, always there), then its photos.
  type Pick = { id: string; category: BackgroundCategory; generated?: GeneratedBackground; photo?: PhotoItem };
  const picksIn = (c: BackgroundCategory): Pick[] => [
    ...GENERATED_BACKGROUNDS.filter(b => b.category === c).map(b => ({ id: b.id, category: c, generated: b })),
    // In the app first, then downloaded, then what is offered for download.
    ...photosIn(c)
      .map(p => ({ id: p.id, category: c, photo: p, rank: isBundled(p) ? 0 : local[p.id] ? 1 : 2 }))
      .sort((x, y) => x.rank - y.rank),
  ];
  // What is on the phone first, across the whole strip: under All the
  // categories run one after another, and one category's photos still to
  // download stood before the next category's that are already here.
  const inApp = (p: Pick) => p.photo == null || isBundled(p.photo);
  // Mihrab's own: what ships in the app, the scenes that suit the day's ayah
  // or hadith before the rest. All: every picture there is, the ones on the
  // phone first.
  const suited = subject.daily ? [...recommended, ...BACKGROUND_CATEGORIES.filter(c => !recommended.includes(c))] : BACKGROUND_CATEGORIES;
  const inCategory = (c: PickerCategory): Pick[] =>
    c === 'standard'
      ? suited.flatMap(picksIn).filter(inApp)
      : hereFirst(
          c === 'all' ? BACKGROUND_CATEGORIES.flatMap(picksIn) : picksIn(c),
          p => inApp(p) || local[p.photo!.id] != null,
        );
  // The picture: the one picked this time, else the remembered one, else
  // the one the editor opens on.
  const [pickedBg, setPickedBg] = useState<string | null>(null);
  const bgId = pickedBg ?? remembered ?? opening?.id ?? inCategory(category)[0]?.id ?? firstBackground().id;
  // The picture the editor opened on leads its row, so the one on the card is
  // in sight. It stays where it is when another is picked: a row that moved
  // under the finger could not be gone through.
  const [ledBy, setLedBy] = useState<string | null>(null);
  const lead = ledBy ?? bgId;
  // Choosing a picture is remembering it, with the row it was chosen from.
  const setBgId = (id: string) => {
    setLedBy(lead);
    setPickedBg(id);
    setChoices({ background: id, backgroundCategory: category });
  };
  const onPhone = (p: PhotoItem) => isBundled(p) || local[p.id] != null;
  const photo = findPhoto(bgId);
  const bg: AnyBackground =
    (photo ? photoBackground(photo, fmt, local[photo.id] ?? null) : null) ??
    GENERATED_BACKGROUNDS.find(b => b.id === bgId) ??
    // The remembered picture is a download that is no longer on the phone
    // (or not read yet): the one the editor would have opened on.
    (opening ? photoBackground(opening, fmt, null) : null) ??
    firstBackground();

  // One layout for the fit, the preview and the export: the card is laid out
  // at the export's own size and the preview is that layout scaled down. Text
  // does not lay out in proportion across sizes (the Arabic broke into four
  // lines on the preview and three in the exported file), so a preview laid
  // out at its own size would not show the file's line breaks.
  const layout = exportLayout(fmt);
  // A paper card draws no picture, so there is no arch to keep to.
  const framed = choices.style !== 'paper' && isFramed(bg);
  const fit = useCardFit({ framed, width: layout.w, height: layout.h, exportWidth: fmt.w, content: content ?? { arabic: [], arabicFont: null, credits: [] } });
  useEffect(() => {
    if (fit.result?.kind !== 'tooLong' || !textKey) return;
    setTooLongIn(prev => {
      const cur = prev.key === textKey ? prev.formats : [];
      return cur.includes(format) ? prev : { key: textKey, formats: [...cur, format] };
    });
  }, [fit.result, format, textKey]);

  // No shape holds it: two cards, split between ayat, in the shape asked
  // for (shapes.ts). Not with the tafsir on, which pages on its own.
  const splitAt = noShapeFits && subject.kind === 'ayah' && !tafsirOn && content ? splitPoint(content.arabic) : null;
  const [partBases, setPartBases] = useState<{ key: string; a: CardBase; b: CardBase } | null>(null);
  const partKey = splitAt != null ? `${textKey}|${splitAt}` : '';
  const partSubjects = useMemo((): [CardSubject, CardSubject] | null => {
    if (splitAt == null || subject.kind !== 'ayah') return null;
    return [
      { ...subject, to: splitAt - 1 },
      { ...subject, from: splitAt },
    ];
  }, [splitAt, subject]);
  useEffect(() => {
    if (!partSubjects || !partKey) return;
    let live = true;
    const opts = { riwayah, translationId: cardEdition, tafsir: tafsirEdition, language: lang };
    void Promise.all([loadCardBase(partSubjects[0], opts), loadCardBase(partSubjects[1], opts)])
      .then(([a, b]) => {
        if (live && a && b) setPartBases({ key: partKey, a, b });
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [partSubjects, partKey, riwayah, cardEdition, tafsirEdition, lang]);
  const parts = useMemo((): [CardContent, CardContent] | null => {
    if (!partSubjects || !partBases || partBases.key !== partKey) return null;
    const opts = { translation: choices.translation, tafsir: false, translationId: cardEdition, tafsirEdition, language: lang };
    return [composeCard(partSubjects[0], partBases.a, opts), composeCard(partSubjects[1], partBases.b, opts)];
  }, [partSubjects, partBases, partKey, choices.translation, cardEdition, tafsirEdition, lang]);
  const EMPTY: CardContent = { arabic: [], arabicFont: null, credits: [] };
  const fitA = useCardFit({ framed, width: layout.w, height: layout.h, exportWidth: fmt.w, content: parts?.[0] ?? EMPTY });
  const fitB = useCardFit({ framed, width: layout.w, height: layout.h, exportWidth: fmt.w, content: parts?.[1] ?? EMPTY });
  const split = splitAt != null;
  const result: FitResult | null = split
    ? parts && fitA.result && fitB.result
      ? fitA.result.kind === 'one' && fitB.result.kind === 'one'
        ? { kind: 'one', type: smallerType(fitA.result.type, fitB.result.type) }
        : { kind: 'tooLong' }
      : null
    : fit.result;
  // A card that cannot fit draws nothing: the text overflowing a preview read as a broken card.
  const pages = split ? (parts && result?.kind === 'one' ? parts : []) : content && result && result.kind !== 'tooLong' ? pagesOf(content, result) : [];
  const [page, setPage] = useState(0);
  useEffect(() => setPage(0), [pages.length, format]);
  const shown = pages[Math.min(page, pages.length - 1)];

  // A photo not on the phone is offered for download (§12.7 step 4), and
  // chosen once it arrives.
  const [offer, setOffer] = useState<PhotoItem | null>(null);
  const [awaited, setAwaited] = useState<string | null>(null);
  useEffect(() => {
    if (awaited && local[awaited]) {
      setBgId(awaited);
      setAwaited(null);
    }
    // setBgId is made anew each draw and does the same thing each time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [awaited, local]);
  const offerTier = offer ? (offer.tier === 'full' ? 'full' : 'extended') : 'extended';
  const offerFiles = offer ? tierFiles(PHOTOS, offerTier) : [];

  // ── Readability (§5) ────────────────────────────────────────────────
  const paper = choices.style === 'paper';
  // Paper's corner accent: on Eid and the odd nights of the last ten (§4.6).
  // The seasonal flags work without the day's prayer times, from the Hijri
  // date and the Ramadan module's own evening and morning hours.
  const accent = useMemo(() => {
    const season = computeSeasonalTreatment({}, undefined, new Date());
    return season.eid != null || season.laylatAlQadrCandidate;
  }, []);
  const toned = useCardTone({ bg, style: choices.style, dim: choices.dim, tone: choices.tone, card: fmt });
  const tone = toned.choice;
  const readable = toned.readable;

  // ── Export (§7) ─────────────────────────────────────────────────────
  const [job, setJob] = useState<ExportJob | null>(null);
  const [exportNote, setExportNote] = useState<string | null>(null);
  const startExport = (action: 'share' | 'save') => {
    if (!content || !result || result.kind === 'tooLong' || job) return;
    const stem =
      subject.kind === 'ayah'
        ? `mihrab-${subject.surah}-${subject.from}${subject.to !== subject.from ? `-${subject.to}` : ''}`
        : `mihrab-hadith-${subject.id.replace(/[^0-9A-Za-z]/g, '')}`;
    const arabic = content.arabic.map(a => a.text).join(' ');
    setExportNote(t('dailyCard.exporting'));
    setJob({
      pages,
      format,
      style: choices.style,
      bg,
      dim: choices.dim,
      blur: bg.kind === 'photo' ? choices.blur : 0,
      tone: choices.tone,
      type: result.type,
      accent,
      sharedText: sharedText({ arabic, translation: content.translation?.text, tafsir: content.tafsir?.text, credits: content.credits }),
      stem,
      action,
    });
  };
  // Development only: `?autoExport=share` on the dev link runs the export
  // once, when the fit is ready, for headless checks on a simulator.
  const autoExport = __DEV__ ? route.params.autoExport : undefined;
  const autoRan = useRef(false);
  const ready = !!content && !!result && result.kind !== 'tooLong';
  useEffect(() => {
    if (!autoExport || autoRan.current || !ready) return;
    autoRan.current = true;
    setTimeout(() => startExport(autoExport), 1500);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when ready
  }, [autoExport, ready]);
  const onExported = (r: { kind: string }) => {
    setJob(null);
    setExportNote(r.kind === 'saved' ? t('dailyCard.saved') : r.kind === 'failed' ? t('dailyCard.exportFailed') : null);
  };

  // ── Video (§8) ──────────────────────────────────────────────────────
  // Ayat only (a hadith has no recitation), in the riwāyah the card's Arabic
  // is really in, by a reciter of that riwāyah who recites ayah by ayah.
  const cardRiwayah = base?.riwayah ?? riwayah;
  const reciters = subject.kind === 'ayah' ? videoReciters(cardRiwayah) : [];
  const videoOn = VIDEO_CARDS && subject.kind === 'ayah' && choices.mode === 'video';
  // Known once the text is loaded: nothing to show behind that switch.
  const noTranslation = !!base && !base.translation;
  const noTafsir = !!base && !base.tafsir;
  const reciter =
    reciters.find(r => r.id === choices.reciter) ?? (subject.kind === 'ayah' ? defaultVideoReciter(cardRiwayah, quran.prefs.reciterId) : null);
  const tooManyAyat = subject.kind === 'ayah' && subject.to - subject.from + 1 > MAX_AYAT;
  const [videoJob, setVideoJob] = useState<VideoJob | null>(null);
  const [videoBusy, setVideoBusy] = useState(false);
  // Making a video takes a minute or more, and each of its pictures is a
  // capture of the screen's own views. A Pixel 2 went to sleep half-way,
  // at its one-minute timeout; the screen is now kept on from the first
  // download to the last frame.
  useKeepAwake(videoBusy);
  const startVideo = async (action: 'share' | 'save') => {
    if (subject.kind !== 'ayah' || !reciter || !content || !result || result.kind === 'tooLong' || videoBusy || job) return;
    setVideoBusy(true);
    try {
      setExportNote(t('dailyCard.videoAudio', { done: 0, of: '…' }));
      const prepared = await prepareVideo({
        riwayah: cardRiwayah,
        surah: subject.surah,
        from: subject.from,
        to: subject.to,
        reciterId: reciter.id,
        onFile: (done, of) => setExportNote(t('dailyCard.videoAudio', { done, of })),
      });
      if (prepared.timeline.over) {
        setExportNote(t('dailyCard.videoTooLong'));
        setVideoBusy(false);
        return;
      }
      // Each screen: its own ayat, their translation, the header and the
      // credits with the reciter. No tafsir in a video (D11).
      const video = { reciter: reciter.name, wordTimings: prepared.wordTimings };
      const screens: CardContent[] = [];
      for (const sc of prepared.timeline.screens) {
        const sub = { kind: 'ayah' as const, surah: subject.surah, from: sure(sc.ayat[0], 'a screen’s first ayah'), to: sure(sc.ayat[sc.ayat.length - 1], 'a screen’s last ayah') };
        const b = await loadCardBase(sub, { riwayah: cardRiwayah, translationId: cardEdition, tafsir: tafsirEdition, language: lang });
        if (!b) throw new Error('no text');
        // The unit decides, not each screen: with one āyah's translation
        // missing the card shows none, and the video must not show it on
        // some screens and not others.
        screens.push(composeCard(sub, b, { translation: choices.translation && !noTranslation, tafsir: false, translationId: cardEdition, tafsirEdition, language: lang, video }));
      }
      const light = (tone?.tone ?? 1) >= 0.5;
      setVideoJob({
        prepared,
        screens,
        format,
        style: choices.style,
        bg,
        dim: choices.dim,
        blur: bg.kind === 'photo' ? choices.blur : 0,
        tone: tone?.tone ?? 1,
        inks: toned.inks,
        shadow: tone?.shadow,
        block: toned.block,
        type: result.type,
        accent,
        highlight: highlightFor(light, choices.style === 'paper' ? undefined : bg.scrim),
        sharedText: sharedText({ arabic: content.arabic.map(a => a.text).join(' '), translation: content.translation?.text, credits: sure(screens[0], 'a screen of the video').credits }),
        stem: `mihrab-${subject.surah}-${subject.from}${subject.to !== subject.from ? `-${subject.to}` : ''}`,
        action,
      });
    } catch (e) {
      setExportNote(t('dailyCard.videoFailed'));
      setVideoBusy(false);
    }
  };
  const onVideoStep = (st: VideoStep) =>
    setExportNote(st.kind === 'drawing' ? t('dailyCard.videoDrawing', { done: st.done, of: st.of }) : t('dailyCard.videoEncoding', { percent: Math.round(st.percent) }));
  const onVideoDone = (r: VideoDone) => {
    setVideoJob(null);
    setVideoBusy(false);
    setExportNote(r.kind === 'saved' ? t('dailyCard.videoSaved') : r.kind === 'failed' ? t('dailyCard.videoFailed') : null);
  };

  // ── Controls ────────────────────────────────────────────────────────
  const c = {
    track: solidColor(palette, 'border'),
    fill: palette.accentSolid,
    thumb: palette.accentSolid,
    shade: palette.mutedSolid,
    label: palette.mutedSolid,
  };
  const label = (key: TextKey) => <Text style={[styles.label, { color: palette.text }]}>{t(key)}</Text>;
  const chip = (on: boolean, text: string, onPress: () => void, key?: string) => (
    <Pressable
      key={key ?? text}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={[styles.chip, { backgroundColor: on ? palette.accentBg : palette.controlBg, borderColor: on ? palette.accentSolid : 'transparent' }]}
    >
      <Text style={{ color: on ? palette.accentSolid : palette.text }}>{text}</Text>
    </Pressable>
  );

  /** The card's words and credits as text (§3), for a card too long to be an image. */
  const shareAsText = async () => {
    if (!content) return;
    const message = sharedText({
      arabic: content.arabic.map(a => a.text).join(' '),
      translation: content.translation?.text,
      tafsir: content.tafsir?.text,
      credits: content.credits,
    });
    try {
      await Share.share({ message });
    } catch {
      // Dismissed or refused: nothing to undo.
    }
  };

  const preview = (
    <View style={[styles.preview, { width: wide ? undefined : pageW }]}>
      {fit.measurer}
      {split ? fitA.measurer : null}
      {split ? fitB.measurer : null}
      {shown ? (
        <ScaledCard width={cardW} height={cardH} layout={layout}>
        <CardView
          width={layout.w}
          height={layout.h}
          exportWidth={fmt.w}
          background={toCardBackground(bg)}
          dim={choices.dim}
          blur={bg.kind === 'photo' ? choices.blur : 0}
          tone={tone?.tone ?? 1}
          inks={toned.inks}
          shadow={tone?.shadow}
          style={choices.style}
          accent={accent}
          content={shown}
          type={result && result.kind !== 'tooLong' ? result.type : undefined}
          block={toned.block}
          onBlocks={toned.onBlocks}
          // As the video will have it, so the scrim and the panel are shaped for what is made.
          creditsAtFoot={videoOn}
        />
        </ScaledCard>
      ) : (
        <View style={{ width: cardW, height: cardH, backgroundColor: palette.card }} />
      )}
      {pages.length > 1 ? (
        <View style={styles.pager}>
          {pages.map((_, i) =>
            chip(i === page, `${i + 1}`, () => setPage(i), `p${i}`),
          )}
          <Text accessibilityLiveRegion="polite" style={{ color: palette.mutedSolid }}>
            {t('dailyCard.pageLabel', { n: page + 1, total: pages.length })}
          </Text>
        </View>
      ) : null}
      {result?.kind === 'tooLong' ? (
        // No shape holds it and it cannot be split (one ayah, or the tafsir
        // on): say what would fit, and offer the words as text (2:282 with
        // its translation; on its own it fits, 2026-12-16).
        <View style={styles.stuck}>
          <Text style={[styles.note, styles.previewNote, { color: palette.danger }]}>
            {t(content?.translation && subject.kind === 'ayah' ? 'dailyCard.tooLongWithTranslation' : 'dailyCard.tooLongForImage')}
          </Text>
          <View style={styles.stuckRow}>
            {content?.translation && subject.kind === 'ayah' ? chip(false, t('dailyCard.withoutTranslation'), () => setChoices({ translation: false })) : null}
            {choices.tafsir && content?.tafsir ? chip(false, t('dailyCard.withoutTafsir'), () => setChoices({ tafsir: false })) : null}
            {content ? chip(false, t('dailyCard.shareAsText'), () => void shareAsText()) : null}
          </View>
        </View>
      ) : null}
      {noText && !base ? (
        <Text style={[styles.note, styles.previewNote, { color: palette.danger }]}>
          {t(subject.kind === 'hadith' ? 'dailyCard.hadithNotHere' : 'dailyCard.textNotHere')}
        </Text>
      ) : null}
      {split && result?.kind === 'one' ? <Text style={[styles.note, styles.previewNote, { color: palette.mutedSolid }]}>{t('dailyCard.splitAyat')}</Text> : null}
      {result?.kind === 'tafsirTooLong' ? <Text style={[styles.note, styles.previewNote, { color: palette.mutedSolid }]}>{t('dailyCard.tafsirTooLong')}</Text> : null}
      {base?.missing ? <Text style={[styles.note, { color: palette.mutedSolid }]}>{t('dailyCard.riwayahMissing')}</Text> : null}
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          disabled={!!job || videoBusy || !content || !result || result.kind === 'tooLong' || (videoOn && (!reciter || tooManyAyat))}
          onPress={() => (videoOn ? void startVideo('share') : startExport('share'))}
          style={[styles.action, { backgroundColor: palette.accentSolid, opacity: job || videoBusy || !content || !result || result.kind === 'tooLong' || (videoOn && (!reciter || tooManyAyat)) ? 0.5 : 1 }]}
        >
          <Text style={{ color: palette.onAccent, fontWeight: '600' }}>{t('dailyCard.share')}</Text>
        </Pressable>
        {(videoOn ? canSaveVideoToGallery : canSaveToGallery) ? (
          <Pressable
            accessibilityRole="button"
            disabled={!!job || videoBusy || !content || !result || result.kind === 'tooLong' || (videoOn && (!reciter || tooManyAyat))}
            onPress={() => (videoOn ? void startVideo('save') : startExport('save'))}
            style={[styles.action, { backgroundColor: palette.controlBg, opacity: job || videoBusy || !content || !result || result.kind === 'tooLong' || (videoOn && (!reciter || tooManyAyat)) ? 0.5 : 1 }]}
          >
            <Text style={{ color: palette.text, fontWeight: '600' }}>{t('dailyCard.saveToGallery')}</Text>
          </Pressable>
        ) : null}
      </View>
      {videoOn && !reciter ? <Text style={[styles.note, { color: palette.mutedSolid }]}>{t('dailyCard.videoNoReciter')}</Text> : null}
      {videoOn && tooManyAyat ? <Text style={[styles.note, { color: palette.mutedSolid }]}>{t('dailyCard.videoTooLong')}</Text> : null}
      {exportNote ? (
        <Text accessibilityLiveRegion="polite" style={[styles.note, { color: palette.mutedSolid }]}>
          {exportNote}
        </Text>
      ) : null}
    </View>
  );

  const tafsirChoices = subject.kind === 'ayah' ? offeredTafsirEditions(pick, tafsirEditionsForLocale(lang)) : [];
  const controls = (
    // A ScrollView grows by default: beside the card it took half of what was
    // left, and lay over the card on an upright tablet.
    <ScrollView contentInsetAdjustmentBehavior={wide ? 'never' : undefined} style={wide ? { width: panelWidth, flexGrow: 0, flexShrink: 0 } : null} contentContainerStyle={styles.panel}>
      {VIDEO_CARDS && subject.kind === 'ayah' ? (
        <View style={styles.row}>
          {chip(!videoOn, t('dailyCard.still'), () => setChoices({ mode: 'still' }), 'still')}
          {chip(videoOn, t('dailyCard.video'), () => setChoices({ mode: 'video' }), 'video')}
        </View>
      ) : null}
      {videoOn && reciters.length > 0 ? (
        <>
          {label('dailyCard.reciter')}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
            {/* The chosen one first, so the row opens on the name in use. */}
            {chosenFirst(reciters, r => r.id === reciter?.id).map(r => chip(r.id === reciter?.id, r.name, () => setChoices({ reciter: r.id }), r.id))}
          </ScrollView>
        </>
      ) : null}

      {label('dailyCard.format')}
      <View style={styles.row}>
        {FORMATS.map(f => {
          // A shape this text is too long for is shown but cannot be chosen.
          const out = !noShapeFits && tooLongNow.includes(f);
          return (
            <View key={f} style={out ? styles.shapeOut : null} accessibilityElementsHidden={out} importantForAccessibility={out ? 'no-hide-descendants' : 'auto'}>
              {chip(format === f, f, () => (out ? undefined : setChoices({ format: f })))}
            </View>
          );
        })}
      </View>
      {!noShapeFits && tooLongNow.length ? (
        <Text style={[styles.note, { color: palette.mutedSolid }]}>{t('dailyCard.shapeTooLong', { shapes: tooLongNow.join(', ') })}</Text>
      ) : null}

      {label('dailyCard.style')}
      {/* Each style as the card itself, small: what Atmospheric, Paper and
          Soft Glass do to THIS card is seen before it is chosen. Paper is
          shown on the page it opens on, cream under dark ink. */}
      <View style={[styles.row, styles.styleRow]}>
        {STYLES.map(([st, key]) => {
          const on = choices.style === st;
          const { w: thumbW, h: thumbH } = styleThumb(layout, panelWidth);
          const pick = () => setChoices(st === 'paper' && choices.style !== 'paper' ? { style: st, tone: 'auto' } : { style: st });
          return (
            <Pressable key={st} accessibilityRole="button" accessibilityLabel={t(key)} accessibilityState={{ selected: on }} onPress={pick} style={styles.styleChoice}>
              <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.styleThumb, { borderColor: on ? palette.accentSolid : palette.border }]}>
                {shown ? (
                  <ScaledCard width={thumbW} height={thumbH} layout={layout}>
                    <CardView
                      width={layout.w}
                      height={layout.h}
                      exportWidth={fmt.w}
                      background={toCardBackground(bg)}
                      dim={choices.dim}
                      blur={bg.kind === 'photo' ? choices.blur : 0}
                      tone={st === 'paper' ? (paper ? tone?.tone ?? 0 : 0) : paper ? 1 : tone?.tone ?? 1}
                      style={st}
                      content={shown}
                      type={result && result.kind !== 'tooLong' ? result.type : undefined}
                      block={toned.block}
                      noGrain
                    />
                  </ScaledCard>
                ) : (
                  <View style={{ width: thumbW, height: thumbH, backgroundColor: palette.controlBg }} />
                )}
              </View>
              <Text style={[styles.styleName, { color: on ? palette.accentSolid : palette.text }]}>{t(key)}</Text>
            </Pressable>
          );
        })}
      </View>
      {paper ? <Text style={[styles.note, { color: palette.mutedSolid }]}>{t('dailyCard.paperNoDim')}</Text> : null}

      {/* Paper has no picture: no background to choose (its note above says so). */}
      {paper ? null : (
      <>
      {label('dailyCard.background')}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {chip(category === 'standard', t('app.name'), () => setCategory('standard'), 'standard')}
        {chip(category === 'all', t('dailyCard.catAll'), () => setCategory('all'), 'all')}
        {BACKGROUND_CATEGORIES.map(cat => chip(category === cat, t(categoryKey(cat)), () => setCategory(cat), cat))}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {chosenFirst(inCategory(category), b => b.id === lead).map((b, at) => {
          const missing = b.photo != null && !onPhone(b.photo);
          return (
            <Pressable
              key={b.id}
              testID={`card-picture-${b.id}`}
              accessibilityRole="button"
              accessibilityState={{ selected: b.id === bgId }}
              accessibilityLabel={`${t(categoryKey(b.category))} ${at + 1}${missing ? ` — ${t('dailyCard.photoNotDownloaded')}` : ''}`}
              onPress={() => (missing && b.photo ? setOffer(b.photo) : setBgId(b.id))}
              style={[styles.thumb, { borderColor: b.id === bgId ? palette.accentSolid : 'transparent' }]}
            >
              {/* The drawing is absolutely placed, so the button is given its size. */}
              {b.generated ? (
                <GeneratedBackgroundView bg={b.generated} width={44} height={78} />
              ) : (
                <View style={styles.photoThumb}>
                  <Image source={photoThumb(b.id)} style={[styles.photoThumb, missing ? styles.photoMissing : null]} resizeMode="cover" />
                  {missing ? (
                    <View style={styles.cloud}>
                      <CloudDownloadIcon size={18} color="#FFFFFF" />
                    </View>
                  ) : null}
                </View>
              )}
            </Pressable>
          );
        })}
      </ScrollView>
      </>
      )}

      <View style={styles.between}>
        {label('dailyCard.tone')}
        {chip(choices.tone === 'auto', t('dailyCard.toneAuto'), () => setChoices({ tone: 'auto' }))}
      </View>
      <Slider
        value={tone?.tone ?? 1}
        onChange={v => setChoices({ tone: v })}
        settle={v => nearestReadable(v, readable)}
        rtl={rtl}
        step={0.02}
        shaded={unreadableStretches(readable)}
        gradient={['#000000', '#ffffff']} // tokens-ok-line: the tone track is black to white by definition
        ends={[t('dailyCard.toneBlack'), t('dailyCard.toneWhite')]}
        accessibilityLabel={t('dailyCard.tone')}
        valueText={v => `${Math.round(v * 100)} %`}
        colors={c}
      />
      {tone?.moved ? <Text style={[styles.note, { color: palette.mutedSolid }]}>{t('dailyCard.toneMoved')}</Text> : null}
      {tone?.suggestDim ? <Text style={[styles.note, { color: palette.mutedSolid }]}>{t('dailyCard.addDim')}</Text> : null}

      {label('dailyCard.dim')}
      <Slider
        value={choices.dim / DIM_MAX}
        onChange={v => setChoices({ dim: Math.round(v * DIM_MAX * 100) / 100 })}
        rtl={rtl}
        accessibilityLabel={t('dailyCard.dim')}
        valueText={v => `${Math.round(v * DIM_MAX * 100)} %`}
        colors={c}
        disabled={paper}
      />

      {label('dailyCard.blur')}
      <Slider
        value={choices.blur / BLUR_MAX}
        onChange={v => setChoices({ blur: Math.round(v * BLUR_MAX) })}
        rtl={rtl}
        accessibilityLabel={t('dailyCard.blur')}
        colors={c}
        // A drawn background is already smooth: blur is for photos.
        disabled={paper || bg.kind !== 'photo'}
      />
      {bg.kind !== 'photo' && !paper ? (
        <Text style={[styles.note, { color: palette.mutedSolid }]}>{t('dailyCard.blurPhotosOnly')}</Text>
      ) : null}

      {/* The language of the words under the Arabic: offered when there is
          more than one to choose from, the chosen one first. */}
      {offeredLangs.length > 1 ? (
        <>
          {label('dailyCard.textLanguage')}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
            {chosenFirst(offeredLangs, l => l === lang).map(l =>
              chip(
                l === lang,
                // A hadith language still to be downloaded says so.
                asked.kind === 'hadith' && !hadithLangsHere.includes(l) ? `${cardLanguageName(l)} ↓` : cardLanguageName(l),
                // A language is chosen whole: the tafsir edition remembered from another one would outvote it.
                () => setChoices(asked.kind === 'hadith' ? { hadithLanguage: l } : { language: l, tafsirEdition: undefined }),
                `lang-${l}`,
              ),
            )}
          </ScrollView>
          {hadithLangMissing ? (
            <View style={styles.row}>
              <Text style={[styles.note, styles.grow, { color: langFetch?.lang === lang && langFetch.state === 'failed' ? palette.danger : palette.mutedSolid }]}>
                {langFetch?.lang === lang && langFetch.state === 'failed'
                  ? t('hadith.downloadFailed')
                  : t('dailyCard.hadithLangNotHere', { language: cardLanguageName(lang) })}
              </Text>
              {langFetch?.lang === lang && langFetch.state === 'busy'
                ? chip(false, t('hadith.downloading'), () => undefined, 'lang-fetching')
                : chip(false, t('hadith.download'), fetchHadithLang, 'lang-fetch')}
            </View>
          ) : null}
        </>
      ) : null}

      {/* A switch with nothing behind it is off, cannot be turned on, and
          says why: it used to turn on and show nothing (2026-12-16). */}
      <View style={styles.between}>
        {label('dailyCard.translation')}
        <Switch
          value={choices.translation && !noTranslation}
          disabled={noTranslation}
          onValueChange={v => setChoices({ translation: v })}
          accessibilityLabel={t('dailyCard.translation')}
        />
      </View>
      {noTranslation ? (
        <Text style={[styles.note, { color: palette.mutedSolid }]}>
          {t(
            subject.kind === 'hadith'
              ? 'dailyCard.hadithNoTranslation'
              : base?.translationMissing === 'partial'
                ? 'dailyCard.translationPartial'
                : 'dailyCard.translationNone',
          )}
        </Text>
      ) : null}
      <View style={styles.between}>
        {label(subject.kind === 'hadith' ? 'dailyCard.explanation' : 'dailyCard.tafsir')}
        <Switch
          value={choices.tafsir && !noTafsir && !videoOn}
          disabled={noTafsir || videoOn}
          onValueChange={v => setChoices({ tafsir: v })}
          accessibilityLabel={t(subject.kind === 'hadith' ? 'dailyCard.explanation' : 'dailyCard.tafsir')}
        />
      </View>
      {videoOn ? (
        <Text style={[styles.note, { color: palette.mutedSolid }]}>{t('dailyCard.videoNoTafsir')}</Text>
      ) : noTafsir ? (
        <Text style={[styles.note, { color: palette.mutedSolid }]}>
          {subject.kind === 'hadith' ? t('dailyCard.explanationNone') : t('dailyCard.tafsirNone', { edition: tafsirEdition.label })}
        </Text>
      ) : null}
      {/* With no commentary in this edition, the others stay in reach. */}
      {(choices.tafsir || noTafsir) && !videoOn && tafsirChoices.length > 1 ? (
        <View style={[styles.row, styles.wrap]}>
          {tafsirChoices.map(ed => chip(ed.id === tafsirEdition.id, ed.label, () => setChoices({ tafsirEdition: ed.id }), ed.id))}
        </View>
      ) : null}
    </ScrollView>
  );

  return (
    <View
      style={[styles.root, { backgroundColor: palette.bg }]}
      onLayout={e => {
        const { width: w, height: h } = e.nativeEvent.layout;
        if (!page0 || Math.abs(page0.w - w) > 0.5 || Math.abs(page0.h - h) > 0.5) setPage0({ w, h });
      }}
    >
      {/* The export is laid out here, behind the opaque editor: drawn at its full size, never seen. */}
      {job ? <CardExportStage job={job} onDone={onExported} /> : null}
      {videoJob ? <CardVideoStage job={videoJob} onStep={onVideoStep} onDone={onVideoDone} /> : null}
      <ConfirmModal
        visible={offer != null}
        title={t('dailyCard.photoOfferTitle')}
        message={t('dailyCard.photoOfferBody', {
          count: offerFiles.length / 2 - 1,
          size: formatBytes(offerFiles.reduce((n, f) => n + f.bytes, 0)),
        })}
        confirmLabel={t('quran.listenDownloadStart', 'Download')}
        cancelLabel={t('common.cancel', 'Cancel')}
        onCancel={() => setOffer(null)}
        onConfirm={() => {
          const p = offer;
          setOffer(null);
          if (p) {
            setAwaited(p.id);
            startBackgroundTier(offerTier);
          }
        }}
      />
      <View style={[styles.root, { backgroundColor: palette.bg }, wide ? styles.wide : null, wide ? { paddingTop: headerRoom } : null]}>
      {wide ? (
        <>
          <View style={styles.previewWide}>{preview}</View>
          {controls}
        </>
      ) : (
        // Under the see-through header on iOS, as the other pushed pages are: without this the top of the card lay behind the title.
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.narrow}>
          {preview}
          {controls}
        </ScrollView>
      )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  wide: { flexDirection: 'row' },
  narrow: { paddingBottom: 32 },
  preview: { alignItems: 'center', paddingVertical: 16, gap: 8 },
  previewWide: { flex: 1, justifyContent: 'center' },
  panel: { paddingHorizontal: 16, paddingVertical: 12, gap: 10 },
  label: { fontSize: 15, fontWeight: '600' },
  note: { fontSize: 13 },
  grow: { flex: 1 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  wrap: { flexWrap: 'wrap' },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14, borderWidth: 1 },
  styleRow: { alignItems: 'flex-start', gap: 12 },
  styleChoice: { alignItems: 'center', gap: 4 },
  styleThumb: { borderWidth: 2, borderRadius: 8, overflow: 'hidden' },
  styleName: { fontSize: 13 },
  thumb: { width: 48, height: 82, borderWidth: 2, borderRadius: 6, overflow: 'hidden' },
  photoThumb: { width: 44, height: 78 },
  shapeOut: { opacity: 0.35 },
  previewNote: { paddingHorizontal: 16, textAlign: 'center' },
  stuck: { alignItems: 'center', gap: 8 },
  stuckRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, paddingHorizontal: 16 },
  photoMissing: { opacity: 0.5 },
  cloud: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  pager: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  action: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 20 },
});
