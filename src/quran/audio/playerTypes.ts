/**
 * What a player says and is told, in the words the listen logic was written
 * in: states, events, repeat modes, the buttons, and a track.
 *
 * They were react-native-track-player's own, imported from it, and Android
 * carried the library for its words long after it had stopped playing
 * through it. They are written out here once, for both players and the
 * desktop's. `__tests__/playerTypes.test.ts` holds them to the library's
 * while iPhone and the Mac still play through that; its Swift takes the
 * buttons and the repeat modes by these very values.
 */
export const State = {
  None: 'none',
  Ready: 'ready',
  Playing: 'playing',
  Paused: 'paused',
  Stopped: 'stopped',
  Loading: 'loading',
  Buffering: 'buffering',
  Error: 'error',
  Ended: 'ended',
} as const;
export type State = (typeof State)[keyof typeof State];

export const Event = {
  PlaybackState: 'playback-state',
  PlaybackError: 'playback-error',
  PlaybackQueueEnded: 'playback-queue-ended',
  PlaybackActiveTrackChanged: 'playback-active-track-changed',
  PlaybackProgressUpdated: 'playback-progress-updated',
  RemotePlay: 'remote-play',
  RemotePause: 'remote-pause',
  RemoteStop: 'remote-stop',
  RemoteNext: 'remote-next',
  RemotePrevious: 'remote-previous',
  RemoteSeek: 'remote-seek',
  RemoteDuck: 'remote-duck',
} as const;

export const RepeatMode = { Off: 0, Track: 1, Queue: 2 } as const;
export type RepeatMode = (typeof RepeatMode)[keyof typeof RepeatMode];

/** The buttons iOS is asked to show. */
export const Capability = {
  Play: 'play',
  Pause: 'pause',
  Stop: 'stop',
  SeekTo: 'seek',
  SkipToNext: 'next',
  SkipToPrevious: 'previous',
} as const;

/** One entry of the queue: the file, what the lock screen says of it, and the app's own fields beside them. */
export type Track = {
  url: string | number;
  title?: string;
  album?: string;
  artist?: string;
  artwork?: string | number;
  duration?: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
};

export type Progress = { position: number; duration: number; buffered: number };

/** Each event with what it carries. */
export type EventPayloads = {
  'playback-state': { state: State; error?: { code: string; message: string } };
  'playback-error': { code: string; message: string };
  'playback-queue-ended': { track: number; position: number };
  'playback-active-track-changed': { index?: number; track?: Track; lastIndex?: number; lastTrack?: Track; lastPosition: number };
  'playback-progress-updated': Progress & { track: number };
  'remote-play': undefined;
  'remote-pause': undefined;
  'remote-stop': undefined;
  'remote-next': undefined;
  'remote-previous': undefined;
  'remote-seek': { position: number };
  'remote-duck': { paused: boolean; permanent: boolean };
};

/** The calls the listen logic makes, whichever player answers them. */
export type AudioPlayer = {
  registerPlaybackService(factory: () => () => Promise<void>): void;
  setupPlayer(options?: object): Promise<void>;
  updateOptions(options?: object): Promise<void>;
  addEventListener<E extends keyof EventPayloads>(event: E, listener: (payload: EventPayloads[E]) => void): { remove(): void };
  add(tracks: Track | Track[], insertBeforeIndex?: number): Promise<number | void>;
  remove(indexOrIndexes: number | number[]): Promise<void>;
  reset(): Promise<void>;
  play(): Promise<void>;
  pause(): Promise<void>;
  stop(): Promise<void>;
  seekTo(seconds: number): Promise<void>;
  skip(index: number, initialPosition?: number): Promise<void>;
  skipToNext(): Promise<void>;
  setRate(rate: number): Promise<void>;
  getRate(): Promise<number>;
  setRepeatMode(mode: RepeatMode): Promise<unknown>;
  getRepeatMode(): Promise<number>;
  getQueue(): Promise<Track[]>;
  getTrack(index: number): Promise<Track | undefined>;
  getActiveTrack(): Promise<Track | undefined>;
  getActiveTrackIndex(): Promise<number | undefined>;
  getProgress(): Promise<Progress>;
  getPlaybackState(): Promise<{ state: State }>;
};
