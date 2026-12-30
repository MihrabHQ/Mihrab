// PrayerLiveActivity native module — task #128.
//
// Bridges the JS-side syncLiveActivity orchestrator to ActivityKit on
// iOS 16.1+. Methods are idempotent and async-safe:
//
//   • start(json)      — decode ContentState, start a new Activity. If
//                        one is already running, update it in place.
//   • startV2(json)    — the same from the shared payload (the contract's
//                        `LiveActivity`, step 1.5), adapted for this minute
//                        and stored for the background refresh.
//   • update(json)     — push fresh content to every running activity.
//   • stop()           — end every running activity with .immediate
//                        dismissal so the lock-screen card disappears
//                        as soon as the user toggles the feature off.
//   • reassert()       — show the card again if it was swiped away while
//                        the feature is on.
//   • isAvailable()    — true when ActivityKit is available *and* the
//                        user hasn't disabled Live Activities for the
//                        app in Settings.
//
// We don't take a push token here — the activity is driven entirely by
// in-app updates from the React Native bridge. That's sufficient
// because the JS layer re-fires on AppState 'active', on focus, and
// when the underlying prayer-day payload changes; iOS keeps the
// previous content state pinned in between.
//
// ON THE MAC FROM macOS 27.3, which is where a Mac app may start a Live
// Activity of its own (in the menu bar, or a Dynamic Island where there is
// one). `NO_MAC_ACTIVITIES` is set by the project for an Xcode whose macOS SDK
// is from before that (GitHub's machines): the Mac app then builds without.
//
// On older OS versions the methods either no-op (start/update/stop) or
// resolve `false` (isAvailable) so the JS layer can probe and route.

import Foundation
import UIKit
import React
import BackgroundTasks
#if canImport(ActivityKit) && !NO_MAC_ACTIVITIES
import ActivityKit
#endif

@objc(PrayerLiveActivity)
final class PrayerLiveActivity: NSObject {

  @objc static func requiresMainQueueSetup() -> Bool { false }

  // Serial queue — prevents concurrent start() calls from racing each other
  // into a create/destroy spiral when multiple React effects fire at once.
  private let queue = DispatchQueue(label: "com.hassan.prayerapp.liveactivity", qos: .userInitiated)
  private var isStarting = false

  // Last content pushed while the feature was enabled. Used by `reassert()` to
  // revive the card after the user swipes it away / clears it. Cleared by
  // `stop()` so a disabled feature never revives. iOS forbids starting a Live
  // Activity from the background, so revival only happens on app foreground.
  private static var cachedStateJSON: String?

  // MARK: - start

  @objc
  func start(
    _ json: String,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    #if canImport(ActivityKit) && !NO_MAC_ACTIVITIES
    if #available(iOS 16.1, macCatalyst 27.3, *) {
      // Coalesce rapid concurrent calls: if a start is already in flight,
      // resolve immediately. The in-flight call will apply the same (or
      // newer) state. This prevents the create/dismiss race when the state,
      // nextInfo, and focusEffect all fire simultaneously at app launch.
      queue.sync {
        if isStarting {
          resolve(nil)
          return
        }
        isStarting = true
      }

      guard let data = json.data(using: .utf8) else {
        queue.sync { isStarting = false }
        reject("BAD_JSON", "ContentState JSON could not be encoded as UTF-8", nil)
        return
      }
      let state: PrayerLiveActivityAttributes.ContentState
      do {
        state = try JSONDecoder().decode(
          PrayerLiveActivityAttributes.ContentState.self,
          from: data
        )
      } catch {
        queue.sync { isStarting = false }
        reject("DECODE_FAILED", error.localizedDescription, error)
        return
      }

      // Remember the latest content so `reassert()` can revive the card if the
      // user dismisses it while the feature is still enabled.
      Self.cachedStateJSON = json

      // staleDate = just after the next prayer, so once the countdown elapses
      // the system knows the content is out of date (and dims/refreshes it)
      // rather than showing a frozen 0:00 indefinitely. nil when we don't have
      // a valid future target.
      let staleDate = Self.staleDate(for: state)

      // If there are already running activities, update them in place.
      // Do NOT stop-then-restart: that pattern races when called concurrently
      // and causes the card to flash off the lock screen.
      let existing = Activity<PrayerLiveActivityAttributes>.activities.filter { !$0.isWaiting }

      if !existing.isEmpty {
        Task {
          // Update all running activities with fresh state.
          for act in existing {
            if #available(iOS 16.2, macCatalyst 27.3, *) {
              await act.update(ActivityContent(state: state, staleDate: staleDate))
            } else {
              #if !targetEnvironment(macCatalyst)  // gone there, and never reached: 27.3 has the ones above
              await act.update(using: state)
              #endif
            }
          }
          LiveActivityRefresher.scheduleRefresh()
          self.queue.sync { self.isStarting = false }
          resolve(nil)
        }
        return
      }

      // No existing activity — request a fresh one.
      // Local-first: pushType is nil (no APNs / no server). The next-prayer
      // pointer advances via (a) the always-live on-device countdown/progress
      // views, (b) foreground updates, and (c) a BGTaskScheduler background
      // refresh — see LiveActivityRefresher below and docs/ios-live-activity-push.md.
      do {
        if #available(iOS 16.2, macCatalyst 27.3, *) {
          let _ = try Activity<PrayerLiveActivityAttributes>.request(
            attributes: PrayerLiveActivityAttributes(),
            content: ActivityContent(state: state, staleDate: staleDate),
            pushType: nil
          )
        } else {
          #if !targetEnvironment(macCatalyst)  // gone there, and never reached: 27.3 has the ones above
          let _ = try Activity<PrayerLiveActivityAttributes>.request(
            attributes: PrayerLiveActivityAttributes(),
            contentState: state,
            pushType: nil
          )
          #endif
        }
        LiveActivityRefresher.scheduleRefresh()
        queue.sync { isStarting = false }
        resolve(nil)
      } catch {
        queue.sync { isStarting = false }
        reject("REQUEST_FAILED", error.localizedDescription, error)
      }
      return
    }
    #endif
    resolve(nil)
  }

  // MARK: - startV2

  /// UserDefaults key of the last shared payload (the contract's
  /// `LiveActivity`, step 1.5). Kept across launches: the background refresh
  /// runs in a process the app did not start, and re-adapting the stored days
  /// is what lets it roll the card forward — past ʿIshāʾ into tomorrow, which
  /// the old re-parse of the activity's own "HH:mm" rows could not.
  static let storedV2Key = "PrayerLiveActivity.payloadV2"

  /// Start or update from the shared payload. Adapted here, for this minute,
  /// into the content `start` has always decoded (LiveActivityV1.swift), and
  /// stored for the refresh and for `reassert`.
  @objc
  func startV2(
    _ json: String,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    guard let data = json.data(using: .utf8),
          let la = try? JSONDecoder().decode(WidgetContract.LiveActivity.self, from: data)
    else {
      reject("DECODE_FAILED", "LiveActivity payload could not be read", nil)
      return
    }
    guard let content = Self.contentJSON(from: la, now: Date()) else {
      // Nothing ahead to count down to: end the card, as the JS path does,
      // rather than leave it counting down to a time that has passed. The
      // app starts it again with the next days on its next sync.
      stop(resolve, rejecter: reject)
      return
    }
    UserDefaults.standard.set(json, forKey: Self.storedV2Key)
    #if canImport(ActivityKit) && !NO_MAC_ACTIVITIES
    if #available(iOS 26.0, macCatalyst 27.3, *) {
      Self.cachedStateJSON = nil
      Task {
        // "Show from", or what is left waiting from when it was set.
        await LiveActivityWindows.settle(la)
        if la.android.showBeforeMinutes > 0 { resolve(nil) }
        else { self.start(content, resolver: resolve, rejecter: reject) }
      }
      return
    }
    #endif
    start(content, resolver: resolve, rejecter: reject)
  }

  /// The ContentState JSON the shared payload stands for at `now`.
  static func contentJSON(from la: WidgetContract.LiveActivity, now: Date) -> String? {
    guard let data = LiveActivityV1.iosContentData(
      la,
      todayKey: WallClock.dateKey(now),
      nowMinutes: WallClock.minutes(of: now)
    ) else { return nil }
    return String(data: data, encoding: .utf8)
  }

  /// The stored shared payload's content at `now`, or nil when there is none
  /// (an activity started by a build from before step 1.5) or nothing ahead.
  static func storedContentJSON(now: Date) -> String? {
    stored().flatMap { contentJSON(from: $0, now: now) }
  }

  /// The last shared payload the app stored, or nil.
  static func stored() -> WidgetContract.LiveActivity? {
    UserDefaults.standard.string(forKey: storedV2Key)
      .flatMap { $0.data(using: .utf8) }
      .flatMap { try? JSONDecoder().decode(WidgetContract.LiveActivity.self, from: $0) }
  }

  #if canImport(ActivityKit) && !NO_MAC_ACTIVITIES
  /// `storedContentJSON`, decoded: the card the stored shared payload stands
  /// for at `now`.
  @available(iOS 16.1, macCatalyst 27.3, *)
  static func storedContentState(now: Date) -> PrayerLiveActivityAttributes.ContentState? {
    guard let json = storedContentJSON(now: now), let data = json.data(using: .utf8) else {
      return nil
    }
    return try? JSONDecoder().decode(PrayerLiveActivityAttributes.ContentState.self, from: data)
  }
  #endif

  // MARK: - update

  @objc
  func update(
    _ json: String,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    #if canImport(ActivityKit) && !NO_MAC_ACTIVITIES
    if #available(iOS 16.1, macCatalyst 27.3, *) {
      guard let data = json.data(using: .utf8) else {
        reject("BAD_JSON", "ContentState JSON could not be encoded as UTF-8", nil)
        return
      }
      let state: PrayerLiveActivityAttributes.ContentState
      do {
        state = try JSONDecoder().decode(
          PrayerLiveActivityAttributes.ContentState.self,
          from: data
        )
      } catch {
        reject("DECODE_FAILED", error.localizedDescription, error)
        return
      }
      Self.cachedStateJSON = json
      let staleDate = Self.staleDate(for: state)
      Task {
        for activity in Activity<PrayerLiveActivityAttributes>.activities {
          if #available(iOS 16.2, macCatalyst 27.3, *) {
            await activity.update(ActivityContent(state: state, staleDate: staleDate))
          } else {
            #if !targetEnvironment(macCatalyst)  // gone there, and never reached: 27.3 has the ones above
            await activity.update(using: state)
            #endif
          }
        }
        LiveActivityRefresher.scheduleRefresh()
        resolve(nil)
      }
      return
    }
    #endif
    resolve(nil)
  }

  // MARK: - staleDate helper

  /// How long after the next prayer the content goes stale. The stale redraw
  /// is the one the card uses to move itself on to the prayer after (see
  /// `ContentState.aim`), so it comes soon after the prayer rather than a
  /// minute of 0:00 later. Not at the instant itself: the system's timing
  /// is approximate, and a redraw a moment early would find the prayer
  /// still ahead and change nothing.
  static let staleAfter: TimeInterval = 5

  /// Just after `epoch`, as a stale date.
  static func staleDate(nextEpoch epoch: Double) -> Date {
    Date(timeIntervalSince1970: epoch + staleAfter)
  }

  #if canImport(ActivityKit) && !NO_MAC_ACTIVITIES
  /// Just after the next prayer instant, or nil when there is no valid future
  /// target (so we don't mark fresh content immediately stale).
  @available(iOS 16.1, macCatalyst 27.3, *)
  private static func staleDate(
    for state: PrayerLiveActivityAttributes.ContentState
  ) -> Date? {
    let target = Date(timeIntervalSince1970: state.nextEpochSeconds)
    return target > Date() ? staleDate(nextEpoch: state.nextEpochSeconds) : nil
  }
  #endif

  // MARK: - stop

  @objc
  func stop(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    // Feature turned off — forget the cached content so `reassert()` won't
    // revive the card, nor the refresh roll it forward.
    Self.cachedStateJSON = nil
    UserDefaults.standard.removeObject(forKey: Self.storedV2Key)
    #if canImport(ActivityKit) && !NO_MAC_ACTIVITIES
    if #available(iOS 16.1, macCatalyst 27.3, *) {
      LiveActivityRefresher.cancelScheduledRefresh()
      Task {
        for activity in Activity<PrayerLiveActivityAttributes>.activities {
          if #available(iOS 16.2, macCatalyst 27.3, *) {
            await activity.end(nil, dismissalPolicy: .immediate)
          } else {
            #if !targetEnvironment(macCatalyst)
            await activity.end(dismissalPolicy: .immediate)
            #endif
          }
        }
        resolve(nil)
      }
      return
    }
    #endif
    resolve(nil)
  }

  // MARK: - reassert
  //
  // Re-show the Live Activity if it was dismissed (swiped away / "Clear all")
  // while the feature is still enabled. Called from JS whenever the app comes
  // to the foreground. iOS does NOT allow apps to start a Live Activity from
  // the background or to prevent the user from dismissing one, so this is the
  // closest we can get to "always shown while enabled": it reappears every time
  // the app is opened. No-op when the feature is off (no cached content), when a
  // card is already showing, or when there's no remaining prayer today.
  @objc
  func reassert(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    #if canImport(ActivityKit) && !NO_MAC_ACTIVITIES
    if #available(iOS 26.0, macCatalyst 27.3, *), let la = Self.stored(), la.android.showBeforeMinutes > 0 {
      Task {
        await LiveActivityWindows.settle(la)
        resolve(nil)
      }
      return
    }
    if #available(iOS 16.2, macCatalyst 27.3, *) {
      guard let json = Self.cachedStateJSON,
            let data = json.data(using: .utf8),
            var state = try? JSONDecoder().decode(
              PrayerLiveActivityAttributes.ContentState.self, from: data)
      else { resolve(nil); return }

      // Already showing → nothing to do.
      guard Activity<PrayerLiveActivityAttributes>.activities.isEmpty else {
        resolve(nil)
        return
      }

      let now = Date()
      // From the shared payload when there is one: the whole card as it
      // stands now, the day shown included.
      if let freshState = Self.storedContentState(now: now) {
        do {
          let _ = try Activity<PrayerLiveActivityAttributes>.request(
            attributes: PrayerLiveActivityAttributes(),
            content: ActivityContent(
              state: freshState,
              staleDate: Self.staleDate(nextEpoch: freshState.nextEpochSeconds)),
            pushType: nil
          )
          LiveActivityRefresher.scheduleRefresh()
        } catch {
          NSLog("[PrayerLiveActivity] reassert request failed: \(error.localizedDescription)")
        }
        resolve(nil)
        return
      }
      // Re-point to the current next prayer so the revived card isn't stale.
      let aim = state.aim(at: now)
      guard aim.ahead else {
        // No remaining event today — let the foreground sync re-arm with
        // tomorrow's data instead of reviving a past countdown.
        resolve(nil)
        return
      }
      state = state.pointed(at: aim)
      do {
        let _ = try Activity<PrayerLiveActivityAttributes>.request(
          attributes: PrayerLiveActivityAttributes(),
          content: ActivityContent(state: state, staleDate: Self.staleDate(nextEpoch: aim.epoch)),
          pushType: nil
        )
        LiveActivityRefresher.scheduleRefresh()
      } catch {
        NSLog("[PrayerLiveActivity] reassert request failed: \(error.localizedDescription)")
      }
      resolve(nil)
      return
    }
    #endif
    resolve(nil)
  }

  // MARK: - isAvailable

  @objc
  func isAvailable(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    #if canImport(ActivityKit) && !NO_MAC_ACTIVITIES
    if #available(iOS 16.1, macCatalyst 27.3, *) {
      resolve(ActivityAuthorizationInfo().areActivitiesEnabled)
      return
    }
    #endif
    resolve(false)
  }
}

#if canImport(ActivityKit) && !NO_MAC_ACTIVITIES
@available(iOS 16.1, macCatalyst 27.3, *)
private extension Activity {
  /// Made ahead, for a time still to come.
  var isWaiting: Bool {
    if #available(iOS 26.0, macCatalyst 27.3, *) { return activityState == .pending }
    return false
  }
}

// MARK: - "Show from": the card only so long before each prayer
//
// iOS 26 and macOS 27.3 bring a Live Activity up at a time given ahead, with
// the app closed. So the app, whenever it is in front, makes the next few:
// one for each time the card is to come up. The card names the prayer once it
// has come, and is taken down when the app next runs — its background refresh
// asks for just then; on a Mac the card itself opens the app for it (`MacCard`). Only an app in
// front may make new ones, so one that is not opened for a day has none left.

@available(iOS 26.0, macCatalyst 27.3, *)
@MainActor
enum LiveActivityWindows {
  private typealias Card = Activity<PrayerLiveActivityAttributes>

  /// What each waiting card was made for, by its id: its start and its content.
  private static let madeForKey = "PrayerLiveActivity.waiting"
  /// The system's limit on an app's cards, which counts the waiting ones: seen
  /// on macOS 27.3, and said nowhere. What it refuses is made the next time.
  private static let most = 5

  private static var last: Task<Void, Never>?

  /// Make what is up and what waits agree with `la`, one call after another.
  static func settle(_ la: WidgetContract.LiveActivity) async {
    let before = last
    let mine = Task {
      await before?.value
      await settleNow(la, now: Date())
    }
    last = mine
    await mine.value
  }

  private static func settleNow(_ la: WidgetContract.LiveActivity, now: Date) async {
    let minutes = la.android.showBeforeMinutes
    let plan = LiveActivityV1.windows(la, now: now)
    let front = UIApplication.shared.applicationState == .active
    let cards = Card.activities

    if minutes > 0 {
      let up = cards.filter { !$0.isWaiting }
      if plan.open, let state = state(la, at: now) {
        if let card = up.first {
          if card.content.state != state { await card.update(content(state)) }
        } else if front {
          // The one for now goes before the furthest of those that wait.
          let waiting = cards.filter(\.isWaiting)
          if waiting.count >= most {
            await waiting.max { $0.content.state.nextEpochSeconds < $1.content.state.nextEpochSeconds }?
              .end(nil, dismissalPolicy: .immediate)
          }
          do {
            _ = try Card.request(attributes: PrayerLiveActivityAttributes(), content: content(state), pushType: nil)
          } catch {
            NSLog("[LiveActivityWindows] start refused: \(error.localizedDescription)")
          }
        }
        for card in up.dropFirst() { await card.end(nil, dismissalPolicy: .immediate) }
      } else {
        for card in up { await card.end(nil, dismissalPolicy: .immediate) }
      }
    }

    // What waits can only be made again with the app in front: in the
    // background nothing of it is touched.
    guard front else { return }
    var wanted: [(key: String, start: Date, state: PrayerLiveActivityAttributes.ContentState)] = []
    if minutes > 0 {
      for start in plan.starts.prefix(plan.open ? most - 1 : most) {
        guard let state = state(la, at: start), let key = key(start, state) else { continue }
        wanted.append((key, start, state))
      }
    }
    var madeFor = UserDefaults.standard.dictionary(forKey: madeForKey) as? [String: String] ?? [:]
    var kept = Set<String>()
    for card in cards where card.isWaiting {
      if let key = madeFor[card.id], !kept.contains(key), wanted.contains(where: { $0.key == key }) {
        kept.insert(key)
      } else {
        await card.end(nil, dismissalPolicy: .immediate)
        madeFor[card.id] = nil
      }
    }
    for one in wanted where !kept.contains(one.key) {
      do {
        let card = try Card.request(
          attributes: PrayerLiveActivityAttributes(),
          content: content(one.state),
          pushType: nil,
          style: .standard,
          // Asked for by the system, which says it on the watch; everywhere
          // else it opens the card for a moment. The sound is a silent one.
          alertConfiguration: AlertConfiguration(
            title: LocalizedStringResource(stringLiteral: one.state.nextLabel),
            body: LocalizedStringResource(stringLiteral: one.state.nextTimeText),
            sound: .named("silence.caf")),
          start: one.start)
        madeFor[card.id] = one.key
      } catch {
        NSLog("[LiveActivityWindows] \(one.start) refused: \(error.localizedDescription)")
        break
      }
    }
    let there = Set(Card.activities.map(\.id))
    UserDefaults.standard.set(madeFor.filter { there.contains($0.key) }, forKey: madeForKey)
    LiveActivityRefresher.scheduleRefresh()
  }

  private static func state(_ la: WidgetContract.LiveActivity, at now: Date) -> PrayerLiveActivityAttributes.ContentState? {
    guard let data = PrayerLiveActivity.contentJSON(from: la, now: now)?.data(using: .utf8),
          var state = try? JSONDecoder().decode(PrayerLiveActivityAttributes.ContentState.self, from: data)
    else { return nil }
    state.showBefore = la.android.showBeforeMinutes
    return state
  }

  /// The later prayer's card first, should the last one still be up.
  private static func content(_ state: PrayerLiveActivityAttributes.ContentState) -> ActivityContent<PrayerLiveActivityAttributes.ContentState> {
    ActivityContent(
      state: state,
      staleDate: PrayerLiveActivity.staleDate(nextEpoch: state.nextEpochSeconds),
      relevanceScore: state.nextEpochSeconds)
  }

  private static func key(_ start: Date, _ state: PrayerLiveActivityAttributes.ContentState) -> String? {
    let encoder = JSONEncoder()
    encoder.outputFormatting = .sortedKeys
    return (try? encoder.encode(state)).map { "\(Int(start.timeIntervalSince1970)) " + String(decoding: $0, as: UTF8.self) }
  }
}
#endif

// MARK: - LiveActivityRefresher (BGTaskScheduler — local, no server)
//
// The app's one background refresh: the Live Activity's, described below,
// and since December 2026 the prayer alerts' too (AlertPlan.swift).
//
// Advances the Live Activity's highlighted prayer while the app is
// backgrounded, with no push / no server. A BGAppRefreshTask re-adapts the
// stored shared payload (step 1.5) for the minute it runs in — falling back
// to the activity's own rows when there is none — and calls
// `Activity.update`. iOS runs these opportunistically (timing
// is best-effort), which is fine: the on-device countdown/progress views stay
// live regardless, and the foreground path covers the rest. Lives in this file
// (already in the main app target) so no new file / pbxproj entry is needed.
//
// Registration MUST happen before the app finishes launching — see
// AppDelegate.registerLiveActivityRefresh(). The identifier must also be listed
// under BGTaskSchedulerPermittedIdentifiers in Info.plist.

enum LiveActivityRefresher {
  static let taskIdentifier = "com.hassan.prayerapp.liveactivity.refresh"

  /// Register the BG task handler. Call once from AppDelegate before launch
  /// finishes. Safe to call when ActivityKit is unavailable (handler no-ops).
  static func registerTask() {
    BGTaskScheduler.shared.register(
      forTaskWithIdentifier: taskIdentifier,
      using: nil
    ) { task in
      guard let refresh = task as? BGAppRefreshTask else {
        task.setTaskCompleted(success: false)
        return
      }
      handle(refresh)
    }
  }

  /// Queue the next background refresh: for the Live Activity at the next
  /// prayer (+15 min when it is not known), and for the prayer alerts made
  /// ahead (AlertPlan.swift) a few hours on. iOS keeps one refresh task
  /// waiting for an app, so the two share it and the sooner one is asked
  /// for. Nothing is queued with neither.
  static func scheduleRefresh() {
    var earliest = AlertPlan.exists ? Date().addingTimeInterval(alertsEvery) : nil
    #if canImport(ActivityKit) && !NO_MAC_ACTIVITIES
    if #available(iOS 16.2, macCatalyst 27.3, *), !Activity<PrayerLiveActivityAttributes>.activities.isEmpty {
      var card = soonestNextPrayerDate() ?? Date().addingTimeInterval(15 * 60)
      // With "Show from": just after the prayer, to take the card down.
      if #available(iOS 26.0, macCatalyst 27.3, *), let la = PrayerLiveActivity.stored(),
         la.android.showBeforeMinutes > 0, let next = LiveActivityV1.windows(la, now: Date()).next {
        card = next.addingTimeInterval(PrayerLiveActivity.staleAfter)
      }
      earliest = min(card, earliest ?? card)
    }
    #endif
    guard let earliest else { return }
    let request = BGAppRefreshTaskRequest(identifier: taskIdentifier)
    request.earliestBeginDate = earliest
    do {
      try BGTaskScheduler.shared.submit(request)
    } catch {
      NSLog("[LiveActivityRefresher] submit failed: \(error.localizedDescription)")
    }
  }

  /// How long after the last look the alerts ask for another. They are
  /// written days ahead, so this is only how often iOS is offered the chance.
  private static let alertsEvery: TimeInterval = 6 * 60 * 60

  /// The Live Activity has ended: its refresh goes, the alerts' stays.
  static func cancelScheduledRefresh() {
    BGTaskScheduler.shared.cancel(taskRequestWithIdentifier: taskIdentifier)
    if AlertPlan.exists { scheduleRefresh() }
  }

  private static func handle(_ task: BGAppRefreshTask) {
    // Reschedule first so the chain continues even if the work below is cut off.
    scheduleRefresh()
    // Said once, by whichever comes first. Told that the time is up, an app
    // that has not said it is done is ended by iOS: heard from the start,
    // not only once the alerts are made.
    let lock = NSLock()
    var said = false
    func done(_ success: Bool) {
      lock.lock()
      defer { lock.unlock() }
      guard !said else { return }
      said = true
      task.setTaskCompleted(success: success)
    }
    task.expirationHandler = { done(false) }
    AlertPlan.topUp { _ in
      #if canImport(ActivityKit) && !NO_MAC_ACTIVITIES
      if #available(iOS 16.2, macCatalyst 27.3, *) {
        Task {
          await refreshRunningActivities()
          done(true)
        }
        return
      }
      #endif
      done(true)
    }
  }

  #if canImport(ActivityKit) && !NO_MAC_ACTIVITIES
  @available(iOS 16.2, macCatalyst 27.3, *)
  static func refreshRunningActivities() async {
    let now = Date()
    if #available(iOS 26.0, macCatalyst 27.3, *), let la = PrayerLiveActivity.stored(),
       la.android.showBeforeMinutes > 0 {
      await LiveActivityWindows.settle(la)
      return
    }
    // The shared payload's days, when the app stored them: the card as it
    // stands now, rows and all — after ʿIshāʾ that is tomorrow's.
    if let state = PrayerLiveActivity.storedContentState(now: now) {
      let stale = PrayerLiveActivity.staleDate(nextEpoch: state.nextEpochSeconds)
      for activity in Activity<PrayerLiveActivityAttributes>.activities
      where activity.content.state != state {
        await activity.update(ActivityContent(state: state, staleDate: stale))
      }
      return
    }
    for activity in Activity<PrayerLiveActivityAttributes>.activities {
      let state = activity.content.state
      // The same arithmetic the card draws by (`ContentState.aim`), so the
      // pushed state and the drawn card agree. Nothing to do while the
      // activity already points at a future prayer, or nothing is ahead.
      let aim = state.aim(at: now)
      guard aim.ahead, aim.key != state.nextKey || aim.epoch != state.nextEpochSeconds
      else { continue }
      await activity.update(ActivityContent(
        state: state.pointed(at: aim),
        staleDate: PrayerLiveActivity.staleDate(nextEpoch: aim.epoch)))
    }
  }

  @available(iOS 16.2, macCatalyst 27.3, *)
  private static func soonestNextPrayerDate() -> Date? {
    let now = Date()
    if let state = PrayerLiveActivity.storedContentState(now: now) {
      return Date(timeIntervalSince1970: state.nextEpochSeconds)
    }
    var soonest: Date?
    for activity in Activity<PrayerLiveActivityAttributes>.activities {
      let aim = activity.content.state.aim(at: now)
      guard aim.ahead else { continue }
      let d = Date(timeIntervalSince1970: aim.epoch)
      if soonest == nil || d < soonest! { soonest = d }
    }
    return soonest
  }

  #endif
}
