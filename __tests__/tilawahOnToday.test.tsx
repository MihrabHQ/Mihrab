/**
 * Today's Tilawah side: the headphones on the hero, what turns the page over
 * and what turns it back.
 */
import { artGround } from '../src/screens/home/tilawah/artGround';
import { plainHero } from '../src/screens/home/plainHero';
import { luminance } from '../src/screens/home/skyModel';
import { PALETTE_STEPS, skyMoodFor } from '../src/theme/skyMoods';
import { HERO_SCENE_MIN } from '../src/screens/home/homeBudget';
import { PLAIN_CHIP_INSET } from '../src/screens/home/plainHero';
import { readFileSync } from 'fs';
import { join } from 'path';
import { StyleSheet, Text, View } from 'react-native';
import { act, create, type ReactTestRenderer } from '../jest/tree';

type StateEvent = { data: { state: { index: number; routes: { name: string }[] } } };
const mockListeners: Record<string, ((e?: StateEvent) => void)[]> = {};
let mockFocused = true;
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({
    isFocused: () => mockFocused,
    addListener: (type: string, fn: (e?: StateEvent) => void) => {
      (mockListeners[type] ??= []).push(fn);
      return () => {
        mockListeners[type] = mockListeners[type].filter(l => l !== fn);
      };
    },
  }),
}));
jest.mock('../src/hooks/useIsActive', () => ({ useIsActive: () => mockFocused }));
jest.mock('../src/hooks/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('../src/screens/home/tilawah/TodayTilawah', () => ({ TodayTilawah: () => null }));

import { HeroEyebrow } from '../src/screens/home/heroTodayParts';
import { revealRadius, TodayFlip } from '../src/screens/home/tilawah/TodayFlip';
import { TodayTilawah } from '../src/screens/home/tilawah/TodayTilawah';
import { artOf } from '../src/screens/home/tilawah/ReciterArt';
import { setTilawahView } from '../src/screens/home/tilawah/tilawahView';
import { RECITERS } from '../src/quran/audio/reciters';
import { styles } from '../src/screens/home/todayCardStyles';
import { SPACING } from '../src/theme/tokens';

const read = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8');
const tabs = (index: number): StateEvent => ({
  data: { state: { index, routes: [{ name: 'TodayTab' }, { name: 'QuranTab' }] } },
});

async function flip(enabled = true) {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <TodayFlip enabled={enabled} width={390} bottom={80} spot={{ x: 330, y: 240 }}>
        <Text>times</Text>
      </TodayFlip>,
    );
  });
  return tree;
}
const turned = (tree: ReactTestRenderer) => tree.root.findAllByType(TodayTilawah).length === 1;

describe('turning the page', () => {
  beforeEach(() => {
    mockFocused = true;
  });
  afterEach(async () => {
    await act(async () => setTilawahView(false));
  });

  it('opens on the prayer times, turns over, and keeps them mounted under it', async () => {
    const tree = await flip();
    expect(turned(tree)).toBe(false);
    await act(async () => setTilawahView(true));
    expect(turned(tree)).toBe(true);
    expect(tree.root.findAllByType(Text)).toHaveLength(1);
    await act(async () => setTilawahView(false));
    expect(turned(tree)).toBe(false);
    await act(async () => tree.unmount());
  });

  it('turns back when another tab is opened, not when a page is opened over it', async () => {
    const tree = await flip();
    await act(async () => setTilawahView(true));
    await act(async () => mockListeners.state.forEach(l => l(tabs(0))));
    expect(turned(tree)).toBe(true);
    await act(async () => mockListeners.state.forEach(l => l(tabs(1))));
    expect(turned(tree)).toBe(false);
    await act(async () => tree.unmount());
  });

  it("turns back on Today's own tab", async () => {
    const tree = await flip();
    await act(async () => setTilawahView(true));
    await act(async () => mockListeners.tabPress.forEach(l => l()));
    expect(turned(tree)).toBe(false);
    await act(async () => tree.unmount());
  });

  it('has one side while the setting is off', async () => {
    const tree = await flip(false);
    await act(async () => setTilawahView(true));
    expect(turned(tree)).toBe(false);
    await act(async () => tree.unmount());
  });
});

it('the circle it opens in reaches every corner, wherever the headphones are', () => {
  for (const [x, y] of [[346, 190], [30, 190], [195, 0], [-10, 900]] as const) {
    const r = revealRadius(x, y, 390, 760);
    for (const cx of [0, 390]) for (const cy of [0, 760]) expect(Math.hypot(cx - x, cy - y)).toBeLessThan(r);
  }
});

describe('the headphones on the hero', () => {
  const ink = { text: '#FFFFFF', muted: '#CCCCCC' } as never;
  const at = (tree: ReactTestRenderer, id: string) => {
    let node = tree.root.findByProps({ testID: id }).parent;
    while (node && StyleSheet.flatten(node.props.style)?.position !== 'absolute') node = node.parent;
    return node ? StyleSheet.flatten(node.props.style) : null;
  };
  async function eyebrow() {
    let tree!: ReactTestRenderer;
    await act(async () => {
      tree = create(
        <HeroEyebrow
          label="Fajr in"
          ink={ink}
          renderHelp={() => <View testID="heart" />}
          night={{ label: '27', onPress: () => {} } as never}
        />,
      );
    });
    return tree;
  }

  it('stand under the cog with the Qibla, in one place in every theme', () => {
    const hero = read('src/screens/home/HeroToday.tsx');
    expect(hero).toMatch(/\{qiblaPill\}\s*\{headphones\}/);
    // Clear of the band's foot at its lowest: the chips' 36 dp and their inset, less the block's rise.
    expect(PLAIN_CHIP_INSET - 4 + 36).toBeLessThanOrEqual(HERO_SCENE_MIN.compact);
    // On the page the row over them has sides, so the corner is the right one in every language.
    expect(hero).toContain("blockSide != null ? [styles.heroCornerRight, { right: cornerSide }] : { end: cornerSide }");
    expect(styles.heroCornerRight).toMatchObject({ direction: 'ltr' });
  });

  it('on the other side, under Minimal, the way into the reader is where the cog was', () => {
    const page = read('src/screens/home/tilawah/TodayTilawah.tsx');
    // The hero's row: the headphones, its gap, the cog.
    expect(read('src/screens/home/HeroToday.tsx')).toMatch(/\{renderTilawah\?\.\(inkRow\)\}\s*<View style=\{styles\.heroTopCog\}>/);
    expect(styles.heroTopRow).toMatchObject({ direction: 'ltr', gap: SPACING.md, alignItems: 'center' });
    expect(page).toContain('spot.x + TILAWAH_TOGGLE + SPACING.md');
    expect(page).toContain('{inCogs ? null : reader}');
  });

  it('on the other side, never over the surah\u2019s name: beside the reader\u2019s icon where the name begins under them', () => {
    const page = read('src/screens/home/tilawah/TodayTilawah.tsx');
    expect(page).toContain('const onName = spot != null && !besideCog && spot.x + TILAWAH_TOGGLE / 2 > width / 2 === rtl;');
    expect(page).toContain('byReader={onName && !wide && !low}');
    expect(page).toContain('spot={wide || onName || (low && !besideCog) ? null : spot}');
  });

  it('an odd night of Ramadan: the raised heart only where the band has room for it under them', async () => {
    const tree = await eyebrow();
    expect(at(tree, 'heart')).toMatchObject({ end: 0, bottom: '100%' });
    expect(read('src/screens/home/HeroToday.tsx')).toContain('const heartFits = !night || sceneH >= HEART_CLEAR;');
    await act(async () => tree.unmount());
  });

  it('draws no second player over it', () => {
    expect(read('src/navigation/TopActivity.tsx')).toContain('!OWN_PLAYER.has(name) && !tilawahOnToday');
  });

  it('stands on the theme\u2019s colour, or the hour\u2019s sky, and its words read on all of it', () => {
    const palette = { isDark: false, bg: '#FAF7F2', accentSolid: '#1F5F4A' };
    expect(artGround(palette, null).foot).toBe(plainHero(palette).color);
    const black = artGround({ isDark: true, bg: '#000000', accentSolid: '#7dd3fc' }, null);
    expect([black.top, black.foot, black.line]).toEqual(['#000000', '#000000', '#7dd3fc']);
    const ratio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    for (const variant of ['realistic', 'vibrant'] as const) {
      for (const passage of ['night', 'dawn', 'day', 'sunset', 'dusk'] as const) {
        for (let k = 0; k <= 10; k++) {
          const mood = skyMoodFor(passage, k / 10, PALETTE_STEPS, variant);
          const g = artGround(palette, mood);
          expect(g.dark).toBe(mood.isDark);
          for (const c of [g.top, g.mid, g.foot]) expect(ratio(luminance(c), luminance(g.ink.text))).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  it('gives every reciter an artwork of his own, the same each time', () => {
    const seen = RECITERS.map(r => JSON.stringify(artOf(r.id)));
    expect(seen).toEqual(RECITERS.map(r => JSON.stringify(artOf(r.id))));
    expect(new Set(seen).size).toBeGreaterThan(RECITERS.length * 0.7);
  });
});
