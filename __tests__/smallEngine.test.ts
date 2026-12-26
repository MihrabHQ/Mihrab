/**
 * The speech engine built with only our model's operations
 * (tools/ort-reduced): the list of them is of the model the app pins, and its
 * version is that of the Java half beside it. A model outside the list would
 * not load on a phone ("Kernel not found").
 */
import fs from 'fs';
import path from 'path';

const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

it('the operations are of the model the app downloads', () => {
  const source = read('src/quran/recite/reciteSource.ts');
  const sha = /[0-9a-f]{64}/.exec(source.slice(source.indexOf('model.int8.onnx')))![0];
  // Another model: run tools/ort-reduced/build.sh --config, then without it.
  expect(read('tools/ort-reduced/ops.config')).toContain(`# model.int8.onnx ${sha}`);
});

it('the engine, its Java half and what Gradle looks for are one version', () => {
  const gradle = read('android/app/build.gradle');
  const version = /onnxruntime-android:([\d.]+)"/.exec(gradle)![1];
  const script = read('tools/ort-reduced/build.sh');
  const [, v, ndk] = /V=([\d.]+); NDK=([\d.]+)/.exec(script)!;
  expect(v).toBe(version);
  expect(gradle).toContain(`'${v} ${ndk}\\n'`);
});

it('the iPhone’s and the Mac’s is the pod’s version, and a release builds with it', () => {
  const v = /V=([\d.]+);/.exec(read('tools/ort-reduced/build.sh'))![1];
  expect(read('ios/MihrabOnnxRuntime.podspec')).toContain(`s.version = '${v}'`);
  for (const f of ['scripts/release/iosAppStore.ts', 'scripts/release/catalyst.ts']) {
    const cut = read(f);
    const built = cut.indexOf("tools/ort-reduced/build.sh'), ['--apple', '--if-older']");
    expect(built).toBeGreaterThan(0);
    expect(cut.indexOf("MIHRAB_SMALL_ENGINE: '1'")).toBeGreaterThan(built);
  }
});

it('no Intel half is made: its operations are not the list’s, and the model would not load', () => {
  const { build_osx_archs: archs } = JSON.parse(read('tools/ort-reduced/apple.json'));
  expect(archs).toEqual({ iphoneos: ['arm64'], macabi: ['arm64'] });
  expect(read('ios/Podfile')).toContain("[mac, '-replace', 'arm64', File.join(small, 'mac')");
});

it('a release cannot be cut without it', () => {
  for (const f of ['scripts/release/build.ts', 'scripts/play-release.ts']) expect(read(f)).toMatch(/tools\/ort-reduced\/build\.sh[`']\)?, \['--if-older'\]/);
});
