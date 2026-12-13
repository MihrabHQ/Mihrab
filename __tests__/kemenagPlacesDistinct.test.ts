/**
 * Indonesia's regencies are found by their own point (the nearest answers), so two at one point
 * means a reader of one is always given the other's table. North Labuhanbatu and North Padang Lawas
 * stood at their parent regencies' points, and Nias 30 m from Gunungsitoli, the city split from it,
 * until tools/app-vs-methods found them (13 December 2026); each is at the Ministry's own point now.
 */
import places from '../src/providers/data/kemenagPlaces.json';

const km = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) =>
  Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos((a.lat * Math.PI) / 180)) * 111.2;

test('no two Indonesian regencies stand within a kilometre of each other', () => {
  const list = places as { id: number; name: string; lat: number; lon: number }[];
  const close: string[] = [];
  for (let i = 0; i < list.length; i++)
    for (let j = i + 1; j < list.length; j++)
      if (km(list[i], list[j]) < 1) close.push(`${list[i].name} / ${list[j].name}`);
  expect(close).toEqual([]);
});
