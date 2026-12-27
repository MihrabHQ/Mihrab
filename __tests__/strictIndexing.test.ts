/** What the stricter type check counts as ours to mend (scripts/ci/strict.ts). */
const { toMend, TABLES } = require('../scripts/ci/strict.ts') as { toMend: (out: string) => string[]; TABLES: string[] };

const line = (file: string) => `${file}(12,3): error TS2532: Object is possibly 'undefined'.`;

it('counts the app’s own files, and leaves out the copied methods and the tables', () => {
  const out = [line('src/hijri/convert.ts'), '  a second line of the same', line('src/providers/swedenMethod.ts'), line(TABLES[0]!), line('src/prayer/a.ts')];
  expect(toMend(out.join('\n'))).toEqual([line('src/hijri/convert.ts'), line('src/prayer/a.ts')]);
});

it('the files let off do not become more', () => {
  expect(TABLES).toHaveLength(10);
});
