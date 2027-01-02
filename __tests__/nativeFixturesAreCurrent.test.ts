/**
 * The days and alerts the iPhone's and Android's own code is held to (contract-tests/alerts) are made by the
 * app's methods as they are now. Left behind by a new revision they fail only where that code is built, on a
 * Mac, days later: this says so in every run. To write them again: `node scripts/ci/native-days.ts <mihrab-methods>`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { METHOD_REVISION } from '../src/providers/methodRevisions';

type Case = { further?: { place?: { authority: string; revision: number } } | null };
it.each(['further', 'further-days'])('contract-tests/alerts/%s.json is of the methods’ present revisions', file => {
  const zones = JSON.parse(fs.readFileSync(path.join(__dirname, `../contract-tests/alerts/${file}.json`), 'utf8')) as Record<string, Case[]>;
  const places = Object.values(zones).flat().flatMap(c => (c.further?.place ? [c.further.place] : []));
  expect(places.length).toBeGreaterThan(4);
  const revision = METHOD_REVISION as Record<string, number>;
  expect(places.filter(p => p.revision !== revision[p.authority]).map(p => `${p.authority} ${p.revision}, the app has ${revision[p.authority]}`)).toEqual([]);
});
