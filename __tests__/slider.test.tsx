/**
 * The slider's maths in both directions (docs/daily-cards-plan.md §4.7,
 * §12.12: "Slider maths in LTR and RTL" is a jest check).
 */
import React from 'react';
import { act, create } from 'react-test-renderer';

import { keyDirection, positionOf, shadedRects, Slider, valueAt, slides, taps } from '../src/components/Slider';
import { readFileSync } from 'fs';
import { join } from 'path';

const colors = { track: '#333333', fill: '#999999', thumb: '#ffffff', shade: '#000000', label: '#888888' };

describe('the maths', () => {
  it('runs from the start side: left in LTR, right in RTL', () => {
    expect(valueAt(0, 200, false)).toBe(0);
    expect(valueAt(200, 200, false)).toBe(1);
    expect(valueAt(0, 200, true)).toBe(1);
    expect(valueAt(200, 200, true)).toBe(0);
    expect(valueAt(50, 200, true)).toBe(0.75);
  });
  it('clamps a drag past either end, and answers 0 before the track is measured', () => {
    expect(valueAt(-30, 200, false)).toBe(0);
    expect(valueAt(260, 200, false)).toBe(1);
    expect(valueAt(10, 0, false)).toBe(0);
  });
  it('puts a value where a touch there would read it, in both directions', () => {
    for (const rtl of [false, true]) {
      for (const v of [0, 0.2, 0.5, 0.9, 1]) expect(valueAt(positionOf(v, 300, rtl), 300, rtl)).toBeCloseTo(v, 9);
    }
  });
  it('turns the arrow pointing toward the end side into an increase', () => {
    expect(keyDirection('ArrowRight', false)).toBe(1);
    expect(keyDirection('ArrowLeft', false)).toBe(-1);
    expect(keyDirection('ArrowRight', true)).toBe(-1);
    expect(keyDirection('ArrowLeft', true)).toBe(1);
    expect(keyDirection('ArrowUp', true)).toBe(1);
    expect(keyDirection('a', false)).toBe(0);
  });
  it('flips the shaded stretches with the direction', () => {
    expect(shadedRects([[0, 0.25]], 200, false)).toEqual([[0, 50]]);
    expect(shadedRects([[0, 0.25]], 200, true)).toEqual([[150, 50]]);
  });
});

describe('the control', () => {
  function render(props: Partial<React.ComponentProps<typeof Slider>> = {}) {
    const onChange = jest.fn();
    const onRelease = jest.fn();
    let r!: ReturnType<typeof create>;
    act(() => {
      r = create(<Slider value={0.5} onChange={onChange} onRelease={onRelease} rtl={false} accessibilityLabel="Dim" colors={colors} {...props} />);
    });
    const box = r.root.findAll(n => n.props.accessibilityRole === 'adjustable')[0];
    return { box, onChange, onRelease };
  }

  it('steps with the screen reader, and settles where it is told to', () => {
    const { box, onChange } = render({ settle: v => (v > 0.52 ? 0.8 : v) });
    act(() => box.props.onAccessibilityAction({ nativeEvent: { actionName: 'increment' } }));
    expect(onChange).toHaveBeenLastCalledWith(0.8);
    act(() => box.props.onAccessibilityAction({ nativeEvent: { actionName: 'decrement' } }));
    expect(onChange).toHaveBeenLastCalledWith(0.45);
  });

  it('moves with the arrow keys the way the layout reads, and to its ends with Home and End', () => {
    const ltr = render();
    act(() => ltr.box.props.onKeyDown({ nativeEvent: { key: 'ArrowRight' } }));
    expect(ltr.onChange).toHaveBeenLastCalledWith(0.55);
    const rtl = render({ rtl: true });
    act(() => rtl.box.props.onKeyDown({ nativeEvent: { key: 'ArrowRight' } }));
    expect(rtl.onChange).toHaveBeenLastCalledWith(0.45);
    act(() => rtl.box.props.onKeyDown({ nativeEvent: { key: 'End' } }));
    expect(rtl.onChange).toHaveBeenLastCalledWith(1);
  });

  it('does nothing when disabled', () => {
    const { box, onChange } = render({ disabled: true });
    act(() => box.props.onAccessibilityAction({ nativeEvent: { actionName: 'increment' } }));
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('a slider in a page that scrolls', () => {
  it('takes a drag only once it is sideways: a scroll that begins on it is the page\'s', () => {
    expect(slides(0, 40)).toBe(false);
    expect(slides(5, 120)).toBe(false);
    expect(slides(20, 30)).toBe(false);
    expect(slides(4, 0)).toBe(false);
    expect(slides(12, 3)).toBe(true);
    expect(slides(-30, 10)).toBe(true);
  });

  it('reads a tap from the touch itself: short, and in one place', () => {
    expect(taps(2, 3, 120)).toBe(true);
    expect(taps(2, 30, 120)).toBe(false);
    expect(taps(2, 3, 900)).toBe(false);
  });

  it('does not claim the touch when it lands, except under a mouse', () => {
    const src = readFileSync(join(__dirname, '..', 'src/components/Slider.tsx'), 'utf8');
    expect(src).toContain("onStartShouldSetPanResponder: () => Platform.OS === 'web' && !latest.current.disabled");
    expect(src).toContain('onMoveShouldSetPanResponder: (_e, g) => !latest.current.disabled && slides(g.dx, g.dy)');
  });
});
