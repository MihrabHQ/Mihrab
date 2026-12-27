/**
 * Which player each platform plays through, and that seams.ts keeps the joins
 * exactly where the player does not.
 */
const load = (file: string) => {
  let got!: { player: unknown; joinsInPlayer: boolean; own: unknown };
  jest.isolateModules(() => {
    const engine = jest.requireActual(`../src/quran/audio/${file}`);
    got = { ...engine, own: jest.requireActual('../src/quran/audio/mihrabPlayer').default };
  });
  return got;
};

const web = { play: () => {} };
jest.mock('mihrab-web-player', () => ({ __esModule: true, default: web, useProgress: () => {} }), { virtual: true });

it.each(['enginePlayer.ios.ts', 'enginePlayer.android.ts'])('%s: our own, which keeps the joins itself', file => {
  const e = load(file);
  expect(e.player).toBe(e.own);
  expect(e.joinsInPlayer).toBe(true);
});

it('the browser, Windows and Linux: the page’s own, with the joins from JavaScript', () => {
  const e = load('enginePlayer.ts');
  expect(e.player).toBe(web);
  expect(e.joinsInPlayer).toBe(false);
});
