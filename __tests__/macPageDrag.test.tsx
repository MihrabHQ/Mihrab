/**
 * On a Mac a held drag across the muṣḥaf page turns it (WordReaderSurface).
 *
 * Reported from a Mac: with the word reader on, a drag that began with the
 * pointer resting on the page did not turn it — the hold took the drag,
 * paused the recitation and read a word — so turning pages back and forth
 * paused the recitation at a different ayah each time.
 */
import React from 'react';
import { act, create } from 'react-test-renderer';
import { isPageDrag, pageDragAction } from '../src/quran/WordReaderSurface';
import { turnPageFromGesture, useKeyPaging } from '../src/quran/useKeyPaging';

describe('isPageDrag', () => {
  const W = 600; // a page; a quarter of it is 150

  it('is a turn once the drag has crossed a quarter of the page, mostly sideways', () => {
    expect(isPageDrag(150, 0, W)).toBe(true);
    expect(isPageDrag(-200, 40, W)).toBe(true);
  });

  it('is reading while it stays short of that', () => {
    expect(isPageDrag(149, 0, W)).toBe(false);
    expect(isPageDrag(40, 2, W)).toBe(false); // the next word along a line
  });

  it('is reading when the drag runs down the page', () => {
    expect(isPageDrag(160, 100, W)).toBe(false);
    expect(isPageDrag(0, 300, W)).toBe(false);
  });

  it('never asks for less than 60 points, however narrow the page', () => {
    expect(isPageDrag(59, 0, 100)).toBe(false);
    expect(isPageDrag(60, 0, 100)).toBe(true);
  });

  it('turns to the next page when the page is dragged right, as the pager does', () => {
    expect(pageDragAction(200)).toBe('forward');
    expect(pageDragAction(-200)).toBe('back');
  });
});

describe('turnPageFromGesture', () => {
  function Reader({ onForward, onBack }: { onForward: () => void; onBack: () => void }) {
    useKeyPaging(onForward, onBack);
    return null;
  }

  it('is nothing while no reader is bound', () => {
    expect(turnPageFromGesture('forward')).toBe(false);
  });

  it('turns the bound reader the way the keys do, and stops when it goes', () => {
    const onForward = jest.fn();
    const onBack = jest.fn();
    let tree: ReturnType<typeof create> | undefined;
    act(() => {
      tree = create(<Reader onForward={onForward} onBack={onBack} />);
    });
    expect(turnPageFromGesture('forward')).toBe(true);
    expect(turnPageFromGesture('back')).toBe(true);
    expect(onForward).toHaveBeenCalledTimes(1);
    expect(onBack).toHaveBeenCalledTimes(1);
    act(() => tree!.unmount());
    expect(turnPageFromGesture('forward')).toBe(false);
    expect(onForward).toHaveBeenCalledTimes(1);
  });
});
