/**
 * Āyah by āyah, by ear (recite/ayahsRecite.tsx): how a word is drawn.
 * With the text shown nothing is ever marked wrong; with the eye, a word is
 * blank until said and keeps its place.
 */
import { reciteWordStyle } from '../src/quran/recite/ayahsRecite';

const P = { accentSolid: 'ACCENT', accentBg: 'ACCENT_BG', muted: 'MUTED' };

describe('the text shown', () => {
  test('heard words are lit; the cursor word is marked', () => {
    expect(reciteWordStyle('heard', false, false, P)).toEqual({ color: 'ACCENT' });
    expect(reciteWordStyle('hidden', true, false, P)).toEqual({ backgroundColor: 'ACCENT_BG' });
  });

  test('nothing is ever drawn as wrong', () => {
    for (const s of ['muted', 'taken', 'hidden', 'peeked'] as const) {
      const style = reciteWordStyle(s, false, false, P) as { color?: string } | undefined;
      expect(style?.color).not.toBe('MUTED');
    }
  });
});

describe('the eye', () => {
  test('heard and taken words show; the rest are blank in their places', () => {
    expect(reciteWordStyle('heard', false, true, P)).toBeUndefined();
    expect(reciteWordStyle('taken', false, true, P)).toBeUndefined();
    expect(reciteWordStyle('hidden', false, true, P)).toEqual({ color: '#00000001' });
    expect(reciteWordStyle(undefined, false, true, P)).toEqual({ color: '#00000001' });
  });

  test('a word passed unheard shows faint', () => {
    expect(reciteWordStyle('muted', false, true, P)).toEqual({ color: 'MUTED' });
  });

  test('a word before the place that was never attempted is shown, as on the muṣḥaf', () => {
    expect(reciteWordStyle('hidden', false, true, P, false)).toBeUndefined();
    expect(reciteWordStyle('hidden', false, true, P, true)).toEqual({ color: '#00000001' });
  });

  test('the word to say next is blank but marked', () => {
    expect(reciteWordStyle('hidden', true, true, P)).toEqual({ color: '#00000001', backgroundColor: 'ACCENT_BG' });
  });
});
