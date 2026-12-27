/// The iPhone's and the Mac's own player (ios/PrayerApp/MihrabPlayer.swift),
/// played for real: AVFoundation, files with sound in them, and the clock.
///
///     sh contract-tests/swift-player/run.sh
///
/// Built for Mac Catalyst, where the class compiles as it does on an iPhone,
/// against a stand-in for React's event emitter (React.swift). It runs on a Mac
/// with a sound output (muted will do); a machine with none has nothing for a
/// player to keep time by, so this is not in CI.
import AVFoundation
import Foundation
import MediaPlayer
import React

// MARK: Sounds

let folder = FileManager.default.temporaryDirectory.appendingPathComponent("mihrab-player-\(ProcessInfo.processInfo.processIdentifier)")
try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)

func tone(_ name: String, seconds: Double) -> String {
  let url = folder.appendingPathComponent("\(name).wav")
  let format = AVAudioFormat(standardFormatWithSampleRate: 44_100, channels: 1)!
  let file = try! AVAudioFile(forWriting: url, settings: [AVFormatIDKey: kAudioFormatLinearPCM, AVSampleRateKey: 44_100, AVNumberOfChannelsKey: 1, AVLinearPCMBitDepthKey: 16])
  let n = AVAudioFrameCount(seconds * 44_100)
  let b = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: n)!
  b.frameLength = n
  for i in 0..<Int(n) { b.floatChannelData![0][i] = 0.02 * sinf(Float(i) * 0.06) }
  try! file.write(from: b)
  return url.path
}

// MARK: Driving it

struct Said { let at: Double; let name: String; let body: [String: Any] }
var said: [Said] = []
let started = Date()
func now() -> Double { Date().timeIntervalSince(started) }

let p = MihrabPlayer()
p.heard = { name, body in said.append(Said(at: now(), name: name, body: body as? [String: Any] ?? [:])) }
p.startObserving()

func spin(_ s: Double) { RunLoop.main.run(until: Date(timeIntervalSinceNow: s)) }
var failures: [String] = []
var checks = 0
let ok: RCTPromiseResolveBlock = { _ in }
let no: RCTPromiseRejectBlock = { code, _, _ in failures.append("rejected: \(code ?? "")") }
func ask(_ f: (@escaping RCTPromiseResolveBlock, @escaping RCTPromiseRejectBlock) -> Void) -> Any? {
  var out: Any?
  f({ out = $0 }, no)
  return out
}
func add(_ t: [[String: Any]], before: Double = -1) { p.add(t as NSArray, insertBeforeIndex: before, resolve: ok, reject: no) }
func state() -> String { (ask { p.getPlaybackState($0, reject: $1) } as! [String: Any])["state"] as! String }
func progress() -> [String: Double] { ask { p.getProgress($0, reject: $1) } as! [String: Double] }
func index() -> Int { ask { p.getActiveTrackIndex($0, reject: $1) } as! Int }

func expect(_ held: Bool, _ what: String, line: Int = #line) {
  checks += 1
  if !held { failures.append("line \(line): \(what)") }
}
func near(_ a: Double?, _ b: Double, _ slack: Double, _ what: String, line: Int = #line) {
  expect(a != nil && abs(a! - b) <= slack, "\(what): \(a.map { String(format: "%.3f", $0) } ?? "nothing"), not \(b)", line: line)
}

func fresh(_ name: String) {
  print("·", name)
  p.reset(ok, reject: no)
  p.setRepeatMode(0, resolve: ok, reject: no)
  p.setRate(1, resolve: ok, reject: no)
  spin(0.2)
  said = []
}
func changes() -> [Said] { said.filter { $0.name == "playback-active-track-changed" && $0.body["track"] != nil } }
func names() -> [String] { changes().map { ($0.body["track"] as! [String: Any])["id"] as! String } }
func states() -> [String] { said.filter { $0.name == "playback-state" }.map { $0.body["state"] as! String } }
func theEnd() -> Said? { said.first { $0.name == "playback-queue-ended" } }
func waitEnd(_ limit: Double) { let t = now(); while now() - t < limit && theEnd() == nil { spin(0.02) } }

func file(_ id: String, _ url: String, _ more: [String: Any] = [:]) -> [String: Any] {
  ["id": id, "url": url, "title": "Al-Fatihah · \(id)", "artist": "a reciter", "album": "Al-Fatihah"].merging(more) { $1 }
}

let a = tone("a", seconds: 1.0), b = tone("b", seconds: 1.0), c = tone("c", seconds: 1.0)
let surah = tone("surah", seconds: 6.0)

p.setup([:], resolve: ok, reject: no)

// MARK: What it must do

fresh("ayahs of a file each, without the silence at their ends")
add([file("1", a, ["trimStart": 0.2, "trimEnd": 0.3]), file("2", b, ["trimStart": 0.1]), file("3", c)])
p.play(ok, reject: no)
waitEnd(8)
expect(names() == ["1", "2", "3"], "went through \(names())")
let t = changes().map(\.at)
if t.count == 3 {
  // From its start to its end: 0.5 s, then 0.9 s.
  near(t[1] - t[0], 0.5, 0.35, "the first ayah's length")
  near(t[2] - t[1], 0.9, 0.12, "the second's, the join in it")
}
expect(!states().contains("paused"), "paused between ayahs: \(states())")
expect(states().last == "ended", "ended as \(states().last ?? "nothing")")
expect(said.filter { $0.name == "playback-queue-ended" }.count == 1, "the end said once")

fresh("ayahs cut from the surah's one file: the last does not run on into the rest of it")
add([file("1", surah, ["trimStart": 1.0, "clipEnd": 1.6]), file("2", surah, ["trimStart": 1.7, "clipEnd": 2.3])])
p.play(ok, reject: no)
spin(0.35)
expect((progress()["position"] ?? 0) >= 0.99, "it starts inside the file, at \(progress()["position"] ?? -1)")
near(progress()["duration"], 6.0, 0.05, "the file's own length, which the app checks the clips against")
waitEnd(6)
expect(names() == ["1", "2"], "went through \(names())")
near(theEnd()?.body["position"] as? Double, 2.3, 0.08, "it stopped at the last clip's end")

fresh("the memorising drill: round again from the first clip")
p.setRepeatMode(2, resolve: ok, reject: no)
add([file("1", surah, ["trimStart": 1.0, "clipEnd": 1.4]), file("2", surah, ["trimStart": 2.0, "clipEnd": 2.4])])
p.play(ok, reject: no)
spin(2.6)
expect(names().prefix(5) == ["1", "2", "1", "2", "1"], "went \(names())")
expect(state() == "playing", "still going: \(state())")

fresh("the same ayah again and again")
p.setRepeatMode(1, resolve: ok, reject: no)
add([file("1", surah, ["trimStart": 1.0, "clipEnd": 1.4]), file("2", b)])
p.play(ok, reject: no)
spin(1.7)
expect(names() == ["1"], "no other ayah: \(names())")
expect(state() == "playing", "still going: \(state())")
expect((progress()["position"] ?? 9) < 1.5, "in the clip: \(progress()["position"] ?? -1)")

fresh("paused, a skip stays paused; playing, it stays playing")
add([file("1", surah), file("2", surah, ["trimStart": 3.0, "clipEnd": 4.0]), file("3", c)])
p.play(ok, reject: no)
spin(0.4)
p.pause(ok, reject: no)
expect(state() == "paused", state())
p.skip(1, initialPosition: -1, resolve: ok, reject: no)
spin(0.5)
expect(index() == 1 && state() == "ready", "at \(index()), \(state())")
near(progress()["position"], 3.0, 0.02, "at the ayah's own start")
p.play(ok, reject: no)
spin(0.3)
p.skip(0, initialPosition: 2.5, resolve: ok, reject: no)
spin(0.4)
expect(state() == "playing", state())
expect((progress()["position"] ?? 0) > 2.5 && (progress()["position"] ?? 9) < 3.2, "from where it was asked: \(progress()["position"] ?? -1)")

fresh("the queue is changed ahead of the ayah playing")
add([file("1", a), file("2", b), file("3", c)])
p.play(ok, reject: no)
spin(0.3)
p.remove([1] as NSArray, resolve: ok, reject: no)
add([file("2'", surah, ["trimStart": 1.0, "clipEnd": 1.3])], before: 1)
add([file("0", b)], before: 0)
expect(index() == 1, "the one playing moved with its place: \(index())")
waitEnd(6)
expect(names() == ["1", "2'", "3"], "went \(names())")

fresh("a file that is not there is said, at its own ayah, and is not passed over")
add([file("1", a), file("2", folder.path + "/gone.mp3"), file("3", c)])
p.play(ok, reject: no)
spin(2.5)
expect(names() == ["1", "2"], "went \(names())")
expect(state() == "error", state())
expect(said.contains { $0.name == "playback-error" }, "the error is an event")
p.skip(2, initialPosition: -1, resolve: ok, reject: no)
spin(0.5)
expect(state() == "playing", "and it can go on from there: \(state())")

fresh("twice as fast, and through the join")
p.setRate(2, resolve: ok, reject: no)
add([file("1", surah, ["trimStart": 0.5, "clipEnd": 1.5]), file("2", surah, ["trimStart": 2.0, "clipEnd": 3.0])])
p.play(ok, reject: no)
waitEnd(4)
if let first = changes().first?.at, let end = theEnd()?.at { near(end - first, 1.0, 0.4, "two seconds in one") }

fresh("ayahs that follow on in one file, twice as fast: no silence between them")
p.setRate(2, resolve: ok, reject: no)
add((0..<5).map { i in file("\(i + 1)", surah, ["trimStart": 0.5 + Double(i), "clipEnd": 1.5 + Double(i)]) })
p.play(ok, reject: no)
waitEnd(6)
expect(names() == ["1", "2", "3", "4", "5"], "went \(names())")
expect(!states().dropFirst(states().firstIndex(of: "playing") ?? 0).contains { $0 == "loading" || $0 == "buffering" }, "stopped between: \(states())")
let through = changes()
if through.count == 5 {
  for i in 2..<5 { near(through[i].at - through[i - 1].at, 0.5, 0.08, "ayah \(i)") }
  near((through[3].body["lastPosition"] as? Double), 3.5, 0.001, "where the one before ended")
}

fresh("and the ayah after is taken out as it plays: it ends where it should")
add([file("1", surah, ["trimStart": 0.5, "clipEnd": 1.3]), file("2", surah, ["trimStart": 1.3, "clipEnd": 2.0]), file("3", c)])
p.play(ok, reject: no)
spin(0.4)
p.remove([1] as NSArray, resolve: ok, reject: no)
waitEnd(4)
expect(names() == ["1", "3"], "went \(names())")

fresh("one ayah again and again of a file that goes on")
p.setRepeatMode(1, resolve: ok, reject: no)
add([file("1", surah, ["trimStart": 1.0, "clipEnd": 1.5]), file("2", surah, ["trimStart": 1.5, "clipEnd": 2.0])])
p.play(ok, reject: no)
spin(1.4)
expect(names() == ["1"], "no other: \(names())")
p.setRepeatMode(0, resolve: ok, reject: no)
waitEnd(3)
expect(names() == ["1", "2"], "and on when it is let: \(names())")

fresh("a place further on in the file is the ayah there")
add((0..<4).map { i in file("\(i + 1)", surah, ["trimStart": Double(i), "clipEnd": 1.0 + Double(i)]) })
p.play(ok, reject: no)
spin(0.3)
p.seekTo(2.5, resolve: ok, reject: no)
spin(0.3)
expect(index() == 2, "at \(index())")
waitEnd(3)
expect(names() == ["1", "2", "3", "4"], "went \(names())")

fresh("a call: paused, and on again after it; not where the listener paused it himself")
add([file("1", surah)])
p.play(ok, reject: no)
spin(0.5)
func interruption(_ type: AVAudioSession.InterruptionType, resume: Bool = false) {
  NotificationCenter.default.post(name: AVAudioSession.interruptionNotification, object: nil, userInfo: [
    AVAudioSessionInterruptionTypeKey: type.rawValue,
    AVAudioSessionInterruptionOptionKey: resume ? AVAudioSession.InterruptionOptions.shouldResume.rawValue : UInt(0),
  ])
  spin(0.3)
}
interruption(.began)
expect(state() == "paused", state())
interruption(.ended, resume: true)
expect(state() == "playing", state())
interruption(.began)
p.pause(ok, reject: no)
interruption(.ended, resume: true)
expect(state() == "paused", "started over the listener's pause")
p.play(ok, reject: no)
spin(0.2)
interruption(.began)
interruption(.ended)
expect(state() == "paused", "the system did not say to go on")

fresh("the lock screen")
add([file("1", surah, ["trimStart": 2.0, "clipEnd": 5.0])])
p.play(ok, reject: no)
spin(0.6)
let info = MPNowPlayingInfoCenter.default().nowPlayingInfo ?? [:]
expect(info[MPMediaItemPropertyTitle] as? String == "Al-Fatihah · 1", "title \(info[MPMediaItemPropertyTitle] ?? "none")")
near(info[MPMediaItemPropertyPlaybackDuration] as? Double, 6.0, 0.05, "length")
expect((info[MPNowPlayingInfoPropertyPlaybackRate] as? NSNumber)?.doubleValue == 1, "rate \(info[MPNowPlayingInfoPropertyPlaybackRate] ?? "none")")
p.reset(ok, reject: no)
expect(MPNowPlayingInfoCenter.default().nowPlayingInfo == nil, "gone when it is")
expect(state() == "none" && index() == -1, "nothing left: \(state()) \(index())")

fresh("stopped, then played: from the start of the same ayah")
add([file("1", a), file("2", surah, ["trimStart": 1.0, "clipEnd": 3.0])])
p.skip(1, initialPosition: -1, resolve: ok, reject: no)
p.play(ok, reject: no)
spin(0.5)
p.stop(ok, reject: no)
expect(state() == "stopped", state())
p.play(ok, reject: no)
spin(0.3)
expect(index() == 1 && state() == "playing", "\(index()) \(state())")
expect((progress()["position"] ?? 9) < 1.6, "at \(progress()["position"] ?? -1)")

p.reset(ok, reject: no)
try? FileManager.default.removeItem(at: folder)
print(failures.isEmpty ? "ok: \(checks) checks" : failures.map { "✗ \($0)" }.joined(separator: "\n"))
exit(failures.isEmpty ? 0 : 1)
