/**
 * Android: what a mihrab:// link asks to HAPPEN is honoured only from the
 * app's own links (security review, Dec 2026). LinkGuard.kt has the why.
 * Held here by the source: the guard strips the same parameters the route
 * test marks as acting, the widgets' links are signed, and the activity
 * vets a link before React Native reads it.
 */
import fs from 'fs';
import path from 'path';

const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const dir = 'android/app/src/main/java/com/prayer_times/';

describe('LinkGuard', () => {
  const guard = read(dir + 'LinkGuard.kt');

  it('strips exactly the parameters the route test marks as acting', () => {
    const acting = [...(/val ACTING = setOf\(([^)]+)\)/.exec(guard)?.[1] ?? '').matchAll(/"(\w+)"/g)].map(m => m[1]).sort();
    const marked = [...read('__tests__/linkParamsAreListed.test.ts').matchAll(/'(\w+)'\]?,? \/\/ ACTS:/g)].map(m => m[1]).sort();
    expect(marked).toHaveLength(3);
    expect(acting).toEqual(marked);
  });

  it('keeps the key out of the address, compares it in constant time, and takes it off the intent', () => {
    expect(guard).toMatch(/fun sign\(context: Context, intent: Intent\): Intent = intent\.putExtra\(EXTRA, key\(context\)\)/);
    expect(guard).toContain('MessageDigest.isEqual(');
    expect(guard).toContain('intent.removeExtra(EXTRA)');
    expect(guard).toContain('SecureRandom()');
  });

  it('signs every link a widget opens', () => {
    const glance = read(dir + 'glance/GlanceSupport.kt');
    expect(glance).toMatch(/internal fun openRoute\([\s\S]*?LinkGuard\.sign\(context, this\)/);
    // …and openRoute is the only way a widget opens one.
    for (const f of fs.readdirSync(path.join(__dirname, '..', dir, 'glance'))) {
      if (f === 'GlanceSupport.kt') continue;
      expect(read(`${dir}glance/${f}`)).not.toMatch(/Intent\(Intent\.ACTION_VIEW/);
    }
  });

  it('vets a link before React Native reads it, at a start and on a running app', () => {
    const main = read(dir + 'MainActivity.kt');
    expect(main).toMatch(/override fun onCreate\(savedInstanceState: Bundle\?\) \{\s+(?:\/\/[^\n]*\n\s+)*LinkGuard\.vet\(this, intent\)\s+super\.onCreate\(null\)/);
    expect(main).toMatch(/override fun onNewIntent\(intent: android\.content\.Intent\) \{\s+LinkGuard\.vet\(this, intent\)\s+super\.onNewIntent\(intent\)/);
  });

  it('the key is in no backup: it is this install’s, and made again', () => {
    const guard = read('android/app/src/main/java/com/prayer_times/LinkGuard.kt');
    const name = /private const val PREFS = "([\w.-]+)"/.exec(guard)?.[1];
    const exclude = `<exclude domain="sharedpref" path="${name}.xml" />`;
    expect(read('android/app/src/main/res/xml/backup_rules.xml')).toContain(exclude);
    expect(read('android/app/src/main/res/xml/data_extraction_rules.xml').split(exclude)).toHaveLength(3);
  });
});
