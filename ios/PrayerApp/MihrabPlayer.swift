import AVFoundation
import Foundation
import MediaPlayer
import os
import React
import UIKit

/**
 The recitation's player on iPhone, iPad and the Mac: AVQueuePlayer behind the
 calls and events `src/quran/audio/mihrabPlayer.ts` speaks, which Android's
 own player (android/…/player/) answers too. SWITCHED OFF until it has been
 lived with (`enginePlayer.ios.ts` says how to turn it on); until then
 react-native-track-player plays.

 THE QUEUE IS OURS, not AVQueuePlayer's. A track is one ayah — a file of its
 own, or a clip of the surah's — and a queue holds hundreds. AVFoundation is
 given the current one and the one after it, so the next is loaded before it
 is needed, and everything else stays a dictionary.

 THE JOINS ARE THE ITEMS' OWN. `trimStart` and `clipEnd` (seconds from the
 file's start) and `trimEnd` (seconds before its end) are set on the item: it
 starts at the one and ends at the other, and the queue goes on by itself.
 With the library they were timers in JavaScript (seams.ts).

 AYAHS THAT FOLLOW ON IN ONE FILE HAVE NO JOIN. They are one item, played
 through, and the place in the queue moves as each ayah's end goes by
 (`runEnd`, `crossed`). As items of their own they were joined without a gap
 at the reciter's speed and with a third of a second of silence at twice it.

 Everything runs on the main queue: AVPlayer's observers and the lock screen
 want it, and there is then no order of events to reason about.
 */
@objc(MihrabPlayer)
final class MihrabPlayer: RCTEventEmitter {

  // MARK: What is queued

  /// One entry, with a number of its own: the same ayah may be queued many times.
  private struct Entry {
    let serial: Int
    let track: [String: Any]

    private func seconds(_ key: String) -> Double? {
      guard let v = (track[key] as? NSNumber)?.doubleValue, v > 0 else { return nil }
      return v
    }
    var start: Double { seconds("trimStart") ?? 0 }
    var clipEnd: Double? { seconds("clipEnd") }
    var trimEnd: Double? { seconds("trimEnd") }
    var url: URL? { (track["url"] as? String).flatMap(MihrabPlayer.url(from:)) }
  }

  private final class Item: AVPlayerItem {
    var serial = 0
    var start = 0.0
    var watch: NSKeyValueObservation?
  }

  private var entries: [Entry] = []
  private var index = -1
  private var nextSerial = 1
  private var repeatMode = 0 // RepeatMode: 0 off, 1 the track, 2 the queue

  // MARK: What is playing

  private let player = AVQueuePlayer()
  private var rate: Float = 1
  /// What the listener asked for, whatever the player is doing at the moment.
  private var wantsToPlay = false
  private var stopped = false
  private var ended = false
  private var failure: (code: String, message: String)?
  /// Paused by a call, as against loaded and never started.
  private var paused = false
  private var resumeAfterInterruption = false
  private var said = "none"

  /// The item of the entry at `index`. Kept here because AVQueuePlayer lets go
  /// of one it could not open before it says why.
  private var current: Item?

  private var ready = false
  private var observers: [NSObjectProtocol] = []
  private var watches: [NSKeyValueObservation] = []
  private var clock: Any?
  /// Where the ayahs of the current item end, as it plays through them.
  private var ends: (times: [Double], token: Any)?
  /// The files in hand, by address: a surah's clips share one, and what was
  /// fetched of it for one ayah is there for the next.
  private var assets: [(url: URL, asset: AVURLAsset)] = []

  @objc override static func requiresMainQueueSetup() -> Bool { true }
  override var methodQueue: DispatchQueue { .main }

  override func supportedEvents() -> [String]! {
    [
      "playback-state", "playback-error", "playback-queue-ended", "playback-active-track-changed",
      "playback-progress-updated", "remote-play", "remote-pause", "remote-stop", "remote-next",
      "remote-previous", "remote-seek", "remote-duck",
    ]
  }

  private var listened = false
  override func startObserving() { listened = true }
  override func stopObserving() { listened = false }

  /// What it said and when, for whoever listens (`log stream --level debug
  /// --predicate 'subsystem == "mihrab.player"'`); kept nowhere.
  private static let log = Logger(subsystem: "mihrab.player", category: "events")

  private func emit(_ name: String, _ body: [String: Any]? = nil) {
    Self.log.debug("\(name, privacy: .public) \(body?["state"] as? String ?? "", privacy: .public) #\(self.index) \(self.position(), format: .fixed(precision: 3)) of \(self.duration(), format: .fixed(precision: 3))")
    if listened { sendEvent(withName: name, body: body) }
  }

  override func invalidate() {
    DispatchQueue.main.async { [self] in
      player.removeAllItems()
      observers.forEach(NotificationCenter.default.removeObserver)
      observers = []
      watches = []
      if let clock { player.removeTimeObserver(clock) }
      clock = nil
      watchEnds([])
    }
    super.invalidate()
  }

  // MARK: Setting up

  @objc(setup:resolve:reject:)
  func setup(_ options: NSDictionary, resolve: RCTPromiseResolveBlock, reject: RCTPromiseRejectBlock) {
    if !ready {
      ready = true
      player.actionAtItemEnd = .advance
      player.allowsExternalPlayback = false
      watch()
      bindRemote()
    }
    resolve(nil)
  }

  private func watch() {
    watches.append(player.observe(\.currentItem, options: [.new, .old]) { [weak self] _, _ in
      DispatchQueue.main.async { self?.itemChanged() }
    })
    watches.append(player.observe(\.timeControlStatus) { [weak self] _, _ in
      DispatchQueue.main.async { self?.stateChanged() }
    })
    clock = player.addPeriodicTimeObserver(forInterval: CMTime(value: 1, timescale: 1), queue: .main) { [weak self] _ in
      guard let self, self.state() == "playing" else { return }
      var body = self.progress()
      body["track"] = self.index
      self.emit("playback-progress-updated", body)
    }
    let on = { (name: Notification.Name, object: Any?, run: @escaping (Notification) -> Void) in
      self.observers.append(NotificationCenter.default.addObserver(forName: name, object: object, queue: .main, using: run))
    }
    on(.AVPlayerItemDidPlayToEndTime, nil) { [weak self] in self?.playedToEnd($0.object as? Item) }
    on(.AVPlayerItemFailedToPlayToEndTime, nil) { [weak self] note in
      guard let self, let item = note.object as? Item, item === self.current else { return }
      self.failed(note.userInfo?[AVPlayerItemFailedToPlayToEndTimeErrorKey] as? Error)
    }
    on(AVAudioSession.interruptionNotification, nil) { [weak self] in self?.interrupted($0) }
    // The audio server started over: every player and item made before is dead.
    on(AVAudioSession.mediaServicesWereResetNotification, nil) { [weak self] _ in
      guard let self, self.index >= 0, !self.stopped, !self.ended else { return }
      let at = self.position()
      self.assets = []
      self.load(self.index, at: at, announce: false)
    }
  }

  // MARK: The session

  /**
   The category is set at each start, not once: the adhan and Recite set
   their own on the one session the app has (AdhanPlayer.swift,
   MihrabRecite.swift).
   */
  private func activateSession() {
    let s = AVAudioSession.sharedInstance()
    do {
      try s.setCategory(.playback, mode: .spokenAudio, policy: .longFormAudio, options: [])
    } catch {
      try? s.setCategory(.playback, mode: .spokenAudio, options: [])
    }
    try? s.setActive(true)
  }

  private func interrupted(_ note: Notification) {
    guard let raw = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
          let type = AVAudioSession.InterruptionType(rawValue: raw) else { return }
    if type == .began {
      guard wantsToPlay else { return }
      resumeAfterInterruption = true
      wantsToPlay = false
      paused = true
      player.pause()
      stateChanged()
      return
    }
    let options = AVAudioSession.InterruptionOptions(rawValue: note.userInfo?[AVAudioSessionInterruptionOptionKey] as? UInt ?? 0)
    let resume = resumeAfterInterruption && options.contains(.shouldResume)
    resumeAfterInterruption = false
    if resume { start() }
  }

  // MARK: Items

  private static func url(from text: String) -> URL? {
    if text.hasPrefix("/") { return URL(fileURLWithPath: text) }
    return URL(string: text) ?? text.addingPercentEncoding(withAllowedCharacters: .urlFragmentAllowed).flatMap(URL.init(string:))
  }

  private func asset(_ url: URL) -> AVURLAsset {
    if let i = assets.firstIndex(where: { $0.url == url }) {
      let held = assets.remove(at: i)
      assets.append(held)
      return held.asset
    }
    // The exact length, which a VBR file only says when it is read through:
    // `trimEnd` counts from it.
    let made = AVURLAsset(url: url, options: [AVURLAssetPreferPreciseDurationAndTimingKey: url.isFileURL])
    assets.append((url, made))
    if assets.count > 3 { assets.removeFirst() }
    return made
  }

  private func time(_ seconds: Double) -> CMTime { CMTime(seconds: seconds, preferredTimescale: 48_000) }

  private func item(for e: Entry, at position: Double? = nil) -> Item? {
    guard let url = e.url else { return nil }
    let asset = asset(url)
    let item = Item(asset: asset)
    item.serial = e.serial
    item.start = position ?? e.start
    // A voice slowed down or hurried stays a voice.
    item.audioTimePitchAlgorithm = .timeDomain
    if item.start > 0 { item.seek(to: time(item.start), toleranceBefore: .zero, toleranceAfter: .zero, completionHandler: nil) }
    if let end = e.clipEnd {
      item.forwardPlaybackEndTime = time(end)
    } else if let trim = e.trimEnd {
      asset.loadValuesAsynchronously(forKeys: ["duration"]) { [weak self, weak item, weak asset] in
        DispatchQueue.main.async {
          guard let self, let item, let asset, asset.statusOfValue(forKey: "duration", error: nil) == .loaded else { return }
          let length = asset.duration.seconds
          if length.isFinite, trim < length { item.forwardPlaybackEndTime = self.time(length - trim) }
        }
      }
    }
    item.watch = item.observe(\.status) { [weak self] item, _ in
      DispatchQueue.main.async { self?.statusChanged(item) }
    }
    return item
  }

  /// The longest silence between two ayahs of a file that is played through.
  private static let breath = 0.6

  /// The last entry the current item plays through to: each begins in the
  /// same file where the one before it ends.
  private func runEnd() -> Int {
    guard repeatMode != 1, var end = entries[index].clipEnd else { return index }
    var i = index
    while i + 1 < entries.count, let next = entries[i + 1].clipEnd, entries[i + 1].url == entries[i].url,
          (-0.05...Self.breath).contains(entries[i + 1].start - end), next > end {
      end = next
      i += 1
    }
    return i
  }

  private func following(_ i: Int) -> Int? {
    guard index >= 0, !entries.isEmpty else { return nil }
    if repeatMode == 1 { return index }
    if i + 1 < entries.count { return i + 1 }
    return repeatMode == 2 ? 0 : nil
  }

  /// The current item goes on to the end of its last ayah. Asked again
  /// whenever the queue changes: what follows may follow no longer.
  private func playThrough(to last: Int) {
    guard let current, current.serial == entries[index].serial, let end = entries[last].clipEnd else { return watchEnds([]) }
    let at = time(end)
    if current.forwardPlaybackEndTime != at { current.forwardPlaybackEndTime = at }
    watchEnds(last > index ? entries[index..<last].compactMap(\.clipEnd) : [])
  }

  private func watchEnds(_ times: [Double]) {
    if ends?.times ?? [] == times { return }
    if let ends { player.removeTimeObserver(ends.token) }
    ends = nil
    guard !times.isEmpty else { return }
    let token = player.addBoundaryTimeObserver(forTimes: times.map { NSValue(time: time($0)) }, queue: .main) { [weak self] in
      self?.crossed()
    }
    ends = (times, token)
  }

  /// An ayah's end went by inside the item: the next one is the current.
  private func crossed() {
    guard let current, player.currentItem === current, entries.indices.contains(index), current.serial == entries[index].serial else { return }
    let last = runEnd()
    let at = current.currentTime().seconds
    while index < last, let end = entries[index].clipEnd, at.isFinite, at >= end - 0.02 {
      let from = spot(at: end)
      index += 1
      current.serial = entries[index].serial
      trackChanged(from: from)
    }
    prepareNext()
    showNowPlaying()
  }

  /// The queue goes from `i`. What was asked for — playing or not — stays so.
  private func load(_ i: Int, at position: Double? = nil, announce: Bool = true) {
    let last = announce ? spot() : nil
    index = i
    stopped = false
    ended = false
    failure = nil
    paused = false
    player.removeAllItems()
    if let last { trackChanged(from: last) }
    guard let made = item(for: entries[i], at: position) else {
      failed(NSError(domain: NSURLErrorDomain, code: NSURLErrorBadURL))
      return
    }
    current = made
    player.insert(made, after: nil)
    prepareNext()
    if wantsToPlay { player.rate = rate }
    stateChanged()
    showNowPlaying()
  }

  /// The item after the current one, made ahead; any other waiting is dropped.
  private func prepareNext() {
    guard entries.indices.contains(index) else { return }
    let last = runEnd()
    playThrough(to: last)
    let waiting = player.items().dropFirst().compactMap { $0 as? Item }
    let want = following(last).map { entries[$0] }
    if waiting.count == 1, waiting[0].serial == want?.serial { return }
    waiting.forEach(player.remove)
    guard let want, player.currentItem != nil, let made = item(for: want) else { return }
    if player.canInsert(made, after: player.currentItem) { player.insert(made, after: player.currentItem) }
  }

  // MARK: What the player says

  /// The queue went on by itself: the current item is the one made ahead.
  private func itemChanged() {
    guard let now = player.currentItem as? Item, now !== current, index >= 0 else { return }
    current = now
    beginNow(now)
    if entries.indices.contains(index), entries[index].serial == now.serial {
      // The same ayah again (repeat the track): no change to speak of.
      prepareNext()
      showNowPlaying()
      return
    }
    guard let i = entries.firstIndex(where: { $0.serial == now.serial }) else { return }
    let last = spot(at: entries.indices.contains(index) ? entries[index].clipEnd : nil)
    index = i
    failure = nil
    trackChanged(from: last)
    prepareNext()
    stateChanged()
    showNowPlaying()
  }

  /// Now and then the queue goes on to the next item seconds ahead of the
  /// item's own start: its time is below zero and runs up to it, and that
  /// long nothing is heard (iPhone 8, iOS 16.7: twice in 73 ayahs, 9 and 5
  /// seconds). It is put at its start instead.
  private func beginNow(_ item: Item) {
    let at = item.currentTime().seconds
    guard at.isFinite, at < -0.25 else { return }
    Self.log.notice("began \(at, format: .fixed(precision: 3)) s early: put at \(item.start, format: .fixed(precision: 3))")
    item.seek(to: time(item.start), toleranceBefore: .zero, toleranceAfter: .zero, completionHandler: nil)
  }

  private func playedToEnd(_ item: Item?) {
    guard let item, item === current else { return }
    // One is waiting: AVFoundation goes on to it, and `itemChanged` says so.
    let more = player.items().compactMap { $0 as? Item }.filter { $0 !== item }
    if !more.isEmpty { return }
    // None is: it could not be loaded ahead (tried again now, when its
    // failure is the listener's to hear of), or this was the last.
    // Its last ayah's end is the item's, and the observer may be behind it.
    crossed()
    if let next = following(index) {
      load(next)
      return
    }
    let at = item.currentTime().seconds
    ended = true
    wantsToPlay = false
    stateChanged()
    emit("playback-queue-ended", ["track": index, "position": at.isFinite ? at : 0])
    showNowPlaying()
  }

  private func statusChanged(_ item: Item) {
    if item === current {
      if item.status == .failed { failed(item.error) } else { stateChanged(); showNowPlaying() }
    } else if item.status == .failed {
      // The one after: left out for now, and tried again when it is its turn.
      player.remove(item)
    }
  }

  private func failed(_ error: Error?) {
    let e = error as NSError?
    let offline = e?.domain == NSURLErrorDomain && (e?.code == NSURLErrorNotConnectedToInternet || e?.code == NSURLErrorNetworkConnectionLost)
    failure = (offline ? "ios_not_connected_to_internet" : "ios_playback_failed", e?.localizedDescription ?? "Playback failed")
    player.pause()
    stateChanged()
    emit("playback-error", ["code": failure!.code, "message": failure!.message])
  }

  private func state() -> String {
    if entries.isEmpty || index < 0 { return "none" }
    if failure != nil { return "error" }
    if stopped { return "stopped" }
    if ended { return "ended" }
    switch player.timeControlStatus {
    case .playing: return "playing"
    case .waitingToPlayAtSpecifiedRate: return player.currentItem?.status == .readyToPlay ? "buffering" : "loading"
    case .paused:
      if wantsToPlay { return "loading" }
      if paused { return "paused" }
      return player.currentItem?.status == .readyToPlay ? "ready" : "loading"
    @unknown default: return "none"
    }
  }

  private func stateBody() -> [String: Any] {
    stateBody(state())
  }

  private func stateBody(_ state: String) -> [String: Any] {
    var body: [String: Any] = ["state": state]
    if let failure { body["error"] = ["code": failure.code, "message": failure.message] }
    return body
  }

  private func stateChanged() {
    let now = state()
    guard now != said else { return }
    said = now
    // The state that was compared, not one read again: AVPlayer changes it on
    // a thread of its own, and one could be noted and another said.
    emit("playback-state", stateBody(now))
    showElapsed()
  }

  private typealias Spot = (index: Int, track: [String: Any]?, position: Double)

  private func spot(at position: Double? = nil) -> Spot {
    (index, entries.indices.contains(index) ? entries[index].track : nil, position ?? self.position())
  }

  private func trackChanged(from last: Spot) {
    var body: [String: Any] = ["lastPosition": last.position]
    if last.index >= 0 { body["lastIndex"] = last.index }
    if let t = last.track { body["lastTrack"] = t }
    if entries.indices.contains(index) {
      body["index"] = index
      body["track"] = entries[index].track
    }
    emit("playback-active-track-changed", body)
  }

  private func position() -> Double {
    guard let item = player.currentItem as? Item else { return 0 }
    // Not open yet: it will begin where it was told to.
    guard item.status == .readyToPlay else { return item.start }
    let t = item.currentTime().seconds
    return t.isFinite ? t : item.start
  }

  /// The FILE's length: the app checks a surah's clips against it (`checkClipFile`).
  private func duration() -> Double {
    guard let item = player.currentItem else { return 0 }
    let d = item.duration.seconds
    return d.isFinite ? d : 0
  }

  private func progress() -> [String: Any] {
    let end = player.currentItem?.loadedTimeRanges.map { $0.timeRangeValue.end.seconds }.max() ?? 0
    return ["position": position(), "duration": duration(), "buffered": end.isFinite ? end : 0]
  }

  // MARK: The calls

  private func start() {
    guard entries.indices.contains(index) else { return }
    wantsToPlay = true
    paused = false
    activateSession()
    if stopped || ended || failure != nil {
      load(index, at: nil, announce: false)
    } else {
      player.rate = rate
      stateChanged()
      showElapsed()
    }
  }

  @objc(play:reject:)
  func play(_ resolve: RCTPromiseResolveBlock, reject: RCTPromiseRejectBlock) {
    start()
    resolve(nil)
  }

  @objc(pause:reject:)
  func pause(_ resolve: RCTPromiseResolveBlock, reject: RCTPromiseRejectBlock) {
    // Paused by hand during a call: the call's end does not start it again.
    resumeAfterInterruption = false
    wantsToPlay = false
    paused = true
    player.pause()
    stateChanged()
    showElapsed()
    resolve(nil)
  }

  @objc(stop:reject:)
  func stop(_ resolve: RCTPromiseResolveBlock, reject: RCTPromiseRejectBlock) {
    wantsToPlay = false
    resumeAfterInterruption = false
    stopped = true
    current = nil
    player.pause()
    player.removeAllItems()
    stateChanged()
    resolve(nil)
  }

  @objc(reset:reject:)
  func reset(_ resolve: RCTPromiseResolveBlock, reject: RCTPromiseRejectBlock) {
    clear()
    resolve(nil)
  }

  private func clear() {
    let last = spot()
    wantsToPlay = false
    resumeAfterInterruption = false
    stopped = false
    ended = false
    failure = nil
    paused = false
    entries = []
    index = -1
    current = nil
    player.pause()
    player.removeAllItems()
    assets = []
    if last.index >= 0 { trackChanged(from: last) }
    stateChanged()
    MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
    // Now, not in a moment: what comes next may be Recite, on this session.
    try? AVAudioSession.sharedInstance().setActive(false, options: [.notifyOthersOnDeactivation])
  }

  @objc(add:insertBeforeIndex:resolve:reject:)
  func add(_ tracks: NSArray, insertBeforeIndex: Double, resolve: RCTPromiseResolveBlock, reject: RCTPromiseRejectBlock) {
    let dicts = tracks.compactMap { $0 as? [String: Any] }
    guard dicts.count == tracks.count, dicts.allSatisfy({ $0["url"] is String }) else {
      reject("invalid_track_object", "Track is missing a required key", nil)
      return
    }
    let new = dicts.map { d -> Entry in
      defer { nextSerial += 1 }
      return Entry(serial: nextSerial, track: d)
    }
    let at = insertBeforeIndex < 0 ? entries.count : min(Int(insertBeforeIndex), entries.count)
    entries.insert(contentsOf: new, at: at)
    if index < 0 {
      load(0)
    } else {
      if at <= index { index += new.count }
      prepareNext()
    }
    resolve(nil)
  }

  @objc(remove:resolve:reject:)
  func remove(_ indexes: NSArray, resolve: RCTPromiseResolveBlock, reject: RCTPromiseRejectBlock) {
    let gone = Set(indexes.compactMap { ($0 as? NSNumber)?.intValue }).filter(entries.indices.contains)
    guard !gone.isEmpty else { return resolve(nil) }
    let current = index
    let before = gone.filter { $0 < current }.count
    entries = entries.enumerated().filter { !gone.contains($0.offset) }.map(\.element)
    if entries.isEmpty {
      clear()
    } else if gone.contains(current) {
      index = -1
      load(min(current - before, entries.count - 1))
    } else {
      index = current - before
      prepareNext()
    }
    resolve(nil)
  }

  @objc(seekTo:resolve:reject:)
  func seekTo(_ seconds: Double, resolve: @escaping RCTPromiseResolveBlock, reject: RCTPromiseRejectBlock) {
    guard let item = player.currentItem as? Item, item.status == .readyToPlay else {
      // Nothing open to seek in: it opens there.
      if entries.indices.contains(index), !stopped { load(index, at: seconds, announce: false) }
      return resolve(nil)
    }
    if ended { ended = false }
    item.seek(to: time(seconds), toleranceBefore: .zero, toleranceAfter: .zero) { [weak self] _ in
      DispatchQueue.main.async {
        self?.crossed()
        self?.showElapsed()
        resolve(nil)
      }
    }
  }

  @objc(skip:initialPosition:resolve:reject:)
  func skip(_ to: Double, initialPosition: Double, resolve: RCTPromiseResolveBlock, reject: RCTPromiseRejectBlock) {
    let i = Int(to)
    guard entries.indices.contains(i) else {
      reject("index_out_of_bounds", "The track index is out of bounds", nil)
      return
    }
    load(i, at: initialPosition >= 0 ? initialPosition : nil)
    resolve(nil)
  }

  @objc(skipToNext:reject:)
  func skipToNext(_ resolve: RCTPromiseResolveBlock, reject: RCTPromiseRejectBlock) {
    let next = index + 1 < entries.count ? index + 1 : (repeatMode == 2 && !entries.isEmpty ? 0 : nil)
    if let next { load(next) }
    resolve(nil)
  }

  @objc(setRate:resolve:reject:)
  func setRate(_ value: Double, resolve: RCTPromiseResolveBlock, reject: RCTPromiseRejectBlock) {
    rate = Float(min(max(value, 0.25), 4))
    if wantsToPlay { player.rate = rate }
    showElapsed()
    resolve(nil)
  }

  @objc(getRate:reject:)
  func getRate(_ resolve: RCTPromiseResolveBlock, reject: RCTPromiseRejectBlock) { resolve(rate) }

  @objc(setRepeatMode:resolve:reject:)
  func setRepeatMode(_ mode: Double, resolve: RCTPromiseResolveBlock, reject: RCTPromiseRejectBlock) {
    repeatMode = Int(mode)
    prepareNext()
    resolve(nil)
  }

  @objc(getRepeatMode:reject:)
  func getRepeatMode(_ resolve: RCTPromiseResolveBlock, reject: RCTPromiseRejectBlock) { resolve(repeatMode) }

  @objc(getQueue:reject:)
  func getQueue(_ resolve: RCTPromiseResolveBlock, reject: RCTPromiseRejectBlock) { resolve(entries.map(\.track)) }

  @objc(getTrack:resolve:reject:)
  func getTrack(_ i: Double, resolve: RCTPromiseResolveBlock, reject: RCTPromiseRejectBlock) {
    resolve(entries.indices.contains(Int(i)) ? entries[Int(i)].track : nil)
  }

  @objc(getActiveTrack:reject:)
  func getActiveTrack(_ resolve: RCTPromiseResolveBlock, reject: RCTPromiseRejectBlock) {
    resolve(entries.indices.contains(index) ? entries[index].track : nil)
  }

  @objc(getActiveTrackIndex:reject:)
  func getActiveTrackIndex(_ resolve: RCTPromiseResolveBlock, reject: RCTPromiseRejectBlock) { resolve(index) }

  @objc(getProgress:reject:)
  func getProgress(_ resolve: RCTPromiseResolveBlock, reject: RCTPromiseRejectBlock) { resolve(progress()) }

  @objc(getPlaybackState:reject:)
  func getPlaybackState(_ resolve: RCTPromiseResolveBlock, reject: RCTPromiseRejectBlock) { resolve(stateBody()) }

  // MARK: The lock screen

  private func bindRemote() {
    let c = MPRemoteCommandCenter.shared()
    let on = { [weak self] (command: MPRemoteCommand, name: String) in
      command.isEnabled = true
      command.addTarget { _ in
        self?.emit(name)
        return .success
      }
    }
    on(c.playCommand, "remote-play")
    on(c.pauseCommand, "remote-pause")
    on(c.nextTrackCommand, "remote-next")
    on(c.previousTrackCommand, "remote-previous")
    on(c.stopCommand, "remote-stop")
    c.togglePlayPauseCommand.isEnabled = true
    c.togglePlayPauseCommand.addTarget { [weak self] _ in
      guard let self else { return .commandFailed }
      self.emit(self.wantsToPlay ? "remote-pause" : "remote-play")
      return .success
    }
    c.changePlaybackPositionCommand.isEnabled = true
    c.changePlaybackPositionCommand.addTarget { [weak self] event in
      guard let e = event as? MPChangePlaybackPositionCommandEvent else { return .commandFailed }
      self?.emit("remote-seek", ["position": e.positionTime])
      return .success
    }
    UIApplication.shared.beginReceivingRemoteControlEvents()
  }

  private var artwork: (address: String, art: MPMediaItemArtwork)?

  private func showNowPlaying() {
    guard entries.indices.contains(index), !stopped else { return }
    let t = entries[index].track
    var info: [String: Any] = [:]
    info[MPMediaItemPropertyTitle] = t["title"] as? String
    info[MPMediaItemPropertyArtist] = t["artist"] as? String
    info[MPMediaItemPropertyAlbumTitle] = t["album"] as? String
    if let address = t["artwork"] as? String {
      if artwork?.address == address { info[MPMediaItemPropertyArtwork] = artwork?.art } else { fetchArtwork(address) }
    }
    MPNowPlayingInfoCenter.default().nowPlayingInfo = info
    showElapsed()
  }

  /// Where it is and how fast it goes: the system counts on from there.
  private func showElapsed() {
    guard var info = MPNowPlayingInfoCenter.default().nowPlayingInfo else { return }
    let d = duration()
    if d > 0 { info[MPMediaItemPropertyPlaybackDuration] = d }
    info[MPNowPlayingInfoPropertyElapsedPlaybackTime] = position()
    info[MPNowPlayingInfoPropertyPlaybackRate] = state() == "playing" ? rate : 0
    info[MPNowPlayingInfoPropertyDefaultPlaybackRate] = rate
    MPNowPlayingInfoCenter.default().nowPlayingInfo = info
  }

  private func fetchArtwork(_ address: String) {
    guard let url = MihrabPlayer.url(from: address) else { return }
    DispatchQueue.global(qos: .utility).async { [weak self] in
      guard let data = try? Data(contentsOf: url), let image = UIImage(data: data) else { return }
      let art = MPMediaItemArtwork(boundsSize: image.size) { _ in image }
      DispatchQueue.main.async {
        guard let self else { return }
        self.artwork = (address, art)
        if self.entries.indices.contains(self.index), self.entries[self.index].track["artwork"] as? String == address {
          self.showNowPlaying()
        }
      }
    }
  }
}
