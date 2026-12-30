/**
 * The two-row edition picker in the ayah sheet (2026-11-05): a language,
 * then an edition within it. Twenty-nine translations and twenty-five
 * tafsirs have to fit, and a tap has to land on the edition it names.
 */
import { fireEvent, renderApp, screen } from '../jest/render';
import { EditionPicker, pickerLanguages } from '../src/quran/mushaf/EditionPicker';
import { QURAN_TRANSLATIONS } from '../src/quran/translations';
import { TAFSIR_EDITIONS } from '../src/quran/tafsir';

const chip = (name: string) => screen.queryByRole('radio', { name });

describe('pickerLanguages', () => {
  it("leads with the app's language, then English, then the rest as listed", () => {
    const langs = pickerLanguages(QURAN_TRANSLATIONS, 'sv');
    expect(langs.slice(0, 2)).toEqual(['Swedish', 'English']);
    expect(new Set(langs).size).toBe(langs.length);
    expect(langs).toContain('Malay');
  });

  it('lists each language once however many editions it has', () => {
    const langs = pickerLanguages(TAFSIR_EDITIONS, 'ar');
    expect(langs.filter(l => l === 'Arabic')).toHaveLength(1);
    expect(langs[0]).toBe('Arabic');
    expect(langs[1]).toBe('English');
  });
});

describe('EditionPicker', () => {
  it('shows the editions of the selected language only, with their names', async () => {
    const onSelect = jest.fn();
    await renderApp(
      <EditionPicker
        kind="translation"
        editions={QURAN_TRANSLATIONS}
        selectedId="tr.diyanet"
        appLocale="tr"
        onSelect={onSelect}
      />,
    );
    // Folded to the edition that is open: the text is what the tab is for.
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    await fireEvent.press(screen.getByTestId('translation-picker-open'));
    expect(chip('Turkish — Diyanet İşleri')).toBeTruthy();
    expect(chip('Turkish — Diyanet Vakfı')).toBeTruthy();
    expect(chip('Turkish — Elmalılı Hamdi Yazır')).toBeTruthy();
    expect(chip('English — Hilali & Khan')).toBeNull();
    // Far fewer chips than editions: the languages plus one language's editions.
    expect(screen.getAllByRole('radio').length).toBeLessThan(QURAN_TRANSLATIONS.length);
    await fireEvent.press(chip('Turkish — Elmalılı Hamdi Yazır')!);
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 'tr.yazir' }));
    // Chosen, it folds again.
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
  });

  it("tapping a language opens that language's first edition", async () => {
    const onSelect = jest.fn();
    await renderApp(
      <EditionPicker
        kind="tafsir"
        editions={TAFSIR_EDITIONS}
        selectedId="en-tafisr-ibn-kathir"
        appLocale="en"
        onSelect={onSelect}
      />,
    );
    await fireEvent.press(screen.getByTestId('tafsir-picker-open'));
    await fireEvent.press(chip('Indonesian')!);
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 'indonesian-mokhtasar' }));
    onSelect.mockClear();
    await fireEvent.press(chip('English')!);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('has no edition row for a language with one edition', async () => {
    await renderApp(
      <EditionPicker
        kind="translation"
        editions={QURAN_TRANSLATIONS}
        selectedId="ms.basmeih"
        appLocale="en"
        onSelect={() => {}}
      />,
    );
    await fireEvent.press(screen.getByTestId('translation-picker-open'));
    expect(screen.queryByTestId('translation-picker-editions')).toBeNull();
    expect(screen.getByTestId('translation-picker-languages')).toBeTruthy();
  });
});
