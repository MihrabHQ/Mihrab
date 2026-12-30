/**
 * What can be downloaded and is not here: Settings › Downloads listed what a
 * device had, the readings and card photographs, and said "nothing yet" to a
 * reader who had come to get the hadith, a book, a reciter or the word
 * meanings. Each leads to where it is chosen; the word meanings are one
 * download, so they start here.
 */
import { useEffect, useState } from 'react';
import { StackActions, useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { IS_WEB_APP } from '../../config/webApp';
import type { RootStackParamList } from '../../navigation/types';
import { SettingsGroup, SettingsNavRow } from './SettingsGroup';
import { queueQuranDownload } from '../../quran/quranDownloadManager';
import { hasWordStudyFiles } from '../../quran/wordStudy/wordStudyStore';

export function MoreToDownload() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const [words, setWords] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    void hasWordStudyFiles().then(here => {
      if (live) setWords(here);
    });
    return () => {
      live = false;
    };
  }, []);
  if (IS_WEB_APP) return null;
  const hadith = (view: 'learn' | 'library') => navigation.dispatch(StackActions.popTo('Home', { screen: 'HadithTab', params: { view } }));
  return (
    <SettingsGroup title={t('downloads.moreTitle')}>
      <SettingsNavRow
        title={t('quran.listenTitle', 'Tilawah')}
        subtitle={t('downloads.moreReciter')}
        onPress={() => navigation.dispatch(StackActions.push('QuranListen' satisfies keyof RootStackParamList))}
      />
      {words === false ? (
        <SettingsNavRow
          title={t('downloads.wordStudy')}
          subtitle={t('wordStudy.offerBody')}
          onPress={() => {
            setWords(null);
            queueQuranDownload({ kind: 'wordStudy' });
          }}
        />
      ) : null}
      <SettingsNavRow title={t('nav.hadith')} subtitle={t('find.learnHadith')} onPress={() => hadith('learn')} />
      <SettingsNavRow title={t('hadith.library.tab')} subtitle={t('find.library')} onPress={() => hadith('library')} />
    </SettingsGroup>
  );
}
