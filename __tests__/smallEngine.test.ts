/**
 * The speech engine built with only our model's operations
 * (tools/ort-reduced): the list of them is of the model the app pins, and its
 * version is that of the Java half beside it. A model outside the list would
 * not load on a phone ("Kernel not found").
 */
import crypto from 'crypto';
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

/*
 * Security review, December 2026. The libraries are built on the Mac that
 * cuts the release, into a folder of its home's cache, and the build took
 * whatever was there under a marker that says what it was made FROM. Now
 * build.sh writes each library's digest into the repository as it makes it,
 * and Gradle and the Podfile put no other in the app; the sources are held
 * to a commit, and the tools that build them to their digests.
 */
describe('what goes into the app is what was built', () => {
  const made = (...parts: string[]) => crypto.createHash('sha256').update(parts.join('')).digest('hex').slice(0, 16);
  const script = read('tools/ort-reduced/build.sh');
  const [, v, ndk] = /V=([\d.]+); NDK=([\d.]+)/.exec(script)!;
  const ops = read('tools/ort-reduced/ops.config');
  const list = (f: string) => read(f).split('\n').filter(l => l && !l.startsWith('#')).map(l => l.split(/\s+/));

  it('the digests on record are of a build from this list of operations', () => {
    // Another ops.config, another version: run build.sh (and --apple), and commit what they write.
    expect(read('tools/ort-reduced/built-android.sha256').split('\n')[0]).toContain(`(${made(`${v} ${ndk}\n`, ops)})`);
    expect(read('tools/ort-reduced/built-apple.sha256').split('\n')[0]).toContain(`(${made(`${v}\n`, read('tools/ort-reduced/apple.json'), ops)})`);
  });

  it('every library the app takes has one', () => {
    const android = list('tools/ort-reduced/built-android.sha256');
    expect(android.map(l => l[1])).toEqual(['arm64-v8a', 'armeabi-v7a'].flatMap(abi => [`${abi}/libonnxruntime.so`, `${abi}/libonnxruntime4j_jni.so`]));
    const apple = list('tools/ort-reduced/built-apple.sha256');
    expect(apple.map(l => l[1])).toEqual(['iphone', 'mac']);
    for (const [sum] of [...android, ...apple]) expect(sum).toMatch(/^[0-9a-f]{64}$/);
  });

  it('Gradle and the Podfile refuse a library that is not the one on record', () => {
    const gradle = read('android/app/build.gradle');
    const check = gradle.indexOf("if (built[\"${abi.name}/${name}\".toString()] != is)");
    expect(check).toBeGreaterThan(0);
    // Before the copy, and with no way round it for a debug build.
    expect(gradle.indexOf('java.nio.file.Files.copy(ours.toPath()')).toBeGreaterThan(check);
    expect(gradle.slice(check, check + 300)).toContain('throw new GradleException');
    const podfile = read('ios/Podfile');
    const held = podfile.indexOf("Digest::SHA256.file(File.join(small, name)).hexdigest");
    expect(held).toBeGreaterThan(0);
    expect(podfile.indexOf("FileUtils.cp(File.join(small, 'iphone')")).toBeGreaterThan(held);
  });

  it('the sources are a commit, and the tools are held to their digests', () => {
    expect(script).toMatch(/\nREV=[0-9a-f]{40}\n/);
    expect(script).toContain('fetch -q --depth 1 https://github.com/microsoft/onnxruntime "$REV"');
    expect(script).not.toMatch(/git clone/);
    expect(script).toContain('uv pip install -q --require-hashes -r "$HERE/tools.txt"');
    expect(script.match(/uv pip install/g)).toHaveLength(1);
    const tools = read('tools/ort-reduced/tools.txt');
    expect(tools).toContain(`onnxruntime==${v} \\`);
    // Every package named in tools.in is in tools.txt at that version, with a digest under it.
    for (const line of read('tools/ort-reduced/tools.in').split('\n').filter(l => l && !l.startsWith('#'))) {
      expect(tools).toContain(`${line} \\\n    --hash=sha256:`);
    }
  });
});
