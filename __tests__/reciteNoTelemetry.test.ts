/**
 * No telemetry, ever (AGENTS.md) — and ONNX Runtime, which runs the
 * recitation model, has had Microsoft's on by default in its official
 * Android and iOS builds since 1.29.0 (an auto-started ContentProvider, the
 * device id, an uploader to mobile.events.data.microsoft.com). 1.28.0 is the
 * last version without that code. This holds both platforms to it: a bump is
 * a decision made after searching the new binaries, not an edit.
 */
import { readFileSync } from 'fs';
import path from 'path';

const read = (p: string) => readFileSync(path.join(__dirname, '..', p), 'utf8');

test('Android takes ONNX Runtime 1.28.0, the last without telemetry', () => {
  const lines = read('android/app/build.gradle').split('\n').filter(l => /^\s*implementation\(.*onnxruntime/.test(l));
  expect(lines.map(l => l.trim())).toEqual(['implementation("com.microsoft.onnxruntime:onnxruntime-android:1.28.0")']);
});

test('iOS takes the same version, pinned by its hash', () => {
  const spec = read('ios/MihrabOnnxRuntime.podspec');
  expect(spec).toContain("s.version = '1.28.0'");
  expect(spec).toContain('microsoft.ml.onnxruntime.1.28.0.nupkg');
  expect(spec).toContain("'769d1d3ea8ab6cd69f737c9dd4d4462aa4ad0ccfa106eaf506efc40d7bead5db'");
  expect(read('ios/Podfile')).not.toMatch(/pod 'onnxruntime/);
});

test('nothing asks the runtime for the network: no telemetry provider or permission is declared for it', () => {
  const manifest = read('android/app/src/main/AndroidManifest.xml');
  expect(manifest).not.toContain('onnxruntime');
});

/**
 * The debug feed (a file in place of the microphone, for trying listening on
 * an emulator) exists in debug builds only.
 */
test('a release build never reads a recitation from a file', () => {
  const src = require('fs').readFileSync(
    require('path').join(__dirname, '..', 'android/app/src/main/java/com/prayer_times/MihrabReciteModule.kt'),
    'utf8',
  );
  expect(src).toMatch(/private fun debugFeed\(\): DataInputStream\? \{\s*if \(!BuildConfig\.DEBUG\) return null/);
});
