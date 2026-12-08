/**
 * The Qibla door in Minimal's times sheet gives way in an order when it
 * does not fit: the word "Qibla" first, then the degrees, the compass never
 * (src/screens/home/TodayTimesSheet.tsx, `qiblaDoorFit`).
 */
jest.mock('react-native-gesture-handler', () => ({ FlatList: 'FlatList' }));
import { qiblaDoorFit } from '../src/screens/home/TodayTimesSheet';

const CHROME = 50;
const FULL = 90; // "Qibla · 116°"
const DEGREES = 30; // "116°"

test('everything, when it fits', () => {
  expect(qiblaDoorFit(200, FULL, DEGREES, CHROME)).toBe('full');
  expect(qiblaDoorFit(CHROME + FULL, FULL, DEGREES, CHROME)).toBe('full');
});

test('the word goes first, the bearing stays', () => {
  expect(qiblaDoorFit(CHROME + FULL - 1, FULL, DEGREES, CHROME)).toBe('degrees');
  expect(qiblaDoorFit(CHROME + DEGREES, FULL, DEGREES, CHROME)).toBe('degrees');
});

test('then the bearing; the compass is never dropped', () => {
  expect(qiblaDoorFit(CHROME + DEGREES - 1, FULL, DEGREES, CHROME)).toBe('icon');
  expect(qiblaDoorFit(10, FULL, DEGREES, CHROME)).toBe('icon');
});

test('before the room is measured it shows everything, as before', () => {
  expect(qiblaDoorFit(0, FULL, DEGREES, CHROME)).toBe('full');
});
