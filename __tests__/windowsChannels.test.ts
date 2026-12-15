/**
 * Windows besides the Store: what the website and the README tell someone
 * to type is what the packaging does. winget is the Store's own package
 * (9N43KNMJHBWV); MihrabHQ.Mihrab was proposed to microsoft/winget-pkgs
 * from 2.42.0 to 2.45.0, never merged, and is no longer proposed. The Scoop
 * commands name MihrabHQ/scoop-bucket, whose own CI installs them for real.
 */
import { readFileSync } from 'fs';
import path from 'path';

const ROOT = path.join(__dirname, '..');
const read = (p: string) => readFileSync(path.join(ROOT, p), 'utf-8');

describe('the Windows card says what the channels do', () => {
  const site = read('docs/index.html');
  const card = site.slice(site.indexOf('<div class="platform windows">'), site.indexOf('<div class="platform linux">'));

  it('lists the Store, winget, Scoop and the installer', () => {
    expect(card).toContain('apps.microsoft.com/detail/9N43KNMJHBWV');
    expect(card).toContain('winget install 9N43KNMJHBWV');
    expect(card).toContain('scoop bucket add mihrab https://github.com/MihrabHQ/scoop-bucket\nscoop install mihrab/mihrab');
    expect(card).toContain('releases/latest');
  });

  it('says the installer is unsigned and does not update itself, in every language', () => {
    const strings = JSON.parse(read('scripts/site/strings.json'));
    for (const [code, t] of Object.entries<any>(strings)) {
      expect([code, t.install.desktop.exeNote]).toEqual([code, expect.any(String)]);
      if (code !== 'en') expect([code, t.install.desktop.exeReview]).toEqual([code, 'native']);
    }
    expect(strings.en.install.desktop.exeNote).toMatch(/not code-signed/);
    expect(strings.en.install.desktop.exeNote).toMatch(/does not update itself/);
  });

  it('does not offer MihrabHQ.Mihrab, which winget does not carry', () => {
    // Proposed for four releases and never merged: the id installs nothing.
    expect(card).not.toContain('MihrabHQ.Mihrab');
  });
});
