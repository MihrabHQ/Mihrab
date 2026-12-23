import * as React from 'react';
import { act } from 'react';
import { create } from 'react-test-renderer';
import { useLandscapeFullscreen } from '../src/quran/landscapeFullscreen';

/** A reader: holds fullscreen, asks for it the way the screen does. */
function setup(landscape: boolean, full = false) {
  const asked: boolean[] = [];
  let state = full;
  let tree!: ReturnType<typeof create>;
  function Reader({ land }: { land: boolean }) {
    const [f, setF] = React.useState(state);
    state = f;
    useLandscapeFullscreen(land, f, next => {
      const v = next ?? !f;
      asked.push(v);
      setF(v);
    });
    return null;
  }
  act(() => {
    tree = create(<Reader land={landscape} />);
  });
  return {
    asked,
    full: () => state,
    turn: (land: boolean) =>
      act(() => {
        tree.update(<Reader land={land} />);
      }),
  };
}

describe('landscape defaults to fullscreen', () => {
  it('goes fullscreen when turned on its side, and back to windowed upright', () => {
    const r = setup(false);
    expect(r.full()).toBe(false);
    r.turn(true);
    expect(r.full()).toBe(true);
    r.turn(false);
    expect(r.full()).toBe(false);
  });

  it('keeps upright fullscreen if it was fullscreen', () => {
    const r = setup(false, true);
    r.turn(true);
    expect(r.full()).toBe(true);
    expect(r.asked).toEqual([]);
    r.turn(false);
    expect(r.full()).toBe(true);
  });

  it('opens fullscreen when the reader opens on its side', () => {
    const r = setup(true);
    expect(r.full()).toBe(true);
    r.turn(false);
    expect(r.full()).toBe(false);
  });

  it('is one change with the turn: the page never sees landscape with the bars still on', () => {
    // It was asked for from an effect, behind the veil: the page was laid out
    // for one, given back, and laid out again for the other in plain view.
    const seen: string[] = [];
    function Page({ land, full }: { land: boolean; full: boolean }) {
      seen.push(`${land ? 'side' : 'upright'} ${full ? 'full' : 'bars'}`);
      return null;
    }
    function Reader({ land }: { land: boolean }) {
      const [full, setFull] = React.useState(false);
      useLandscapeFullscreen(land, full, setFull);
      return <Page land={land} full={full} />;
    }
    let tree!: ReturnType<typeof create>;
    act(() => {
      tree = create(<Reader land={false} />);
    });
    act(() => tree.update(<Reader land />));
    act(() => tree.update(<Reader land={false} />));
    expect(seen).toEqual(['upright bars', 'side full', 'upright bars']);
  });

  it('leaving fullscreen on its side holds for that turn only', () => {
    let set!: (v: boolean) => void;
    let full = false;
    function Reader({ land }: { land: boolean }) {
      const [f, setF] = React.useState(false);
      set = setF;
      full = f;
      useLandscapeFullscreen(land, f, setF);
      return null;
    }
    let tree!: ReturnType<typeof create>;
    act(() => {
      tree = create(<Reader land={false} />);
    });
    act(() => tree.update(<Reader land />));
    act(() => set(false));
    expect(full).toBe(false);
    act(() => tree.update(<Reader land={false} />));
    expect(full).toBe(false);
    act(() => tree.update(<Reader land />));
    expect(full).toBe(true);
  });

  it('does nothing without a turn', () => {
    const r = setup(false);
    r.turn(false);
    r.turn(false);
    expect(r.asked).toEqual([]);
  });
});
