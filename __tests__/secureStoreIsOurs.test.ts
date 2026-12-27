/**
 * The encrypted store is the app's own native code, and it must open what
 * react-native-encrypted-storage wrote: the prayer journal, the fasting
 * log, the saved place and the sync identity of every installed copy are
 * in that library's Keychain items and preferences file. These pin the
 * parts that, changed, would read as an empty store.
 */
import { readFileSync } from 'fs';
import path from 'path';

const ROOT = path.join(__dirname, '..');
const read = (p: string) => readFileSync(path.join(ROOT, p), 'utf-8');
const code = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

describe('Android', () => {
  const kt = code(read('android/app/src/main/java/com/prayer_times/SecureStoreModule.kt'));

  it('opens the library’s file with the library’s schemes', () => {
    expect(kt).toContain('const val FILE = "RN_ENCRYPTED_STORAGE_SHARED_PREF"');
    expect(kt).toMatch(/MasterKey\.Builder\(context\)\.setKeyScheme\(MasterKey\.KeyScheme\.AES256_GCM\)\.build\(\)/);
    expect(kt).toMatch(/EncryptedSharedPreferences\.create\(\s*context,\s*file,\s*key,\s*EncryptedSharedPreferences\.PrefKeyEncryptionScheme\.AES256_SIV,\s*EncryptedSharedPreferences\.PrefValueEncryptionScheme\.AES256_GCM,?\s*\)/);
    // The library's file first, before anything else is tried.
    expect(kt).toMatch(/try \{\s*return Opened\(encrypted\(context, key, FILE\), encrypted = true\)/);
  });

  describe('when the encrypted file cannot be opened (security review, Dec 2026)', () => {
    it('opens a second encrypted file, reading an older plain one through', () => {
      expect(kt).toMatch(/Opened\(encrypted\(context, key, FILE_2\), encrypted = true, plain = plain\(context\)\)/);
      // Read through and moved, key by key; removed from the plain file only once the encrypted one has it.
      expect(kt).toMatch(/if \(old != null && store\.prefs\.edit\(\)\.putString\(key, old\)\.commit\(\)\) \{\s*store\.plain\.edit\(\)\.remove\(key\)\.commit\(\)/);
    });

    it('uses the plain file alone only when the Keystore gives nothing, and says it is not encrypted', () => {
      expect(kt.match(/Opened\(it, encrypted = false\)/g)).toHaveLength(2);
      expect(kt).toContain('context.getSharedPreferences(FILE, Context.MODE_PRIVATE)');
    });

    it('never stores or reads a sensitive key unencrypted: both are refused', () => {
      expect(kt).toMatch(/override fun setItem[\s\S]*?if \(!store\.encrypted && key in SENSITIVE_KEYS\) \{\s*return promise\.reject\(/);
      expect(kt).toMatch(/override fun getItem[\s\S]*?if \(!store\.encrypted && key in SENSITIVE_KEYS\) \{\s*return promise\.reject\(/);
      // …nor read through from the plain file beside the second encrypted one.
      expect(kt).toMatch(/if \(value != null \|\| store\.plain == null \|\| key in SENSITIVE_KEYS\) return promise\.resolve\(value\)/);
    });

    it('deletes a sensitive key an older build left in the plain file, whenever that file is opened', () => {
      expect(kt).toMatch(/private fun plain\(context: Context\)[\s\S]*?SENSITIVE_KEYS\.forEach \{ edit\.remove\(it\) \}\s*edit\.commit\(\)/);
    });

    it('names the same sensitive keys as the app', () => {
      const { SENSITIVE_KEYS } = require('../src/storage/sensitiveKeys');
      const block = kt.slice(kt.indexOf('val SENSITIVE_KEYS = setOf('), kt.indexOf(')', kt.indexOf('val SENSITIVE_KEYS = setOf(') + 30));
      expect([...block.matchAll(/"([^"]+)"/g)].map(m => m[1]).sort()).toEqual([...SENSITIVE_KEYS].sort());
    });

    it('is in no backup: both files are excluded, for cloud backup and device transfer alike', () => {
      const old = read('android/app/src/main/res/xml/backup_rules.xml');
      const now = read('android/app/src/main/res/xml/data_extraction_rules.xml');
      for (const file of ['RN_ENCRYPTED_STORAGE_SHARED_PREF.xml', 'MIHRAB_SECURE_STORE_2.xml']) {
        const exclude = `<exclude domain="sharedpref" path="${file}" />`;
        expect(old).toContain(exclude);
        expect(now.split(exclude)).toHaveLength(3);
      }
      expect(kt).toContain('const val FILE_2 = "MIHRAB_SECURE_STORE_2"');
    });
  });

  it('is built against the crypto library version the data was written with', () => {
    expect(read('android/app/build.gradle')).toContain('implementation("androidx.security:security-crypto:1.1.0-alpha03")');
  });

  it('is registered, under the name the JS asks for', () => {
    expect(kt).toContain('const val NAME = "MihrabSecureStore"');
    expect(read('android/app/src/main/java/com/prayer_times/MihrabPackage.kt')).toContain('"MihrabSecureStore" -> SecureStoreModule(reactContext)');
  });

  it('is opened beside the JavaScript on a start that shows a window, once', () => {
    // Made when first needed, the store was opened by the settings' read,
    // with the first screen waiting: 58 ms later than 2.39.0 (Nov 2026).
    expect(kt).toMatch(/fun warm\(context: Context\) \{\s*val opening = store\(context\)\s*Thread\(\{ opening\.value \}/);
    expect(kt).toMatch(/private val opened: Opened\? get\(\) = store\(reactApplicationContext\)\.value/);
    // One opening for the process, whoever asks first.
    expect(kt.match(/open\(context\.applicationContext\)/g)).toHaveLength(1);
    const app = code(read('android/app/src/main/java/com/prayer_times/MainApplication.kt'));
    expect(app).toMatch(/val forWindow = importance <= [\w.]*IMPORTANCE_FOREGROUND\s*if \(forWindow\) SecureStoreModule\.warm\(this\)[\s\S]*if \(forWindow\) \{\s*try \{\s*reactHost\.start\(\)/);
  });

  it('writes with commit, so a resolved write is on disk', () => {
    expect(kt).toMatch(/if \(!store\.prefs\.edit\(\)\.putString\(key, value\)\.commit\(\)\) \{\s*return promise\.reject/);
    expect(kt).toMatch(/val gone = store\.prefs\.edit\(\)\.remove\(key\)\.commit\(\)/);
    expect(kt).not.toContain('.apply()');
  });
});

describe('iOS', () => {
  const m = code(read('ios/PrayerApp/SecureStore.mm'));

  it('finds items as the library stored them: generic passwords by account alone', () => {
    // Read, remove, and the write's two: the update's query and the item added when there is none.
    expect(m.match(/kSecClass : \(__bridge id\)kSecClassGenericPassword/g)).toHaveLength(4);
    expect(m.match(/kSecAttrAccount : key/g)).toHaveLength(4);
  });

  it('updates in place and adds only when there is nothing to update: a failed write loses nothing', () => {
    // Delete-then-add left nothing when the add failed (security review, Dec 2026).
    const write = m.slice(m.indexOf('- (void)setItem:'), m.indexOf('- (void)getItem:'));
    expect(write).not.toContain('SecItemDelete');
    expect(write).toMatch(/OSStatus status = SecItemUpdate\([\s\S]*?if \(status == errSecItemNotFound\) \{[\s\S]*?status = SecItemAdd\(/);
    // An item written with no service is not found by a query naming one.
    for (const attribute of ['kSecAttrService', 'kSecAttrAccessGroup', 'kSecAttrSynchronizable']) {
      expect(m).not.toContain(attribute);
    }
    // Accessibility is the one attribute set (the sync keys are this device
    // only, `secureStoreDeviceOnlyIos.test.ts`), and only on what is written:
    // never in a query, where it would hide the items an older build stored.
    const queries = [...m.matchAll(/NSDictionary \*query = @\{[\s\S]*?\};/g)].map(q => q[0]);
    expect(queries).toHaveLength(3);
    for (const q of queries) expect(q).not.toContain('kSecAttrAccessible');
  });

  it('tells a failed read from an absent key', () => {
    expect(m).toMatch(/status == errSecItemNotFound\) \{\s*resolve\(nil\);\s*\} else \{[\s\S]*?rejectWith\(reject, @"The value could not be read"/);
  });

  it('has no way to wipe the whole Keychain', () => {
    expect(m).not.toMatch(/RCT_EXPORT_METHOD\(clear/);
    expect(m).not.toMatch(/- \(void\)clear/);
    expect(read('src/native/specs/NativeMihrabSecureStore.ts')).not.toMatch(/clear/);
    expect(m).not.toContain('kSecClassIdentity');
  });

  it('is compiled into the app, under the name the JS asks for', () => {
    expect(m).toContain('RCT_EXPORT_MODULE(MihrabSecureStore)');
    const project = read('ios/PrayerApp.xcodeproj/project.pbxproj');
    expect(project.match(/SecureStore\.mm in Sources \*\/,/g)).toHaveLength(1);
  });
});

describe('JavaScript', () => {
  it('reaches the native module by name and nothing else does the storing', () => {
    expect(read('src/native/SecureStore.ts')).toContain("nativeModule(NativeMihrabSecureStore, 'MihrabSecureStore')");
    const pkg = JSON.parse(read('package.json'));
    expect(Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })).not.toContain('react-native-encrypted-storage');
  });

  it('is the OS keyring on Windows, Linux and the web', () => {
    expect(read('desktop/rspack.config.js')).toMatch(/NormalModuleReplacementPlugin\(\/\\\/native\\\/SecureStore\(\\\.ts\)\?\$\/, shim\('encrypted-storage\.js'\)\)/);
  });
});
