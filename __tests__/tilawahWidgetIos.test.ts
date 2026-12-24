/**
 * The Tilawah widget on the iPhone and iPad: Android's card and controls,
 * drawn by WidgetKit, with buttons iOS runs in the app.
 *
 * Held here is what fails without a sound: a control one side knows and the
 * other does not, a field written under a name nobody reads, a button whose
 * type is not in the app (iOS then runs it in the widget, where there is no
 * player), and an app that is asleep again before the recitation starts.
 */
import { readFileSync } from 'fs';
import path from 'path';
import { Platform } from 'react-native';

const read = (p: string) => readFileSync(path.join(__dirname, '..', p), 'utf8');
const card = read('ios/Contract/TilawahCard.swift');
const widget = read('ios/PrayerWidgetExtension/TilawahWidget.swift');
const bridge = read('ios/PrayerApp/TilawahWidgetBridge.swift');
const store = read('ios/PrayerApp/MihrabCarPlay.swift');
const pbx = read('ios/PrayerApp.xcodeproj/project.pbxproj');

const mockStatus = { active: null as null | { surah: number; ayah: number }, playing: false, loading: false };
const mockHeard = new Set<() => void>();
jest.mock('../src/quran/audio/playback', () => ({
  getPlaybackStatus: () => mockStatus,
  isListening: () => false,
  subscribePlayback: (f: () => void) => {
    mockHeard.add(f);
    return () => mockHeard.delete(f);
  },
}));
jest.mock('../src/widget/tilawahWidgetTask', () => ({ tilawahWidgetTask: jest.fn(async () => undefined) }));
const mockNative = { setIosTilawahWidget: jest.fn(async (_json: string) => undefined) };
jest.mock('../src/native/PrayerWidget', () => ({ getPrayerWidgetModule: () => mockNative }));
const mockFinished = jest.fn(async (_id: string) => undefined);
jest.mock('../src/native/MihrabCarPlay', () => ({ carPlayAvailable: true, MihrabCarPlay: { finished: (id: string) => mockFinished(id) } }));

import { handleCarPlayRequest } from '../src/car/carPlay';
import { _resetTilawahWidgetForTests, publishTilawahWidget, tilawahWidgetState } from '../src/widget/tilawahWidget';

const turn = () => new Promise<void>(r => setImmediate(r));

describe('the card', () => {
  const was = Platform.OS;
  beforeEach(() => {
    (Platform as { OS: string }).OS = 'ios';
    _resetTilawahWidgetForTests();
    jest.clearAllMocks();
  });
  afterEach(() => {
    (Platform as { OS: string }).OS = was;
  });

  it('is written once for each change, and again after a tap, over the guess', async () => {
    await publishTilawahWidget();
    await publishTilawahWidget();
    expect(mockNative.setIosTilawahWidget).toHaveBeenCalledTimes(1);
    expect(JSON.parse(mockNative.setIosTilawahWidget.mock.calls[0][0])).toEqual(tilawahWidgetState());
    await publishTilawahWidget({ always: true });
    expect(mockNative.setIosTilawahWidget).toHaveBeenCalledTimes(2);
    expect(read('src/widget/tilawahWidgetTask.ts')).toContain('publishTilawahWidget({ always: true })');
  });

  it('is read by the names it is written with', () => {
    const { v: _v, labels, ...fields } = tilawahWidgetState();
    for (const name of [...Object.keys(fields), 'labels']) expect(card).toContain(`o["${name}"]`);
    for (const name of Object.keys(labels).filter(l => l !== 'open')) expect(widget).toContain(`("${name}", "widget_tilawah_`);
  });
});

describe('the buttons', () => {
  it('are controls the app knows', () => {
    const names = /enum TilawahControl[^{]*\{\s+case ([^\n]+)/.exec(card)![1].split(', ');
    const task = read('src/widget/tilawahWidgetTask.ts');
    expect(names).toEqual(['play', 'prevSurah', 'nextSurah', 'prevAyah', 'nextAyah', 'shuffle']);
    for (const name of names) expect(task).toContain(`case '${name}':`);
  });

  it('run in the app: an audio intent, whose type is in both targets', () => {
    expect(card).toContain('struct TilawahControlIntent: AudioPlaybackIntent');
    expect(pbx.match(/TilawahCard\.swift in Sources \*\/ = \{isa = PBXBuildFile/g)).toHaveLength(2);
    expect(pbx.match(/TilawahWidgetBridge\.swift in Sources \*\/ = \{isa = PBXBuildFile/g)).toHaveLength(1);
    expect(pbx.match(/TilawahWidget\.swift in Sources \*\/ = \{isa = PBXBuildFile/g)).toHaveLength(1);
    expect(read('ios/PrayerApp/AppDelegate.swift')).toContain('TilawahWidgetBridge.start()');
    expect(bridge).toContain('CarPlayStore.shared.ask(["action": "control", "control": control.rawValue])');
  });

  it('are waited for, but never past what iOS allows', () => {
    const patience = Number(/patience: TimeInterval = (\d+)/.exec(store)![1]);
    expect(patience).toBeLessThan(30);
    expect(store).toMatch(/asked\.removeValue\(forKey: id\)\?\.resume\(\)/); // once, whoever is first
  });

  it('are done when the recitation is loaded, and a pause meanwhile is not kept waiting', async () => {
    mockStatus.loading = true;
    await handleCarPlayRequest({ action: 'control', control: 'play', id: 'a' });
    await turn();
    expect(mockFinished).not.toHaveBeenCalled();
    let paused = false;
    await handleCarPlayRequest({ action: 'control', control: 'play' }).then(() => {
      paused = true;
    });
    expect(paused).toBe(true);
    mockStatus.loading = false;
    mockHeard.forEach(f => f());
    await turn();
    expect(mockFinished).toHaveBeenCalledWith('a');
    expect(mockHeard.size).toBe(0);
  });
});

it('is in the gallery on the iPhone and iPad, and not on the Mac, where its buttons would have no player', () => {
  expect(read('ios/PrayerWidgetExtension/PrayerWidgetExtension.swift')).toMatch(
    /#if !targetEnvironment\(macCatalyst\)\s+TilawahWidget\(\)\s+#endif/,
  );
  expect(widget).toContain('.supportedFamilies([.systemSmall, .systemMedium])');
  expect(widget).toContain('URL(string: "mihrab://tilawah")');
});
