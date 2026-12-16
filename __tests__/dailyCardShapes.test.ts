/** A card too long for its shape (src/daily/card/shapes.ts). */
import { SHAPE_ORDER, shapeFor, smallerType, splitPoint } from '../src/daily/card/shapes';

describe('the shape a card is laid out in', () => {
  it('is the one asked for while it fits', () => {
    expect(shapeFor('1:1', [])).toEqual({ format: '1:1', noShapeFits: false });
  });
  it('moves to the next shape with room when the one asked for is too long', () => {
    expect(shapeFor('1:1', ['1:1'])).toEqual({ format: '9:16', noShapeFits: false });
    expect(shapeFor('9:16', ['9:16'])).toEqual({ format: '16:9', noShapeFits: false });
    expect(shapeFor('9:16', ['9:16', '16:9'])).toEqual({ format: '4:5', noShapeFits: false });
  });
  it('says so when no shape holds it, and keeps the one asked for', () => {
    expect(shapeFor('4:5', [...SHAPE_ORDER])).toEqual({ format: '4:5', noShapeFits: true });
  });
});

describe('splitting between ayat', () => {
  const a = (ayah: number, n: number) => ({ ayah, text: 'x'.repeat(n) });
  it('splits where the Arabic is most even', () => {
    expect(splitPoint([a(78, 10), a(79, 10), a(80, 10), a(81, 10), a(82, 10)])).toBe(80);
    expect(splitPoint([a(1, 50), a(2, 10), a(3, 10)])).toBe(2);
    expect(splitPoint([a(1, 10), a(2, 10), a(3, 50)])).toBe(3);
  });
  it('never leaves a card empty, and cannot split one ayah', () => {
    expect(splitPoint([a(1, 100), a(2, 1)])).toBe(2);
    expect(splitPoint([a(1, 10)])).toBeNull();
    expect(splitPoint([])).toBeNull();
  });
  it('gives both cards the smaller size at each layer', () => {
    expect(smallerType({ arabic: 60, translation: 30, tafsir: 26, credits: 18 }, { arabic: 54, translation: 32, tafsir: 26, credits: 18 })).toEqual({
      arabic: 54,
      translation: 30,
      tafsir: 26,
      credits: 18,
    });
  });
});
