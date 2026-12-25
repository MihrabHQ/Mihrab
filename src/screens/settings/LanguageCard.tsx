import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppearanceSettings } from '../../context/PrayerSettingsContext';
import { SettingsGroup, SettingsLinkRow, SettingsToggleRow } from './SettingsGroup';
import type { TextKey } from '../../i18n/textKey';

const LANGUAGE_LABELS: Array<{ id: string; label: string; isI18nKey?: boolean }> = [
  { id: 'en', label: 'settings.langEn', isI18nKey: true },
  { id: 'sv', label: 'settings.langSv', isI18nKey: true },
  { id: 'ar', label: 'settings.langAr', isI18nKey: true },
  { id: 'bn', label: 'বাংলা' },
  { id: 'ur', label: 'اردو' },
  { id: 'hi', label: 'हिन्दी' },
  { id: 'fr', label: 'Français' },
  { id: 'es', label: 'Español' },
  { id: 'de', label: 'Deutsch' },
  { id: 'tr', label: 'Türkçe' },
  { id: 'id', label: 'Bahasa Indonesia' },
  { id: 'ru', label: 'Русский' },
  { id: 'zh', label: '中文' },
];

type LanguageCardProps = {
  onOpenLanguagePicker: () => void;
};

function LanguageCardImpl({ onOpenLanguagePicker }: LanguageCardProps) {
  const { t } = useTranslation();
  // Language lives in the appearance slice — task #11.
  const { slice: settings, update } = useAppearanceSettings();

  const current = LANGUAGE_LABELS.find(l => l.id === settings.language);
  const currentLabel = current
    ? current.isI18nKey
      ? t(current.label as TextKey)
      : current.label
    : 'English';

  return (
    <>
      <SettingsGroup
        title={t('settings.language')}
        footer={t('settings.languageHelp')}>
        <SettingsLinkRow
          title={t('settings.language')}
          value={currentLabel}
          onPress={onOpenLanguagePicker}
        />
      </SettingsGroup>
      {/* A tab in Arabic over an app in another language
          (`i18n/ArabicUiScope.tsx`). Nothing to offer an app that is
          Arabic already. The Hadith tab has its own language, in
          Settings › Hadith, and the footer says so. */}
      {settings.language !== 'ar' ? (
        <SettingsGroup
          title={t('settings.arabicPagesTitle', 'Pages in Arabic')}
          footer={t('settings.arabicPagesHelp', {
            defaultValue:
              'Shows that tab and its pages in Arabic, right to left, while the rest of the app stays in your language. The translations you read are not changed. For Hadith, choose Arabic in Settings › Hadith › Hadith language.',
          })}>
          <SettingsToggleRow
            testID="settings-quran-in-arabic"
            title={t('nav.quran')}
            value={settings.quranInArabic === true}
            onValueChange={quranInArabic => update({ quranInArabic })}
          />
          <SettingsToggleRow
            testID="settings-dhikr-in-arabic"
            title={t('nav.dhikr')}
            value={settings.dhikrInArabic === true}
            onValueChange={dhikrInArabic => update({ dhikrInArabic })}
          />
        </SettingsGroup>
      ) : null}
    </>
  );
}

export const LanguageCard = memo(LanguageCardImpl);
