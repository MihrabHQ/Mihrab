/**
 * The app's icon as a choice (`MihrabAppIcon`; AppIconModule.kt). Android
 * only for now: absent elsewhere → null, and Settings offers no icons.
 */
import { Platform } from 'react-native';
import NativeMihrabAppIcon from './specs/NativeMihrabAppIcon';
import { nativeModule } from './nativeModule';

export type NativeAppIcon = {
  current(): Promise<string>;
  available(): Promise<string[]>;
  set(id: string): Promise<void>;
};

export const MihrabAppIcon: NativeAppIcon | null =
  Platform.OS === 'android'
    ? ((nativeModule(NativeMihrabAppIcon, 'MihrabAppIcon') as NativeAppIcon | undefined) ?? null)
    : null;
