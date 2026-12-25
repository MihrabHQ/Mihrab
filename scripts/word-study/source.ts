/**
 * The word-study pins, read from the one place they live:
 * src/quran/wordStudy/wordStudySource.ts. The mirror build and the fixture
 * script both use this, so neither can fetch or publish bytes the app
 * would refuse.
 */
import fs from 'fs';
import path from 'path';

const file = path.resolve(import.meta.dirname, '..', '..', 'src/quran/wordStudy/wordStudySource.ts');

function readWordStudySource() {
  const src = fs.readFileSync(file, 'utf8');
  const one = (name: string) => {
    const m = new RegExp(`export const ${name} = '([^']+)'`).exec(src);
    if (!m) throw new Error(`wordStudySource.ts: no ${name}`);
    return m[1];
  };
  const repo = one('WORD_STUDY_REPO');
  const commit = one('WORD_STUDY_COMMIT');
  const dir = one('WORD_STUDY_DIR');
  if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error('wordStudySource.ts: the commit is not a full hash');
  const files = [
    ...src.matchAll(/name: '([^']+)',\s*repoPath: '([^']+)',\s*bytes: (\d+),\s*sha256: '([0-9a-f]{64})'/g),
  ].map(m => ({ name: m[1], repoPath: m[2], bytes: Number(m[3]), sha256: m[4] }));
  if (files.length !== 4) throw new Error(`wordStudySource.ts: expected four files, read ${files.length}`);
  const original = (f: { repoPath: any; }) => `https://raw.githubusercontent.com/${repo}/${commit}/${dir}/${f.repoPath}`;
  return { repo, commit, dir, files, original };
}

export { readWordStudySource };
