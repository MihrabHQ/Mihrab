/**
 * The Log's graph is parked at the end the layout gives it, not at the one a
 * late scroll event still describes.
 *
 * On a 411 dp Android phone (30 December 2026) three openings of the Log in
 * four showed the graph nine days short of today: its days are drawn a little
 * wider once its width is known, and an event from before that came after the
 * new width and put the old one back.
 */
import { act, create } from '../jest/tree';
import { useHistoryScroll } from '../src/practice/useHistoryScroll';

const VIEW = 326;
const NARROW = 2970;
const WIDE = 3270;

it('parks on today though an event brings the old width after the new one', async () => {
  jest.useFakeTimers();
  const scrollTo = jest.fn();
  let hook!: ReturnType<typeof useHistoryScroll>;
  function Strip() {
    hook = useHistoryScroll({ columns: 77, columnWidth: 14, rtl: false });
    return null;
  }
  let tree!: ReturnType<typeof create>;
  await act(async () => {
    tree = create(<Strip />);
  });
  (hook.scrollRef as { current: unknown }).current = { scrollTo };
  const event = (x: number, content: number) =>
    ({ nativeEvent: { contentOffset: { x, y: 0 }, contentSize: { width: content, height: 100 }, layoutMeasurement: { width: VIEW, height: 100 } } }) as never;
  hook.onContentSizeChange(NARROW);
  hook.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: VIEW, height: 100 } } } as never);
  hook.onContentSizeChange(WIDE);
  hook.onScroll(event(NARROW - VIEW, NARROW));
  jest.runAllTimers();
  expect(scrollTo).toHaveBeenLastCalledWith({ x: WIDE - VIEW, animated: false });
  await act(async () => tree.unmount());
  jest.useRealTimers();
});
