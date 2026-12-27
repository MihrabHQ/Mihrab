/**
 * react-native-svg's stylesheet parser is not in the app (security review,
 * Dec 2026).
 *
 * `react-native-svg/css` (SvgCss, SvgCssUri, SvgWithCss, inlineStyles) is the
 * only part of that package that reads css-select, and through it domutils
 * and css-what, where the advisories of December 2026 are. Nothing here
 * imports it, so none of that code is bundled. `package.json` therefore
 * overrides css-select to the release with those advisories fixed, a major
 * version the package was not written for: safe only while this test holds.
 * If a stylesheet in an SVG is ever needed, take the override off first and
 * see what the audit says.
 */
import fs from 'fs';
import path from 'path';

const root = path.join(__dirname, '..');

function sources(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === 'build' || e.name === 'dist' || e.name === 'tmp') continue; // tmp/ is git-ignored build output
    const p = path.join(dir, e.name);
    if (e.isDirectory()) sources(p, out);
    else if (/\.(tsx?|jsx?|mjs|cjs)$/.test(e.name)) out.push(p);
  }
  return out;
}

describe("react-native-svg's stylesheet parser", () => {
  it('is imported by nothing the app, the browser or the desktop app is built from', () => {
    const files = [...sources(path.join(root, 'src')), ...sources(path.join(root, 'desktop')), path.join(root, 'index.js'), path.join(root, 'App.tsx')].filter(f => fs.existsSync(f));
    expect(files.length).toBeGreaterThan(100);
    const using = files.filter(f => /react-native-svg\/css|\bSvg(?:Css|CssUri|WithCss|WithCssUri)\b|\binlineStyles\b/.test(fs.readFileSync(f, 'utf8')));
    expect(using.map(f => path.relative(root, f))).toEqual([]);
  });

  it('is the only part of the package that reads css-select', () => {
    const svg = path.join(root, 'node_modules/react-native-svg/src');
    const readers = sources(svg).filter(f => /from 'css-select'|require\('css-select'\)|from 'css-tree'/.test(fs.readFileSync(f, 'utf8')));
    expect(readers.length).toBeGreaterThan(0);
    for (const f of readers) expect(path.relative(svg, f).startsWith('css' + path.sep)).toBe(true);
    // …and the package's main entry does not reach into it.
    const main = fs.readFileSync(path.join(svg, 'ReactNativeSVG.ts'), 'utf8') + fs.readFileSync(path.join(svg, 'index.ts'), 'utf8');
    expect(main).not.toMatch(/['"]\.\/css/);
  });

  it('is why css-select is overridden, and only under react-native-svg', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    expect(pkg.overrides['react-native-svg']).toEqual({ 'css-select': '^7.0.0' });
    // No other package is given it: an override at the top would move it for everyone.
    expect(pkg.overrides['css-select']).toBeUndefined();
    expect(JSON.stringify(pkg.overrides).match(/css-select/g)).toHaveLength(1);
  });
});
