import AVFoundation
import Foundation
import React

/**
 The model, as MihrabRecite.mm runs it over ONNX Runtime's C++ API
 (`ReciteOrt`, there only when the runtime's pod is installed:
 ios/MihrabOnnxRuntime.podspec). Found by name, so this file builds with or
 without it.
 */
@objc(ReciteScorer)
protocol ReciteScorer: NSObjectProtocol {
  func loadModel(_ path: String) throws
  /// Log-probabilities (T × vocab floats) of `frames` × `bins` features, T as the model reports it.
  func run(_ feats: Data, frames: Int, bins: Int, vocab: Int) throws -> Data
}

/**
 The microphone and the recitation model on iPhone, iPad and Mac
 (docs/quran-recite-build.md §3.5) — the twin of MihrabReciteModule.kt.

 The input node's tap is converted to 16 kHz mono float and kept in a
 six-second ring. Every hop a timer takes the ring's last five seconds,
 computes the features (ReciteFbank), runs the model and sends the
 log-probabilities with the window's loudness per 100 ms. Per pause on a
 slow device: only after half a second quieter than a tenth of the loud
 reference. Nothing of the audio leaves the ring: no file, no log.
 An interruption (a call, Siri, another app taking the session) stops it
 and says so.
 */
@objc(MihrabRecite)
class MihrabRecite: RCTEventEmitter {
  private static let sr = ReciteFbank.sampleRate
  private static let ringSeconds = 6
  private static let windowSeconds = 5.0
  private static let vocab = 31

  private var session: ReciteScorer?
  private let lock = NSLock()
  private var ring = [Float](repeating: 0, count: sr * ringSeconds)
  private var written = 0
  private var lastScored = 0
  private var reference = 0.02
  /// Seconds since 1970 when the input first went silent (a Double, not a
  /// Date: see `beforeCategory` on why this class keeps plain stored types).
  private var zeroSince: Double?
  private var levelSum = 0.0
  private var levelCount = 0

  private var engine: AVAudioEngine?
  #if DEBUG
  /// DEBUG BUILDS ONLY: a recitation read in place of the microphone (see `debugFeed`).
  private var feed: [Float]? = nil
  private var feedAt = 0
  private var feedTimer: DispatchSourceTimer?
  /// Its own queue: on `queue` it would wait behind every model run and
  /// arrive slower than speech.
  private let feedQueue = DispatchQueue(label: "mihrab.recite.feed")
  #endif
  private var converter: AVAudioConverter?
  private var timer: DispatchSourceTimer?
  private let queue = DispatchQueue(label: "MihrabReciteHop", qos: .userInitiated)
  private var running = false
  /// What JavaScript is looking for (`lookFor`), kept as plain values under `lock`; empty: nothing.
  private var lookWords = ""
  private var lookStart = 0
  private var hasListeners = false
  private var interruption: NSObjectProtocol?
  /// The audio session as it was before listening, put back on stop — kept
  /// as raw values. A stored property of a tuple of AVFAudio's types needs
  /// its class metadata built at run time, and React Native registers this
  /// class at load (RCT_EXPORT_MODULE): the app was killed at launch with
  /// "Swift class MihrabRecite with a metadata initializer is not allowed
  /// to be non-lazy".
  private var beforeCategory: String?
  private var beforeMode: String?
  private var beforeOptions: UInt = 0

  @objc override static func requiresMainQueueSetup() -> Bool { false }

  override func supportedEvents() -> [String]! {
    ["reciteWindow", "reciteLevel", "reciteInterrupted", "reciteSilentInput"]
  }
  override func startObserving() { hasListeners = true }
  override func stopObserving() { hasListeners = false }

  private func emit(_ name: String, _ body: [String: Any]) {
    if hasListeners { sendEvent(withName: name, body: body) }
  }

  // MARK: permission

  private func permissionString() -> String {
    switch AVAudioSession.sharedInstance().recordPermission {
    case .granted: return "granted"
    case .denied: return "blocked"
    default: return "undetermined"
    }
  }

  @objc(permission:rejecter:)
  func permission(_ resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
    resolve(permissionString())
  }

  @objc(requestPermission:rejecter:)
  func requestPermission(_ resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
    AVAudioSession.sharedInstance().requestRecordPermission { granted in
      // iOS asks once; a refusal after that is the Settings app's to change.
      resolve(granted ? "granted" : "blocked")
    }
  }

  // MARK: model

  @objc(load:resolver:rejecter:)
  func load(_ dir: NSString, resolver resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
    // Built without ONNX Runtime (MIHRAB_NO_ORT=1): no scorer, no listening.
    guard let scorerClass = NSClassFromString("ReciteOrt") as? NSObject.Type else {
      reject("load-failed", "load-failed:no-runtime", nil)
      return
    }
    queue.async {
      do {
        if self.session == nil {
          guard let scorer = scorerClass.init() as? ReciteScorer else {
            reject("load-failed", "load-failed:no-runtime", nil)
            return
          }
          try scorer.loadModel("\(dir)/model.int8.onnx")
          self.session = scorer
        }
        resolve(Double(MihrabRecite.vocab))
      } catch {
        reject("load-failed", "load-failed:\(error.localizedDescription)", error)
      }
    }
  }

  @objc func unload() {
    stopNow()
    queue.async {
      self.session = nil
    }
  }

  /// Log-probabilities of `wave[0..<n]`: T × vocab, and T.
  private func score(_ wave: [Float], _ n: Int) throws -> ([Float], Int)? {
    guard let session = session else { return nil }
    let feats = ReciteFbank.compute(wave, n)
    let frames = feats.count / ReciteFbank.bins
    if frames == 0 { return nil }
    let data = feats.withUnsafeBufferPointer { Data(buffer: $0) }
    let out = try session.run(data, frames: frames, bins: ReciteFbank.bins, vocab: MihrabRecite.vocab)
    let t = out.count / 4 / MihrabRecite.vocab
    let count = t * MihrabRecite.vocab
    var arr = [Float](repeating: 0, count: count)
    _ = arr.withUnsafeMutableBytes { out.copyBytes(to: $0, count: count * 4) }
    return (arr, t)
  }

  @objc(benchmark:rejecter:)
  func benchmark(_ resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
    queue.async {
      var g = SystemRandomNumberGenerator()
      let wave = (0..<(MihrabRecite.sr * 2)).map { _ in Float.random(in: -0.05...0.05, using: &g) }
      var times: [Double] = []
      do {
        for _ in 0..<3 {
          let t0 = CFAbsoluteTimeGetCurrent()
          guard try self.score(wave, wave.count) != nil else { throw NSError(domain: "recite", code: 1) }
          times.append(CFAbsoluteTimeGetCurrent() - t0)
        }
        times.sort()
        resolve(times[1])
      } catch {
        reject("benchmark-failed", "benchmark-failed", error)
      }
    }
  }

  // MARK: microphone

  @objc(start:perPause:resolver:rejecter:)
  func start(_ hopMs: Double, perPause: Bool, resolver resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
    if running { reject("busy", "busy", nil); return }
    if session == nil { reject("not-loaded", "not-loaded", nil); return }
    if AVAudioSession.sharedInstance().recordPermission != .granted { reject("no-permission", "no-permission", nil); return }
    do {
      let audio = AVAudioSession.sharedInstance()
      // Record only: nothing plays while listening (the session ends a
      // recitation that is playing), and no Bluetooth option, so a headset is
      // not switched into its call mode — the system's own route is used.
      // What the session was is put back on stop, for the reciter's playback.
      beforeCategory = audio.category.rawValue
      beforeMode = audio.mode.rawValue
      beforeOptions = audio.categoryOptions.rawValue
      #if DEBUG
      // The feed does not touch the microphone at all: a simulator reaching
      // the Mac's input can stall in coreaudiod and abort the app.
      if let f = MihrabRecite.debugFeed() {
        resetRing()
        feed = f
        feedAt = 0
        let chunk = MihrabRecite.sr / 10
        let ft = DispatchSource.makeTimerSource(queue: feedQueue)
        ft.schedule(deadline: .now(), repeating: .milliseconds(100), leeway: .milliseconds(5))
        ft.setEventHandler { [weak self] in
          guard let self = self, self.running, let f = self.feed else { return }
          var part = [Float](repeating: 0, count: chunk)
          for i in 0..<chunk {
            part[i] = self.feedAt < f.count ? f[self.feedAt] : Float.random(in: -0.0002...0.0002)
            self.feedAt += 1
          }
          part.withUnsafeMutableBufferPointer { self.ingest($0.baseAddress!, chunk) }
        }
        feedTimer = ft
        running = true
        ft.resume()
        startHops(hopMs, perPause)
        resolve(nil)
        return
      }
      #endif
      try audio.setCategory(.record, mode: .measurement, options: [])
      try audio.setActive(true, options: [])
      let engine = AVAudioEngine()
      let input = engine.inputNode
      let inFormat = input.outputFormat(forBus: 0)
      guard inFormat.sampleRate > 0,
            let outFormat = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: Double(MihrabRecite.sr), channels: 1, interleaved: false),
            let converter = AVAudioConverter(from: inFormat, to: outFormat)
      else { reject("no-input", "no-input", nil); return }
      self.converter = converter
      resetRing()
      input.installTap(onBus: 0, bufferSize: 2048, format: inFormat) { [weak self] buffer, _ in
        self?.take(buffer, outFormat)
      }
      try engine.start()
      self.engine = engine
      running = true
      interruption = NotificationCenter.default.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: .main) { [weak self] note in
        guard let raw = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
              AVAudioSession.InterruptionType(rawValue: raw) == .began else { return }
        self?.interrupted("call")
      }
      startHops(hopMs, perPause)
      resolve(nil)
    } catch {
      stopNow()
      reject("busy", "busy", error)
    }
  }

  private func resetRing() {
    lock.lock()
    ring = [Float](repeating: 0, count: MihrabRecite.sr * MihrabRecite.ringSeconds)
    written = 0
    lastScored = 0
    lock.unlock()
    zeroSince = nil
  }

  private func startHops(_ hopMs: Double, _ perPause: Bool) {
    let timer = DispatchSource.makeTimerSource(queue: queue)
    timer.schedule(deadline: .now() + .milliseconds(Int(hopMs)), repeating: .milliseconds(Int(hopMs)), leeway: .milliseconds(20))
    timer.setEventHandler { [weak self] in self?.hop(perPause) }
    timer.resume()
    self.timer = timer
  }

  #if DEBUG
  /// DEBUG BUILDS ONLY: a simulator has the Mac's microphone and no reciter
  /// in front of it. Raw 16 kHz mono float32 (little-endian) samples at
  /// `Documents/recite-feed.f32` are listened to instead, from the start of
  /// each session. `xcrun simctl get_app_container booted <id> data`.
  /// Release builds do not have this code at all.
  private static func debugFeed() -> [Float]? {
    guard let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first,
          let data = try? Data(contentsOf: docs.appendingPathComponent("recite-feed.f32")) else { return nil }
    NSLog("MihrabRecite: debug feed, %d s", data.count / 4 / MihrabRecite.sr)
    return data.withUnsafeBytes { Array($0.bindMemory(to: Float.self)) }
  }
  #endif

  private func take(_ buffer: AVAudioPCMBuffer, _ outFormat: AVAudioFormat) {
    guard let converter = converter else { return }
    let ratio = outFormat.sampleRate / buffer.format.sampleRate
    let capacity = AVAudioFrameCount(Double(buffer.frameLength) * ratio) + 16
    guard let out = AVAudioPCMBuffer(pcmFormat: outFormat, frameCapacity: capacity) else { return }
    var fed = false
    var error: NSError?
    converter.convert(to: out, error: &error) { _, status in
      if fed {
        status.pointee = .noDataNow
        return nil
      }
      fed = true
      status.pointee = .haveData
      return buffer
    }
    guard error == nil, let data = out.floatChannelData?[0] else { return }
    ingest(data, Int(out.frameLength))
  }

  /// 16 kHz samples into the ring, the level meter and the silence check.
  /// From the microphone, or (debug builds) the feed: a faint hiss once the
  /// feed has run out, since exact zeros read as "no sound is coming from
  /// the microphone".
  private func ingest(_ data: UnsafeMutablePointer<Float>, _ n: Int) {
    var allZero = true
    lock.lock()
    for i in 0..<n {
      let v = data[i]
      ring[(written + i) % ring.count] = v
      levelSum += Double(v) * Double(v)
      if v != 0 { allZero = false }
    }
    written += n
    levelCount += n
    lock.unlock()
    if levelCount >= MihrabRecite.sr / 10 {
      let rms = sqrt(levelSum / Double(levelCount))
      emit("reciteLevel", ["level": min(1.0, rms / max(reference, 1e-4))])
      levelSum = 0
      levelCount = 0
    }
    let now = Date().timeIntervalSince1970
    if allZero {
      if let since = zeroSince {
        if now - since > 10 {
          emit("reciteSilentInput", [:])
          zeroSince = now
        }
      } else {
        zeroSince = now
      }
    } else {
      zeroSince = nil
    }
  }

  private func hop(_ perPause: Bool) {
    guard running else { return }
    lock.lock()
    let total = written
    let n = min(total, Int(Double(MihrabRecite.sr) * MihrabRecite.windowSeconds))
    var wave = [Float](repeating: 0, count: n)
    for i in 0..<n { wave[i] = ring[(total - n + i) % ring.count] }
    lock.unlock()
    guard n >= MihrabRecite.sr / 2, total > lastScored else { return }
    let loud = ReciteFbank.loudness(wave, n % (MihrabRecite.sr / 10), n)
    let sorted = loud.sorted()
    let top = sorted.isEmpty ? 0 : sorted[Int(0.95 * Double(sorted.count - 1))]
    reference = max(reference * 0.98, top, 0.02)
    let quietTail = loud.count >= 5 && loud.suffix(5).allSatisfy { $0 < 0.1 * reference }
    if perPause && !quietTail { return }
    guard let (lp, t) = try? score(wave, n) else { return }
    let data = lp.withUnsafeBufferPointer { Data(buffer: $0) }
    var body: [String: Any] = ["logp": data.base64EncodedString(), "T": t, "speech": loud]
    lock.lock()
    let (words, startMax) = (lookWords, lookStart)
    lock.unlock()
    if !words.isEmpty {
      // Against the words looked for: what forced.ts would answer, worked out here.
      let r = ReciteForced.force(lp, t, words.split(separator: " ", omittingEmptySubsequences: false).map(String.init), startMax)
      body["matched"] = [
        "words": words, "startMax": startMax, "present": r.present, "last": r.last,
        "elsewhere": r.elsewhere, "letters": ReciteForced.greedy(lp, t),
      ] as [String: Any]
    }
    emit("reciteWindow", body)
    lastScored = total
  }

  private func interrupted(_ reason: String) {
    guard running else { return }
    stopNow()
    emit("reciteInterrupted", ["reason": reason])
  }

  private func stopNow() {
    running = false
    timer?.cancel()
    timer = nil
    #if DEBUG
    feedTimer?.cancel()
    feedTimer = nil
    feedQueue.sync { feed = nil }
    #endif
    if let engine = engine {
      engine.inputNode.removeTap(onBus: 0)
      engine.stop()
    }
    engine = nil
    converter = nil
    if let o = interruption {
      NotificationCenter.default.removeObserver(o)
      interruption = nil
    }
    try? AVAudioSession.sharedInstance().setActive(false, options: [.notifyOthersOnDeactivation])
    if let category = beforeCategory, let mode = beforeMode {
      try? AVAudioSession.sharedInstance().setCategory(
        AVAudioSession.Category(rawValue: category),
        mode: AVAudioSession.Mode(rawValue: mode),
        options: AVAudioSession.CategoryOptions(rawValue: beforeOptions))
      beforeCategory = nil
      beforeMode = nil
    }
    lock.lock()
    lookWords = ""
    for i in 0..<ring.count { ring[i] = 0 }
    lock.unlock()
  }

  @objc(lookFor:startMax:)
  func lookFor(_ words: String, startMax: Double) {
    lock.lock()
    lookWords = words
    lookStart = Int(startMax)
    lock.unlock()
  }

  @objc func stop() { stopNow() }
}
