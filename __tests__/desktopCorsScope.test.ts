/**
 * The desktop app: which of the page's requests are made readable to it
 * (security review, Dec 2026). desktop/electron/corsScope.js has the why:
 * public https hosts, never this computer or the network it is on.
 */
import fs from 'fs';
import path from 'path';

const { readableByPage } = require('../desktop/electron/corsScope') as { readableByPage: (u: string) => boolean };

describe('the addresses the page may read', () => {
  it.each([
    'https://api.aladhan.com/v1/timings',
    'https://raw.githubusercontent.com/MihrabHQ/Mihrab/main/data/hijri/v1/overrides.json',
    'https://github.com/MihrabHQ/Mihrab/releases/download/x/y.zip',
    'https://objects.githubusercontent.com/a?b=c',
    'https://nominatim.openstreetmap.org/reverse?lat=59.33&lon=18.06',
    'https://cdn.jsdelivr.net/gh/x/y@1/z.json',
    'https://8.8.8.8/',
    'https://[2606:4700:4700::1111]/',
    'https://EXAMPLE.org./path',
  ])('a public https host: %s', url => {
    expect(readableByPage(url)).toBe(true);
  });

  it.each([
    'http://api.aladhan.com/v1/timings',
    'file:///etc/passwd',
    'mihrab://app/index.html',
    'not an address',
    '',
    'https://localhost/',
    'https://localhost:8443/admin',
    'https://printer/',
    'https://nas.local/',
    'https://router.lan/',
    'https://box.home.arpa/',
    'https://wiki.corp/',
    'https://svc.internal/',
    'https://127.0.0.1/',
    'https://127.1/',
    'https://0x7f.0.0.1/',
    'https://2130706433/',
    'https://0.0.0.0/',
    'https://10.0.0.1/',
    'https://172.16.5.4/',
    'https://172.31.255.255/',
    'https://192.168.1.1/',
    'https://169.254.169.254/latest/meta-data/',
    'https://100.64.0.1/',
    'https://224.0.0.1/',
    'https://[::1]/',
    'https://[::]/',
    'https://[::ffff:127.0.0.1]/',
    'https://[::ffff:192.168.1.1]/',
    'https://[fe80::1]/',
    'https://[fd12:3456:789a::1]/',
  ])('not readable: %s', url => {
    expect(readableByPage(url)).toBe(false);
  });

  it('is what main.js asks before it answers CORS, and nothing wider', () => {
    const main = fs.readFileSync(path.join(__dirname, '..', 'desktop/electron/main.js'), 'utf8');
    const fromApp = main.slice(main.indexOf('const fromApp = details =>'), main.indexOf('const origins = new Map()'));
    expect(fromApp).toContain('readableByPage(details.url)');
    expect(fromApp).not.toMatch(/https\?/);
    // Both hooks that touch headers go through it.
    expect(main.match(/fromApp\(details\)/g)!.length).toBeGreaterThanOrEqual(2);
  });

  it('opens every host the app itself names', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'src/config/datasets.ts'), 'utf8');
    const urls = [...src.matchAll(/'(https:\/\/[^'\s]+)'/g)].map(m => m[1]);
    expect(urls.length).toBeGreaterThan(10);
    for (const u of urls) expect([u, readableByPage(u)]).toEqual([u, true]);
  });
});
