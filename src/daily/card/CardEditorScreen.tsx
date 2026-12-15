/**
 * The card editor (docs/daily-cards-plan.md §4.2, §4.4, §12.6 step 7).
 *
 * One card, previewed at the largest size the screen allows, and the
 * controls that change it: format, background (Recommended first), text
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
 * The format, tone, dim, blur and toggles, in `QuranPrefs.cardEditor`
 * (read through `coerceCardChoices`). The background is chosen fresh each
 * time, from Recommended.
 *
 * Paper and Soft Glass (step 8), the photo library (Phase B, once
 * reviewed) and export (step 9) come next; the controls for them are not
 * shown until they exist.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';

import { Slider } from '../../components/Slider';
import { useAppPalette } from '../../hooks/useAppPalette';
import { solidColor } from '../../theme/appPalette';
import { useLayoutRtl } from '../../i18n/useLayoutRtl';
import type { RootStackParamList } from '../../navigation/types';
import { setQuranPrefs, useQuranState } from '../../quran/quranState';
import { resolveRiwayah, riwayahById, riwayahTextFontFamily } from '../../quran/riwayat';
import { findTafsirEdition, resolveTafsirEdition, tafsirEditionsForLocale } from '../../quran/tafsir';
import { findTranslationEdition } from '../../quran/translations';
import { useActiveEdition } from '../../quran/useActiveEdition';
import { useResponsive } from '../../responsive/breakpoints';
import { FONTS } from '../../theme/typography';
import { BLUR_MAX, CARD_FORMATS, DIM_MAX, type CardFormat } from '../constants';
import { GENERATED_BACKGROUNDS, type GeneratedBackground } from '../generated';
import { recommendedCategories, BACKGROUND_CATEGORIES, type BackgroundCategory } from '../pairing';
import { coerceCardChoices, type CardChoices, type CardStyle, type CardSubject } from '../types';
import { loadAyahCardText, loadHadithCardText } from './cardText';
import { CardView, type CardContent } from './CardView';
import { cardCredits } from './credits';
import { GeneratedBackgroundView } from './GeneratedBackgroundView';
import { CardExportStage, ScaledCard, canSaveToGallery, exportLayout, type ExportJob } from './CardExport';
import { sharedText } from './cardText';
import { useCardTone } from './useCardTone';
import { pagesOf, useCardFit } from './useCardFit';

type Props = NativeStackScreenProps<RootStackParamList, 'CardEditor'>;

const FORMATS: CardFormat[] = ['9:16', '4:5', '1:1', '16:9'];
const STYLES: [CardStyle, string][] = [
  ['atmospheric', 'dailyCard.styleAtmospheric'],
  ['paper', 'dailyCard.stylePaper'],
  ['glass', 'dailyCard.styleGlass'],
];
const RTL_LANGS = new Set(['ar', 'ur', 'fa', 'he', 'ps', 'ku']);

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
 * The remembered choices. `openStyle` (from the way in, §4.5) is the style
 * this card opens in; it is shown, not saved, until the reader picks a style.
 */
function useChoices(openStyle?: CardStyle): [CardChoices, (p: Partial<CardChoices>) => void] {
  const state = useQuranState();
  const [override, setOverride] = useState<CardStyle | undefined>(openStyle);
  const saved = useMemo(() => coerceCardChoices(state.prefs.cardEditor), [state.prefs.cardEditor]);
  const choices = useMemo(() => (override ? { ...saved, style: override } : saved), [saved, override]);
  const set = (p: Partial<CardChoices>) => {
    // Every other change is saved against what is remembered, so opening
    // on Paper and moving the dim does not make Paper the remembered style.
    if (p.style) setOverride(undefined);
    setQuranPrefs({ cardEditor: { ...saved, ...p } });
  };
  return [choices, set];
}

export function CardEditorScreen({ route }: Props) {
  const subject: CardSubject = route.params.subject;
  const { t, i18n } = useTranslation();
  const { palette } = useAppPalette();
  const rtl = useLayoutRtl();
  const [page0, setPage0] = useState<{ w: number; h: number } | null>(null);
  const screen = useResponsive();
  const quran = useQuranState();
  const editionId = useActiveEdition();
  const [choices, setChoices] = useChoices(route.params.style);
  const lang = i18n.language;

  // ── What the card says ──────────────────────────────────────────────
  const riwayah = resolveRiwayah(quran.prefs.riwayah);
  const tafsirEdition = useMemo(
    () => (choices.tafsirEdition ? findTafsirEdition(choices.tafsirEdition) : undefined) ?? resolveTafsirEdition(quran.prefs.tafsirEditionId, lang),
    [choices.tafsirEdition, lang, quran.prefs.tafsirEditionId],
  );
  const [base, setBase] = useState<(Omit<CardContent, 'credits'> & { creditsKey: string; missing?: boolean; hadith?: { reference: string; grade: string | null; version: string | null } }) | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      if (subject.kind === 'ayah') {
        let r = riwayah;
        let text = await loadAyahCardText({ surah: subject.surah, from: subject.from, to: subject.to, riwayah: r, translation: editionId, tafsir: tafsirEdition.id });
        let missing = false;
        if (text.missing && r !== 'hafs') {
          missing = true;
          r = 'hafs';
          text = await loadAyahCardText({ surah: subject.surah, from: subject.from, to: subject.to, riwayah: r, translation: editionId, tafsir: tafsirEdition.id });
        }
        const def = riwayahById(r);
        const tr = findTranslationEdition(editionId);
        if (!live) return;
        setBase({
          surah: subject.surah,
          arabic: text.arabic,
          arabicFont: r === 'hafs' ? null : riwayahTextFontFamily(r),
          faceMark: def.render === 'unicode-lines',
          translation: text.translation ? { text: text.translation, rtl: !!tr?.rtl } : null,
          tafsir: text.tafsir ? { text: text.tafsir, rtl: tafsirEdition.rtl } : null,
          creditsKey: `${r}`,
          missing,
        });
      } else {
        const h = await loadHadithCardText(subject.id, lang);
        if (!live || !h) return;
        setBase({
          arabic: [{ ayah: 0, text: h.arabic }],
          arabicFont: FONTS.arabicBody,
          translation: h.translation ? { text: h.translation, rtl: RTL_LANGS.has((h.textLang ?? '').slice(0, 2)) } : null,
          tafsir: h.explanation ? { text: h.explanation, rtl: RTL_LANGS.has((h.textLang ?? 'ar').slice(0, 2)) } : null,
          creditsKey: 'hadith',
          hadith: { reference: h.attribution ?? '', grade: h.grade, version: h.version },
        });
      }
    })().catch(() => undefined);
    return () => {
      live = false;
    };
  }, [subject, riwayah, editionId, tafsirEdition, lang]);

  const content: CardContent | null = useMemo(() => {
    if (!base) return null;
    const translation = choices.translation ? base.translation ?? null : null;
    const tafsir = choices.tafsir ? base.tafsir ?? null : null;
    const credits =
      subject.kind === 'ayah'
        ? cardCredits(
            {
              kind: 'ayah',
              surah: subject.surah,
              from: subject.from,
              to: subject.to,
              riwayah: base.missing ? 'hafs' : riwayah,
              translation: translation ? findTranslationEdition(editionId) ?? null : null,
              tafsir: tafsir ? tafsirEdition : null,
            },
            { language: lang },
          )
        : cardCredits({ kind: 'hadith', reference: base.hadith?.reference ?? '', grade: base.hadith?.grade ?? null, version: base.hadith?.version }, { language: lang });
    const { creditsKey: _k, missing: _m, hadith: _h, ...rest } = base;
    return { ...rest, translation, tafsir, credits };
  }, [base, choices.tafsir, choices.translation, editionId, lang, riwayah, subject, tafsirEdition]);

  // ── The format and the preview's size ───────────────────────────────
  const format: CardFormat = choices.format === 'auto' ? (screen.isWide && screen.isLandscape ? '16:9' : '9:16') : choices.format;
  const fmt = CARD_FORMATS[format];
  const wide = screen.isWide || screen.isLandscape;
  // The page's own size, as laid out (see LAYOUT above).
  const pageW = page0?.w ?? screen.width;
  const pageH = page0?.h ?? screen.height;
  const panelWidth = wide ? Math.min(380, pageW * 0.4) : pageW;
  const boxW = (wide ? pageW - panelWidth : pageW) - 32;
  const boxH = wide ? pageH - 120 : pageH * 0.55;
  const scale = Math.min(boxW / fmt.w, boxH / fmt.h);
  const cardW = Math.max(1, Math.floor(fmt.w * scale));
  const cardH = Math.max(1, Math.floor(fmt.h * scale));

  // One layout for the fit, the preview and the export: the card is laid out
  // at the export's own size and the preview is that layout scaled down. Text
  // does not lay out in proportion across sizes (the Arabic broke into four
  // lines on the preview and three in the exported file), so a preview laid
  // out at its own size would not show the file's line breaks.
  const layout = exportLayout(fmt);
  const fit = useCardFit({ width: layout.w, height: layout.h, exportWidth: fmt.w, content: content ?? { arabic: [], arabicFont: null, credits: [] } });
  const pages = content && fit.result ? pagesOf(content, fit.result) : [];
  const [page, setPage] = useState(0);
  useEffect(() => setPage(0), [pages.length, format]);
  const shown = pages[Math.min(page, pages.length - 1)];

  // ── Background ──────────────────────────────────────────────────────
  const recommended = useMemo(
    () => recommendedCategories(subject.daily?.area, subject.daily?.scene),
    [subject.daily?.area, subject.daily?.scene],
  );
  // From the reader there is no day's area, and no Recommended row (§4.5).
  const hasRecommended = !!subject.daily;
  const [category, setCategory] = useState<BackgroundCategory | 'recommended'>(hasRecommended ? 'recommended' : BACKGROUND_CATEGORIES[0]);
  const inCategory = (c: BackgroundCategory | 'recommended'): GeneratedBackground[] =>
    c === 'recommended'
      ? recommended.flatMap(r => GENERATED_BACKGROUNDS.filter(b => b.category === r))
      : GENERATED_BACKGROUNDS.filter(b => b.category === c);
  const [bgId, setBgId] = useState(() => inCategory(category)[0]?.id ?? GENERATED_BACKGROUNDS[0].id);
  const bg = GENERATED_BACKGROUNDS.find(b => b.id === bgId) ?? GENERATED_BACKGROUNDS[0];

  // ── Readability (§5) ────────────────────────────────────────────────
  const paper = choices.style === 'paper';
  const toned = useCardTone({ bg, style: choices.style, dim: choices.dim, tone: choices.tone, card: fmt });
  const tone = toned.choice;
  const readable = toned.readable;

  // ── Export (§7) ─────────────────────────────────────────────────────
  const [job, setJob] = useState<ExportJob | null>(null);
  const [exportNote, setExportNote] = useState<string | null>(null);
  const startExport = (action: 'share' | 'save') => {
    if (!content || !fit.result || fit.result.kind === 'tooLong' || job) return;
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
      blur: choices.blur,
      tone: choices.tone,
      type: fit.result.type,
      sharedText: sharedText({ arabic, translation: content.translation?.text, tafsir: content.tafsir?.text, credits: content.credits }),
      stem,
      action,
    });
  };
  // Development only: `?autoExport=share` on the dev link runs the export
  // once, when the fit is ready, for headless checks on a simulator.
  const autoExport = __DEV__ ? route.params.autoExport : undefined;
  const autoRan = useRef(false);
  const ready = !!content && !!fit.result && fit.result.kind !== 'tooLong';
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

  // ── Controls ────────────────────────────────────────────────────────
  const c = {
    track: solidColor(palette, 'border'),
    fill: palette.accentSolid,
    thumb: palette.accentSolid,
    shade: palette.mutedSolid,
    label: palette.mutedSolid,
  };
  const label = (key: string) => <Text style={[styles.label, { color: palette.text }]}>{t(key)}</Text>;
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

  const preview = (
    <View style={[styles.preview, { width: wide ? undefined : pageW }]}>
      {fit.measurer}
      {shown ? (
        <ScaledCard width={cardW} height={cardH} layout={layout}>
        <CardView
          width={layout.w}
          height={layout.h}
          exportWidth={fmt.w}
          background={{ kind: 'generated', bg }}
          dim={choices.dim}
          blur={0}
          tone={tone?.tone ?? 1}
          inks={toned.inks}
          shadow={tone?.shadow}
          style={choices.style}
          content={shown}
          type={fit.result && fit.result.kind !== 'tooLong' ? fit.result.type : undefined}
          block={toned.block}
          onBlocks={toned.onBlocks}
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
      {fit.result?.kind === 'tooLong' ? <Text style={[styles.note, { color: palette.danger }]}>{t('dailyCard.tooLong')}</Text> : null}
      {fit.result?.kind === 'tafsirTooLong' ? <Text style={[styles.note, { color: palette.mutedSolid }]}>{t('dailyCard.tafsirTooLong')}</Text> : null}
      {base?.missing ? <Text style={[styles.note, { color: palette.mutedSolid }]}>{t('dailyCard.riwayahMissing')}</Text> : null}
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          disabled={!!job || !fit.result || fit.result.kind === 'tooLong'}
          onPress={() => startExport('share')}
          style={[styles.action, { backgroundColor: palette.accentSolid, opacity: job || !fit.result || fit.result.kind === 'tooLong' ? 0.5 : 1 }]}
        >
          <Text style={{ color: palette.onAccent, fontWeight: '600' }}>{t('dailyCard.share')}</Text>
        </Pressable>
        {canSaveToGallery ? (
          <Pressable
            accessibilityRole="button"
            disabled={!!job || !fit.result || fit.result.kind === 'tooLong'}
            onPress={() => startExport('save')}
            style={[styles.action, { backgroundColor: palette.controlBg, opacity: job || !fit.result || fit.result.kind === 'tooLong' ? 0.5 : 1 }]}
          >
            <Text style={{ color: palette.text, fontWeight: '600' }}>{t('dailyCard.saveToGallery')}</Text>
          </Pressable>
        ) : null}
      </View>
      {exportNote ? (
        <Text accessibilityLiveRegion="polite" style={[styles.note, { color: palette.mutedSolid }]}>
          {exportNote}
        </Text>
      ) : null}
    </View>
  );

  const tafsirChoices = subject.kind === 'ayah' ? tafsirEditionsForLocale(lang) : [];
  const controls = (
    <ScrollView style={{ width: wide ? panelWidth : undefined }} contentContainerStyle={styles.panel}>
      {label('dailyCard.format')}
      <View style={styles.row}>{FORMATS.map(f => chip(format === f, f, () => setChoices({ format: f })))}</View>

      {label('dailyCard.style')}
      <View style={styles.row}>{STYLES.map(([st, key]) => chip(choices.style === st, t(key), () => setChoices({ style: st }), st))}</View>
      {paper ? <Text style={[styles.note, { color: palette.mutedSolid }]}>{t('dailyCard.paperNoDim')}</Text> : null}

      {/* Paper has no picture: no background to choose (its note above says so). */}
      {paper ? null : (
      <>
      {label('dailyCard.background')}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {hasRecommended ? chip(category === 'recommended', t('dailyCard.recommended'), () => setCategory('recommended')) : null}
        {BACKGROUND_CATEGORIES.map(cat => chip(category === cat, t(`dailyCard.cat${cat[0].toUpperCase()}${cat.slice(1)}`), () => setCategory(cat), cat))}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {inCategory(category).map(b => (
          <Pressable
            key={b.id}
            accessibilityRole="button"
            accessibilityState={{ selected: b.id === bgId }}
            accessibilityLabel={`${t(`dailyCard.cat${b.category[0].toUpperCase()}${b.category.slice(1)}`)} ${b.id}`}
            onPress={() => setBgId(b.id)}
            style={[styles.thumb, { borderColor: b.id === bgId ? palette.accentSolid : 'transparent' }]}
          >
            {/* The drawing is absolutely placed, so the button is given its size. */}
            <GeneratedBackgroundView bg={b} width={44} height={78} />
          </Pressable>
        ))}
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
        disabled
      />
      <Text style={[styles.note, { color: palette.mutedSolid }]}>{t('dailyCard.blurPhotosOnly')}</Text>

      <View style={styles.between}>
        {label('dailyCard.translation')}
        <Switch value={choices.translation} onValueChange={v => setChoices({ translation: v })} accessibilityLabel={t('dailyCard.translation')} />
      </View>
      <View style={styles.between}>
        {label(subject.kind === 'hadith' ? 'dailyCard.explanation' : 'dailyCard.tafsir')}
        <Switch value={choices.tafsir} onValueChange={v => setChoices({ tafsir: v })} accessibilityLabel={t(subject.kind === 'hadith' ? 'dailyCard.explanation' : 'dailyCard.tafsir')} />
      </View>
      {choices.tafsir && tafsirChoices.length > 1 ? (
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
      <View style={[styles.root, { backgroundColor: palette.bg }, wide ? styles.wide : null]}>
      {wide ? (
        <>
          <View style={styles.previewWide}>{preview}</View>
          {controls}
        </>
      ) : (
        <ScrollView contentContainerStyle={styles.narrow}>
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
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  wrap: { flexWrap: 'wrap' },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14, borderWidth: 1 },
  thumb: { width: 48, height: 82, borderWidth: 2, borderRadius: 6, overflow: 'hidden' },
  pager: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  action: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 20 },
});
