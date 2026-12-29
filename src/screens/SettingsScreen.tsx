/**
 * Settings — the index.
 *
 * It used to be twelve cards in one scroll, which is a page you read
 * rather than a page you use: finding one toggle meant remembering
 * roughly how far down it lived and swiping until it appeared. Seven
 * rows fit on a screen, and a screen you can take in at a glance is one
 * you can navigate from memory the second time.
 *
 * Each row is a section, each section is a pushed route, and the list of
 * them lives in `settings/subpages.tsx` so the index and the navigator
 * cannot disagree about which sections exist. The pages themselves own
 * their modals now — twelve cards' worth of picker state used to sit on
 * this one screen, with nothing to say which card would open which.
 *
 * The index is not a tab: it is pushed from the cog on Today, in the same
 * frame as every section under it (`SettingsPage`), and back goes to
 * Today.
 *
 * In a wide window it is a column beside the page that is open
 * (`SettingsPage`), and opened by itself it has its first section beside it.
 */
import { useMemo } from 'react';
import { NavigationRouteContext, useNavigation, useRoute, type NavigationProp } from '@react-navigation/native';
import type { RootStackParamList } from '../navigation/types';
import { useSplit } from '../responsive/wideLayout';
import { SettingsIndex } from './settings/SettingsIndex';
import { SettingsPage } from './settings/SettingsPage';
import { SETTINGS_SUBPAGES } from './settings/subpages';

export function SettingsScreen() {
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  const split = useSplit();
  if (split.on) return <FirstSection />;
  return (
    <SettingsPage>
      <SettingsIndex onPick={route => navigation.navigate(route as never)} />
    </SettingsPage>
  );
}

/** The first section, as its own route would draw it. */
function FirstSection() {
  const route = useRoute();
  const first = SETTINGS_SUBPAGES[0];
  const as = useMemo(() => ({ ...route, name: first?.route ?? route.name }), [route, first]);
  if (!first) return null;
  const Page = first.getComponent();
  return (
    <NavigationRouteContext.Provider value={as}>
      <Page />
    </NavigationRouteContext.Provider>
  );
}
