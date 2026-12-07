import AVFoundation
import Foundation
import React
#if canImport(onnxruntime_objc)
import onnxruntime_objc
#endif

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

  #if canImport(onnxruntime_objc)
  private var env: ORTEnv?
  private var session: ORTSession?
  #else
  /// Built without ONNX Runtime (its pod could not be installed): nothing to load.
  private var session: AnyObject?
  #endif
  private let lock = NSLock()
  private var ring = [Float](repeating: 0, count: sr * ringSeconds)
  private var written = 0
  private var lastScored = 0
  private var reference = 0.02
  private var zeroSince: Date?
  private var levelSum = 0.0
  private var levelCount = 0

  private var engine: AVAudioEngine?
  private var converter: AVAudioConverter?
  private var timer: DispatchSourceTimer?
  private let queue = DispatchQueue(label: "MihrabReciteHop", qos: .userInitiated)
  private var running = false
  private var hasListeners = false
  private var interruption: NSObjectProtocol?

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
    #if canImport(onnxruntime_objc)
    queue.async {
      do {
        if self.session == nil {
          let env = try ORTEnv(loggingLevel: ORTLoggingLevel.warning)
          let opts = try ORTSessionOptions()
          try opts.setIntraOpNumThreads(2)
          self.session = try ORTSession(env: env, modelPath: "\(dir)/model.int8.onnx", sessionOptions: opts)
          self.env = env
        }
        resolve(Double(MihrabRecite.vocab))
      } catch {
        reject("load-failed", "load-failed:\(error.localizedDescription)", error)
      }
    }
    #else
    reject("load-failed", "load-failed:no-runtime", nil)
    #endif
  }

  @objc func unload() {
    stopNow()
    queue.async {
      self.session = nil
      #if canImport(onnxruntime_objc)
      self.env = nil
      #endif
    }
  }

  /// Log-probabilities of `wave[0..<n]`: T × vocab, and T.
  private func score(_ wave: [Float], _ n: Int) throws -> ([Float], Int)? {
    #if canImport(onnxruntime_objc)
    guard let session = session else { return nil }
    var feats = ReciteFbank.compute(wave, n)
    let frames = feats.count / ReciteFbank.bins
    if frames == 0 { return nil }
    let x = try ORTValue(
      tensorData: NSMutableData(bytes: &feats, length: feats.count * MemoryLayout<Float>.size),
      elementType: ORTTensorElementDataType.float,
      shape: [1, NSNumber(value: frames), NSNumber(value: ReciteFbank.bins)]
    )
    var len = Int64(frames)
    let lens = try ORTValue(
      tensorData: NSMutableData(bytes: &len, length: MemoryLayout<Int64>.size),
      elementType: ORTTensorElementDataType.int64,
      shape: [1]
    )
    let out = try session.run(withInputs: ["x": x, "x_lens": lens], outputNames: ["log_probs", "log_probs_len"], runOptions: nil)
    guard let lp = out["log_probs"], let ln = out["log_probs_len"] else { return nil }
    let lpData = try lp.tensorData() as Data
    let lnData = try ln.tensorData() as Data
    let t = min(Int(lnData.withUnsafeBytes { $0.load(as: Int64.self) }), lpData.count / 4 / MihrabRecite.vocab)
    var arr = [Float](repeating: 0, count: t * MihrabRecite.vocab)
    _ = arr.withUnsafeMutableBytes { lpData.copyBytes(to: $0, count: arr.count * 4) }
    return (arr, t)
    #else
    return nil
    #endif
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
      try audio.setCategory(.playAndRecord, mode: .measurement, options: [.defaultToSpeaker, .allowBluetooth])
      try audio.setActive(true, options: [])
      let engine = AVAudioEngine()
      let input = engine.inputNode
      let inFormat = input.outputFormat(forBus: 0)
      guard inFormat.sampleRate > 0,
            let outFormat = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: Double(MihrabRecite.sr), channels: 1, interleaved: false),
            let converter = AVAudioConverter(from: inFormat, to: outFormat)
      else { reject("no-input", "no-input", nil); return }
      self.converter = converter
      lock.lock()
      ring = [Float](repeating: 0, count: MihrabRecite.sr * MihrabRecite.ringSeconds)
      written = 0
      lastScored = 0
      lock.unlock()
      zeroSince = nil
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
      let timer = DispatchSource.makeTimerSource(queue: queue)
      timer.schedule(deadline: .now() + .milliseconds(Int(hopMs)), repeating: .milliseconds(Int(hopMs)), leeway: .milliseconds(20))
      timer.setEventHandler { [weak self] in self?.hop(perPause) }
      timer.resume()
      self.timer = timer
      resolve(nil)
    } catch {
      stopNow()
      reject("busy", "busy", error)
    }
  }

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
    let n = Int(out.frameLength)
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
    let now = Date()
    if allZero {
      if let since = zeroSince {
        if now.timeIntervalSince(since) > 10 {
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
    emit("reciteWindow", ["logp": data.base64EncodedString(), "T": t, "speech": loud])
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
    lock.lock()
    for i in 0..<ring.count { ring[i] = 0 }
    lock.unlock()
  }

  @objc func stop() { stopNow() }
}
