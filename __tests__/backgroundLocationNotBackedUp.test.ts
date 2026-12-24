/**
 * Android: the background-location file is in no backup (security review,
 * Dec 2026).
 *
 * "My location" kept up while the app is closed (BackgroundLocation.kt)
 * keeps the last place it saw, as coordinates, in a plain preferences
 * file. The backup rules take every preferences file that is not named as
 * left out, so the coordinates went to the cloud backup and to another
 * phone. The file is named here from the Kotlin, so a rename there fails
 * this instead of quietly putting the file back in.
 */
import fs from 'fs';
import path from 'path';

const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

describe('the background-location preferences file', () => {
  const kt = read('android/app/src/main/java/com/prayer_times/BackgroundLocation.kt');
  const name = /private const val PREFS = "([\w.-]+)"/.exec(kt)?.[1];

  it('is the file the coordinates are written to', () => {
    expect(name).toBeTruthy();
    expect(kt).toMatch(/putLong\("placeLat"/);
    expect(kt).toMatch(/putLong\("handoffLat"/);
  });

  it('is left out of the cloud backup and of a transfer to another phone', () => {
    const exclude = `<exclude domain="sharedpref" path="${name}.xml" />`;
    expect(read('android/app/src/main/res/xml/backup_rules.xml')).toContain(exclude);
    // Once under <cloud-backup> and once under <device-transfer>.
    expect(read('android/app/src/main/res/xml/data_extraction_rules.xml').split(exclude)).toHaveLength(3);
  });
});
