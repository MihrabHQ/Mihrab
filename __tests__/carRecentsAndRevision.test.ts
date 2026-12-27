/**
 * Android Auto: what was last played from the car, and all of today's
 * revision as one thing to play.
 */
jest.mock('react-native-mmkv', () => require('../jest/noFastStore'));
import AsyncStorage from '@react-native-async-storage/async-storage';
import { readFileSync } from 'fs';
import path from 'path';
import { carHifzToday, carTree, TAB_LISTEN } from '../src/car/carCatalogue';
import { CAR_ID_HIFZ_TODAY, CAR_ID_RESUME, CAR_ID_SHUFFLE, parseCarMediaId } from '../src/car/carIds';
import {
  CAR_RECENTS_KEY,
  CAR_RECENTS_MAX,
  _resetCarRecentsForTests,
  coerceCarRecents,
  getCarRecents,
  loadCarRecents,
  noteCarPlayed,
  subscribeCarRecents,
} from '../src/car/carRecents';

const read = (p: string) => readFileSync(path.join(__dirname, '..', p), 'utf8');
const NOW = new Date(2026, 11, 11, 10, 0, 0);

beforeEach(async () => {
  _resetCarRecentsForTests();
  await AsyncStorage.clear();
});

describe('recently played', () => {
  it('keeps choices of what to hear, newest first, each once', () => {
    noteCarPlayed('s:18');
    noteCarPlayed('j:30');
    noteCarPlayed('p:2:255-2:255');
    noteCarPlayed('s:18');
    expect(getCarRecents()).toEqual(['s:18', 'p:2:255-2:255', 'j:30']);
  });

  it('does not list the controls among the rows, or what is not an id', () => {
    for (const id of [CAR_ID_RESUME, CAR_ID_SHUFFLE, CAR_ID_HIFZ_TODAY, 'r:husary', 'nonsense', '', null, undefined]) {
      noteCarPlayed(id);
    }
    expect(getCarRecents()).toEqual([]);
  });

  it('is a handful', () => {
    for (let s = 1; s <= CAR_RECENTS_MAX + 3; s++) noteCarPlayed(`s:${s}`);
    expect(getCarRecents()).toHaveLength(CAR_RECENTS_MAX);
    expect(getCarRecents()[0]).toBe(`s:${CAR_RECENTS_MAX + 3}`);
  });

  it('is kept on the phone and read back, with what was played meanwhile on top', async () => {
    noteCarPlayed('s:36');
    await loadCarRecents();
    await new Promise<void>(r => setImmediate(r));
    expect(JSON.parse((await AsyncStorage.getItem(CAR_RECENTS_KEY))!)).toEqual(['s:36']);
    _resetCarRecentsForTests();
    await AsyncStorage.setItem(CAR_RECENTS_KEY, JSON.stringify(['s:36', 'j:2', 'bad', 's:36']));
    noteCarPlayed('s:67');
    await loadCarRecents();
    expect(getCarRecents()).toEqual(['s:67', 's:36', 'j:2']);
  });

  it('reads nothing from what is not a list', () => {
    expect(coerceCarRecents({ a: 1 })).toEqual([]);
    expect(coerceCarRecents(['s:1', 5, 'r:husary', 's:1'])).toEqual(['s:1']);
  });

  it('tells whoever is listening when it changes, and not when it does not', () => {
    const heard = jest.fn();
    const stop = subscribeCarRecents(heard);
    noteCarPlayed('s:2');
    noteCarPlayed('s:2');
    expect(heard).toHaveBeenCalledTimes(1);
    stop();
    noteCarPlayed('s:3');
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it('is listed under Tilawah with the titles the rows have elsewhere, after shuffle', () => {
    expect(carTree(NOW).nodes[TAB_LISTEN].some(r => r.g === 'Recently played')).toBe(false);
    noteCarPlayed('s:18');
    noteCarPlayed('j:30');
    const listen = carTree(NOW).nodes[TAB_LISTEN];
    const recent = listen.filter(r => r.g === 'Recently played');
    expect(recent.map(r => r.id)).toEqual(['j:30', 's:18']);
    expect(recent[0].t).toBe('Juz 30');
    // A surah's row without the number it carries in the list of 114.
    expect(recent[1].t).toBe('Al-Kahf');
    for (const r of recent) expect(r.k).toBe('play');
    const shuffle = listen.findIndex(r => r.id === CAR_ID_SHUFFLE);
    expect(listen.indexOf(recent[0])).toBe(shuffle + 1);
  });

  it('is noted when a row is played from the car, and the catalogue follows it', () => {
    const task = read('src/car/carPlaybackTask.ts');
    expect(task).toMatch(/case 'playId':\s+await loadCarRecents\(\);\s+await playCarMediaId\(data\.mediaId\);\s+noteCarPlayed\(data\.mediaId\);/);
    expect(read('src/car/carCatalogue.ts')).toContain('subscribeCarRecents(schedule);');
  });
});

describe("all of today's revision", () => {
  it('has an id of its own', () => {
    expect(parseCarMediaId(CAR_ID_HIFZ_TODAY)).toEqual({ kind: 'hifzToday' });
  });

  it('is nothing for someone with no hifz plan, and no row is offered', () => {
    expect(carHifzToday(NOW)).toEqual([]);
    const tree = carTree(NOW);
    expect(Object.values(tree.nodes).flat().some(r => r.id === CAR_ID_HIFZ_TODAY)).toBe(false);
  });

  it('is offered first, and only when more than one portion is due', () => {
    const catalogue = read('src/car/carCatalogue.ts');
    expect(catalogue).toMatch(/if \(today\.shown\.length > 1\) \{\s+hifz\.push\(\{\s+id: CAR_ID_HIFZ_TODAY,/);
    expect(catalogue.indexOf('id: CAR_ID_HIFZ_TODAY,')).toBeLessThan(catalogue.indexOf('id: carHifzId('));
  });

  it('plays every portion in order as one queue, round and round, with no repeats or rests', () => {
    const task = read('src/car/carPlaybackTask.ts');
    expect(task).toMatch(/case 'hifzToday': \{\s+const due = carHifzToday\(\);\s+return due\.length > 0 \? playRanges\(due, \{ loop: true \}\) : carryOn\(\);/);
    const playback = read('src/quran/audio/playback.ts');
    const body = playback.slice(playback.indexOf('export async function playRanges('));
    expect(body.slice(0, 1400)).toContain('spans.flatMap(s => expandRange(s.from, s.to)).slice(0, MAX_QUEUE_TRACKS)');
    expect(body.slice(0, 1400)).toContain('await buildTracks(refs, reciterId, 0, null, false, 0);');
    expect(body.slice(0, 1400)).toContain('await setLoop(opts.loop === true);');
  });

  it('has its words, and "recently played", in all 13 languages', () => {
    for (const l of ['en', 'sv', 'ar', 'bn', 'de', 'es', 'fr', 'hi', 'id', 'ru', 'tr', 'ur', 'zh']) {
      const car = JSON.parse(read(`src/i18n/locales/${l}.json`)).car;
      for (const key of ['hifzAll', 'recent']) {
        expect(`${l}.${key}: ${typeof car[key] === 'string' && car[key].length > 0 && !car[key].includes('TODO')}`).toBe(
          `${l}.${key}: true`,
        );
      }
    }
  });
});
