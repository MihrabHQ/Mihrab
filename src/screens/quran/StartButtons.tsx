/**
 * What has not been begun: a khatmah, and hifz. The first cards of the shelf
 * (`QuranShelf`), one of them once the other runs, none when both do.
 *
 * Starting a khatmah is a sheet over the tab (`StartKhatmahSheet`); it is
 * here too that mihrab://khatmah arrives.
 */
import { useEffect, useState } from 'react';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { useAppPalette } from '../../hooks/useAppPalette';
import type { MainTabParamList, RootStackParamList } from '../../navigation/types';
import { HIFZ_COLOR } from '../../quran/hifz';
import { activeKhatmah } from '../../quran/khatmahProgress';
import { useQuranHifz, useQuranState } from '../../quran/quranState';
import { HifzIcon, QuranBookIcon } from '../../theme/icons';
import { ShelfTile } from './ShelfTile';
import { StartKhatmahSheet } from './StartKhatmahSheet';

export function StartButtons({ width }: { width: number }) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const running = activeKhatmah(useQuranState()) != null;
  const holds = (useQuranHifz()?.portions.length ?? 0) > 0;
  const [starting, setStarting] = useState(false);
  // mihrab://khatmah: once, and the ask is taken off the route, so that the
  // same link opens it again. Over a running plan there is nothing to start,
  // nor is the sheet kept waiting for that plan to end.
  const asked = useRoute<RouteProp<MainTabParamList, 'QuranTab'>>().params?.khatmah === 'start';
  useEffect(() => {
    if (!asked) return;
    setStarting(!running);
    (navigation as unknown as { setParams: (p: MainTabParamList['QuranTab']) => void }).setParams({ khatmah: undefined });
  }, [asked, navigation, running]);
  // A plan that came by sync while the sheet was open.
  useEffect(() => {
    if (running) setStarting(false);
  }, [running]);

  if (running && holds) return null;
  const khatmah = t('quran.startKhatmah', 'Start a khatmah');
  const hifz = t('hifz.start', 'Start hifz');
  return (
    <>
      {running ? null : (
        <ShelfTile
          width={width}
          icon={<QuranBookIcon color={palette.accentSolid} size={16} />}
          title={khatmah}
          text={t('home.startKhatmahHint', 'The whole Qurʼan, at your pace')}
          textLines={2}
          label={khatmah}
          onPress={() => setStarting(true)}
        />
      )}
      {holds ? null : (
        <ShelfTile
          width={width}
          icon={<HifzIcon color={HIFZ_COLOR} size={16} />}
          title={hifz}
          text={t('hifz.doorSub', 'What you know by heart')}
          textLines={2}
          label={`${hifz} — ${t('hifz.doorSub', 'What you know by heart')}`}
          onPress={() => navigation.navigate('Hifz')}
        />
      )}
      {/* Mounted only while it is open: it seeds its days as it mounts. */}
      {starting && !running ? <StartKhatmahSheet onClose={() => setStarting(false)} /> : null}
    </>
  );
}
