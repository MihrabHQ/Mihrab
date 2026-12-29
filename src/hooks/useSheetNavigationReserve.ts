import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { buttonNavigationHeight, isButtonNavigation } from '../native/SystemTheme';

/**
 * What a sheet in a <Modal> keeps clear of the system's navigation at its foot.
 *
 * A Modal is a window of its own, and Android's back, home and recents are
 * back over it whatever the screen under it does with them. The muṣḥaf puts
 * them away (`navigationBarHidden`), so its insets said nothing was there, and
 * the ayah sheet's last rows lay under the buttons. Held on its side, the
 * buttons are at the end of the long edge.
 *
 * On a screen that is not a sheet: `useSystemNavigationReserve`
 * (navigation/tabBarInset.ts).
 */
export function useSheetNavigationReserve(): number {
  const inset = useSafeAreaInsets().bottom;
  const { width, height } = useWindowDimensions();
  // Asked at each drawing of a sheet, which is when one opens.
  return height > width && isButtonNavigation() ? Math.max(inset, buttonNavigationHeight()) : inset;
}
