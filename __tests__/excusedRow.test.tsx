/**
 * The excused row's two states and the slot picker's limits, rendered
 * (docs/ramadan-excused-plan.md §4.6, T13).
 */
import * as React from 'react';
import { act } from 'react';
import { create, type ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';

jest.mock('../src/hooks/useAppPalette', () => ({
  useAppPalette: () => ({
    isDark: false,
    palette: {
      isDark: false,
      bg: '#FFFFFF',
      card: '#F5F5F5',
      text: '#111111',
      muted: '#666666',
      border: '#DDDDDD',
      accent: '#0F5132',
      accentBg: '#E7F0EB',
      accentSolid: '#0F5132',
      onAccent: '#FFFFFF',
      controlBg: '#EEEEEE',
      danger: '#B00020',
    },
  }),
}));
jest.mock('react-i18next', () => ({
  ...jest.requireActual('react-i18next'),
  useTranslation: () => ({
    t: (k: string, d?: unknown) => {
      if (typeof d === 'string') return d;
      const o = d as { defaultValue?: string; [k: string]: unknown } | undefined;
      let s = o?.defaultValue ?? k;
      for (const [key, v] of Object.entries(o ?? {})) s = s.replace(`{{${key}}}`, String(v));
      return s;
    },
    i18n: { language: 'en' },
  }),
}));
// The sheet's own chrome is not what is under test: its children are.
jest.mock('../src/responsive/ResponsiveModal', () => ({
  ResponsiveModal: ({ visible, children }: { visible: boolean; children: React.ReactNode }) =>
    visible ? children : null,
}));

import { ExcusedRow } from '../src/screens/log/ExcusedRow';
import { ExcusedSlotPicker } from '../src/screens/log/ExcusedSlotPicker';

function texts(r: ReactTestRenderer): string[] {
  return r.root.findAllByType(Text).map(t => [].concat(t.props.children as never).join(''));
}
const byId = (r: ReactTestRenderer, id: string) => r.root.find(n => n.props.testID === id && n.props.onPress !== undefined || n.props.testID === id && n.props.disabled !== undefined);

describe('the row', () => {
  const handlers = () => ({
    onStartNow: jest.fn(),
    onStartEarlier: jest.fn(),
    onEndNow: jest.fn(),
    onEndEarlier: jest.fn(),
  });

  it('off: "Excused from now" and "Started earlier…", nothing about an end', async () => {
    const h = handlers();
    let r!: ReactTestRenderer;
    await act(async () => {
      r = create(<ExcusedRow since={null} {...h} />);
    });
    expect(texts(r)).toEqual(['Excused from now', 'Started earlier…']);
    await act(async () => byId(r, 'excused-start-now').props.onPress());
    expect(h.onStartNow).toHaveBeenCalledTimes(1);
    expect(h.onEndNow).not.toHaveBeenCalled();
  });

  it('on: since when, with "End" and "Ended earlier…"', async () => {
    const h = handlers();
    let r!: ReactTestRenderer;
    await act(async () => {
      r = create(<ExcusedRow since={{ date: '2026-12-01', prayer: 'Asr' }} {...h} />);
    });
    const shown = texts(r);
    expect(shown[0]).toMatch(/^Excused since .*1.*, Asr$/);
    expect(shown.slice(1)).toEqual(['End', 'Ended earlier…']);
    await act(async () => byId(r, 'excused-end-earlier').props.onPress());
    expect(h.onEndEarlier).toHaveBeenCalledTimes(1);
  });

  it('names no reason and no person', async () => {
    let r!: ReactTestRenderer;
    await act(async () => {
      r = create(<ExcusedRow since={{ date: '2026-12-01', prayer: 'Asr' }} {...handlers()} />);
    });
    expect(texts(r).join(' ')).not.toMatch(/\b(she|her|period of|menstru|nifas|hayd)\b/i);
  });
});

describe('the picker', () => {
  const current = { date: '2026-12-01', prayer: 'Asr' as const };
  async function open(props: Partial<React.ComponentProps<typeof ExcusedSlotPicker>>) {
    const onPick = jest.fn();
    let r!: ReactTestRenderer;
    await act(async () => {
      r = create(
        <ExcusedSlotPicker
          visible
          kind="start"
          initial={current}
          current={current}
          other={null}
          onPick={onPick}
          onClose={() => {}}
          {...props}
        />,
      );
    });
    return { r, onPick };
  }
  const save = (r: ReactTestRenderer) => r.root.find(n => n.props.testID === 'excused-save' && 'disabled' in n.props);
  const refusal = (r: ReactTestRenderer) =>
    [].concat(r.root.find(n => n.props.testID === 'excused-refusal' && n.type === Text).props.children as never).join('');

  it('takes the current prayer', async () => {
    const { r, onPick } = await open({});
    expect(save(r).props.disabled).toBe(false);
    await act(async () => save(r).props.onPress());
    expect(onPick).toHaveBeenCalledWith(current);
  });

  it('refuses a start in the future, says why, and cannot save it', async () => {
    const { r, onPick } = await open({ initial: { date: '2026-12-01', prayer: 'Isha' } });
    expect(refusal(r)).toBe('That prayer has not come yet.');
    expect(save(r).props.disabled).toBe(true);
    expect(onPick).not.toHaveBeenCalled();
  });

  it('will not step past today', async () => {
    const { r } = await open({});
    const next = r.root.find(n => n.props.testID === 'excused-day-next' && 'disabled' in n.props);
    expect(next.props.disabled).toBe(true);
  });

  it('refuses an end before the start', async () => {
    const { r } = await open({
      kind: 'end',
      initial: { date: '2026-11-28', prayer: 'Fajr' },
      other: { date: '2026-11-28', prayer: 'Dhuhr' },
    });
    expect(refusal(r)).toBe('The end must come after the start.');
    expect(save(r).props.disabled).toBe(true);
    // One day later is fine.
    await act(async () => r.root.find(n => n.props.testID === 'excused-day-next' && 'disabled' in n.props).props.onPress());
    expect(save(r).props.disabled).toBe(false);
  });
});
