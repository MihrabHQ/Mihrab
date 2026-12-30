/**
 * Every switch says what it switches: read aloud, a bare one was only "on" or
 * "off" (24 of them, in Settings and in the sheets).
 */
import fs from 'fs';
import path from 'path';

const src = path.join(__dirname, '..', 'src');
const files = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const at = path.join(dir, e.name);
    return e.isDirectory() ? files(at) : e.name.endsWith('.tsx') ? [at] : [];
  });

/** The tag's own text, from `<Switch` to the bracket that ends it. */
function tags(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/<(?:Switch|Toggle|AppSwitch)\b(?!\.)/g)) {
    let depth = 0;
    let i = m.index + m[0].length;
    for (; i < text.length; i++) {
      if (text[i] === '{') depth++;
      else if (text[i] === '}') depth--;
      else if (text[i] === '>' && depth === 0) break;
    }
    out.push(text.slice(m.index, i));
  }
  return out;
}

it('names every switch', () => {
  const bare: string[] = [];
  let seen = 0;
  for (const f of files(src)) {
    const text = fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const tag of tags(text)) {
      seen++;
      // Passed on whole, or hidden because the row around it is the control.
      if (/accessibilityLabel|\{\.\.\.|accessible=\{false\}|importantForAccessibility|accessibilityElementsHidden/.test(tag)) continue;
      bare.push(`${path.relative(src, f)}: ${tag.slice(0, 80)}`);
    }
  }
  expect(seen).toBeGreaterThan(15);
  expect(bare).toEqual([]);
});
