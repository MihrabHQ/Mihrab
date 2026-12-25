/**
 * Every plan in docs/ says on a line of its own what became of it: `live`
 * (being worked from), `waiting` (on something it names) or `done`. A plan
 * that still read "nothing built" a month after it shipped is why. A done
 * plan moves to docs/archive/, unless the comments in the code cite its
 * sections. And a link from one document to another lands on a file.
 */
import { existsSync, readdirSync, readFileSync } from 'fs';
import path from 'path';

const DOCS = path.join(__dirname, '..', 'docs');
const md = (dir: string) => readdirSync(path.join(DOCS, dir)).filter(f => f.endsWith('.md')).map(f => path.join(dir, f));
const statusOf = (f: string) =>
  /^Status \((\d{4}-\d\d-\d\d)\): (live|waiting|done)\. /m.exec(readFileSync(path.join(DOCS, f), 'utf8').split('\n').slice(0, 6).join('\n'))?.[2];

describe('the plans', () => {
  it.each(md('.').filter(f => /-plan\.md$/.test(f)))('%s says where it stands', f => {
    expect(statusOf(f)).toBeDefined();
  });

  it.each(md('archive'))('%s is done', f => {
    expect(statusOf(f)).toBe('done');
  });
});

describe('links between the documents', () => {
  it.each([...md('.'), ...md('archive')])('%s', f => {
    const text = readFileSync(path.join(DOCS, f), 'utf8');
    const dead = [...text.matchAll(/\]\((?!https?:|mailto:|#)([^)\s#]+)(?:#[^)]*)?\)/g)]
      .map(m => m[1])
      .filter(to => !existsSync(path.resolve(DOCS, path.dirname(f), to)));
    expect(dead).toEqual([]);
  });
});
