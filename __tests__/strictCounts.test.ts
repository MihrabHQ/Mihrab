/** The counts that may only go down (scripts/ci/strict.js). */
const { count, risen, RULES } = require('../scripts/ci/strict.js');
const kept = require('../scripts/ci/strict.json');

it('counts by folder, and leaves mihrab-methods’ copies to mihrab-methods', () => {
  expect(
    count(
      [
        'src/hijri/calendar.ts(1,2): error TS2532: x',
        'src/hijri/deep/a.ts(1,2): error TS2532: x',
        "  Type 'undefined' is not assignable",
        'src/providers/omanMethod.ts(1,2): error TS2532: x',
        'src/hijri/feedReader.ts(1,2): error TS2532: x',
        'App.tsx(1,2): error TS2532: x',
      ].join('\n'),
    ),
  ).toEqual({ 'src/hijri': 2, 'the rest': 1 });
});

it('says where there is more, a new folder too, and nothing where there is less', () => {
  expect(risen({ 'src/a': 3 }, { 'src/a': 2 })).toEqual([]);
  expect(risen({ 'src/a': 3 }, { 'src/a': 4, 'src/b': 1 })).toEqual(['src/a: 3 → 4', 'src/b: 0 → 1']);
});

it('has the counts it is held to', () => {
  expect(Object.keys(kept)).toEqual(RULES);
});
