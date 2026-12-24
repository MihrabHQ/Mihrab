/**
 * iPhone, iPad and Mac: what a mihrab:// link asks to HAPPEN is honoured
 * only from the app's own links (security review, Dec 2026).
 * ios/Contract/LinkGuard.swift has the why; Android's twin is LinkGuard.kt.
 * Held here by the source: the guard strips the same parameters the route
 * test marks as acting, the widget's acting links are signed, every link
 * is vetted before React Native is shown it, and React Native still hears
 * a link the way the scene delegate now tells it.
 */
import fs from 'fs';
import path from 'path';

const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

describe('LinkGuard on Apple platforms', () => {
  const guard = read('ios/Contract/LinkGuard.swift');
  const code = guard.replace(/^\s*\/\/.*$/gm, '');

  it('strips exactly the parameters the route test marks as acting', () => {
    const acting = [...(/static let acting: Set<String> = \[([^\]]+)\]/.exec(guard)?.[1] ?? '').matchAll(/"(\w+)"/g)].map(m => m[1]).sort();
    const marked = [...read('__tests__/linkParamsAreListed.test.ts').matchAll(/'(\w+)'\]?,? \/\/ ACTS:/g)].map(m => m[1]).sort();
    expect(marked).toHaveLength(3);
    expect(acting).toEqual(marked);
  });

  it('rides in a parameter no route reads', () => {
    const param = /static let param = "(\w+)"/.exec(guard)?.[1];
    expect(param).toBe('linkKey');
    expect(read('src/navigation/linking.ts')).not.toContain(param);
  });

  it('has a key from the system, made by the app alone, compared in constant time, and always taken off', () => {
    expect(code).toContain('SecRandomCopyBytes(kSecRandomDefault');
    // Only makeKeyIfMissing writes; sign and vet read.
    expect(code.match(/defaults\.set\(/g)).toHaveLength(1);
    expect(code).toMatch(/static func makeKeyIfMissing[\s\S]*?defaults\.set\(/);
    expect(code).toMatch(/diff \|= x\[i\] \^ y\[i\]/);
    expect(code).toMatch(/let kept = items\.filter \{ \$0\.name != param && \(own \|\| !acting\.contains\(\$0\.name\)\) \}/);
    // No widget makes a key.
    for (const f of fs.readdirSync(path.join(__dirname, '..', 'ios/PrayerWidgetExtension'))) {
      if (f.endsWith('.swift')) expect(read(`ios/PrayerWidgetExtension/${f}`)).not.toContain('makeKeyIfMissing');
    }
  });

  it('is in the app and in the widget extension', () => {
    const project = read('ios/PrayerApp.xcodeproj/project.pbxproj');
    expect(project.match(/LinkGuard\.swift in Sources \*\/ = \{isa = PBXBuildFile/g)).toHaveLength(2);
  });

  it('signs every widget link that carries an acting parameter', () => {
    const acting = /playFromAyah|sessionKhatmah|sessionParam\(|share=/;
    for (const f of fs.readdirSync(path.join(__dirname, '..', 'ios/PrayerWidgetExtension'))) {
      if (!f.endsWith('.swift')) continue;
      for (const line of read(`ios/PrayerWidgetExtension/${f}`).split('\n')) {
        if (/^\s*\/\//.test(line) || !line.includes('URL(string:') || !acting.test(line)) continue;
        expect(line).toContain('LinkGuard.sign(URL(string:');
      }
    }
    expect(read('ios/PrayerWidgetExtension/ReadingWidget.swift').match(/LinkGuard\.sign\(/g)).toHaveLength(2);
  });

  it('vets a link before React Native is shown it, at a start and on a running app', () => {
    const app = read('ios/PrayerApp/AppDelegate.swift').replace(/^\s*\/\/.*$/gm, '');
    expect(app).toContain('launchOptions[.url] = LinkGuard.vet(context.url)');
    expect(app).toMatch(/userInfo: \["url": LinkGuard\.vet\(context\.url\)\.absoluteString\]/);
    // No link reaches React Native by a door that does not vet it.
    expect(app).not.toContain('RCTLinkingManager');
    expect(app.match(/context\.url/g)).toHaveLength(2);
    expect(app).toContain('LinkGuard.makeKeyIfMissing()');
  });

  it('tells React Native the way React Native tells itself', () => {
    const rn = read('node_modules/react-native/Libraries/LinkingIOS/RCTLinkingManager.mm');
    expect(rn).toContain('static NSString *const kOpenURLNotification = @"RCTOpenURLNotification";');
    expect(rn).toMatch(/NSDictionary<NSString \*, id> \*payload = @\{@"url" : URL\.absoluteString\};\s+\[\[NSNotificationCenter defaultCenter\] postNotificationName:kOpenURLNotification object:nil userInfo:payload\];/);
    expect(rn).toMatch(/- \(void\)handleOpenURLNotification:\(NSNotification \*\)notification\s+\{\s+\[self sendEventWithName:@"url" body:notification\.userInfo\];/);
    expect(read('ios/PrayerApp/AppDelegate.swift')).toContain('name: NSNotification.Name("RCTOpenURLNotification")');
  });
});
