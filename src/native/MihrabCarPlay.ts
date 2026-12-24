/**
 * CarPlay's native side (ios/PrayerApp/MihrabCarPlay.swift): the documents
 * the car's lists are drawn from go in, and what the car asks for comes
 * out. Absent everywhere but iOS, where every call is then a no-op.
 */
import { NativeEventEmitter, Platform } from 'react-native';
import NativeMihrabCarPlay from './specs/NativeMihrabCarPlay';
import { nativeModule } from './nativeModule';

/**
 * A row pressed (`playId`), or one of the playing screen's buttons (`control`).
 * With an `id`, it is waited for: the Tilawah widget's buttons, told by `finished`.
 */
export type CarPlayRequest = {
  action?: string;
  mediaId?: string;
  control?: string;
  id?: string;
};

type Native = {
  setCatalogue(json: string | null): Promise<void>;
  setError(message: string | null): Promise<void>;
  setShuffle(on: boolean): Promise<void>;
  takePending(): Promise<CarPlayRequest[]>;
  finished?(id: string): Promise<void>;
};

const native =
  Platform.OS === 'ios'
    ? (nativeModule(NativeMihrabCarPlay, 'MihrabCarPlay') as Native | undefined)
    : undefined;

export const carPlayAvailable = native != null;

export const MihrabCarPlay = {
  setCatalogue: (json: string | null): Promise<void> => native?.setCatalogue(json) ?? Promise.resolve(),
  setError: (message: string | null): Promise<void> => native?.setError(message) ?? Promise.resolve(),
  setShuffle: (on: boolean): Promise<void> => native?.setShuffle(on) ?? Promise.resolve(),
  /** What the car asked for before this JavaScript was listening, oldest first. */
  takePending: (): Promise<CarPlayRequest[]> => native?.takePending() ?? Promise.resolve([]),
  /** The request with this `id` is done. */
  finished: (id: string): Promise<void> => native?.finished?.(id) ?? Promise.resolve(),
  /** Every request from now on. Returns the way to stop. */
  onRequest(heard: (request: CarPlayRequest) => void): () => void {
    if (!native) return () => {};
    const sub = new NativeEventEmitter(native as never).addListener('MihrabCarPlayRequest', (e: unknown) =>
      heard((e as CarPlayRequest | undefined) ?? {}),
    );
    return () => sub.remove();
  },
};
