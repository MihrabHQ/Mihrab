//  Which of the alerts the app made ahead are registered now
//  (src/notifications/alertPlan.ts, whose rules these are).
//
//  Foundation only, so scripts/contract-test-native.sh runs it with plain
//  swiftc against the same cases the TypeScript answers
//  (contract-tests/alert-plan.json).

import Foundation

enum AlertPlanChoice {
  static let pendingLimit = 64
  static let reserve = 4
  static let floor = 40
  static let noticeBeforeEndMs: Double = 12 * 60 * 60 * 1000
  static let noticeNotBeforeMs: Double = 12 * 60 * 60 * 1000

  /// How many prayer alerts may be registered beside `others` waiting alerts of other kinds.
  static func budget(others: Int) -> Int {
    max(floor, pendingLimit - reserve - others)
  }

  /// The instant up to and including which alerts are registered.
  static func registeredUntil(_ times: [Double], budget: Int) -> Double {
    if times.count <= budget { return .infinity }
    let sorted = times.sorted()
    var i = budget - 1
    while i >= 0 && sorted[i] == sorted[budget] { i -= 1 }
    return i >= 0 ? sorted[i] : sorted[0]
  }

  /// When the last alert comes, of the times offered, or nil for none.
  static func noticeTime(lastAlertAt: Double, offered: [Double], now: Double) -> Double? {
    offered
      .filter { $0 <= lastAlertAt - noticeBeforeEndMs && $0 >= now + noticeNotBeforeMs }
      .max()
  }

  /// The planned alerts to add: those still ahead, LATER than the furthest
  /// one already waiting, up to the budget. Only later ones: an alert
  /// missing from among those already registered was taken away on purpose
  /// (an adhan skipped, a prayer logged) and is not put back.
  ///
  /// - planned: the time of each planned alert, any order.
  /// - waiting: the times of the prayer alerts waiting now.
  /// - returns: the times to add, and the time of the last alert.
  static func topUp(
    planned: [Double], waiting: [Double], others: Int, offered: [Double], now: Double
  ) -> (after: Double, until: Double, notice: Double?) {
    let ahead = waiting.filter { $0 > now }
    let after = max(now, ahead.max() ?? now)
    let further = planned.filter { $0 > after }
    let room = budget(others: others) - ahead.count
    let until = room <= 0 || further.isEmpty ? after : registeredUntil(further, budget: room)
    let added = further.filter { $0 <= until }
    let last = added.max() ?? ahead.max()
    return (after, until, last.flatMap { noticeTime(lastAlertAt: $0, offered: offered, now: now) })
  }
}
