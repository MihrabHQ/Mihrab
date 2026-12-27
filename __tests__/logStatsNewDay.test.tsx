/** The Log left open over midnight: its graph ends on the new day, with nothing logged to make it look again. */
import { act, create, type ReactTestRenderer } from '../jest/tree';
import { useLogStats } from '../src/screens/log/useLogStats';

type Stats = ReturnType<typeof useLogStats>;
const none = { entries: [], fasts: [], sunnah: {}, excused: () => false };

function lastDrawn(stats: Stats) {
  const days = stats.stripDays.filter(d => !d.future).map(d => d.key);
  return days[days.length - 1];
}

test('the graph moves on with the day', () => {
  let seen: Stats | undefined;
  function Log({ today }: { today: string }) {
    seen = useLogStats({ ...none, selected: today, today });
    return null;
  }
  let tree: ReactTestRenderer;
  act(() => {
    tree = create(<Log today="2026-12-26" />);
  });
  expect(lastDrawn(seen!)).toBe('2026-12-26');
  act(() => tree.update(<Log today="2026-12-27" />));
  expect(lastDrawn(seen!)).toBe('2026-12-27');
});
