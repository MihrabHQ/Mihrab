/// Whether the native side may work out an authority's days itself, with the
/// copy of its method beside this folder (scripts/sync-methods.ts). None may
/// yet: android/…/NativeDays.kt says when one goes on the list. What they are
/// for is FurtherAlerts.swift.
enum NativeDays {
  static let mayAnswer: Set<String> = []

  /// A debug build answers for every one of them, to be tried (`mayAnswer` in src/providers/nativeDays.ts).
  static var allowed: Set<String> {
    #if DEBUG
    Set(REVISIONS.keys)
    #else
    mayAnswer
    #endif
  }

  /// `revision`: the method's, as the days on this iPhone were made with it.
  static func mayAnswer(_ authority: String, revision: Int, allowed: Set<String> = NativeDays.allowed) -> Bool {
    allowed.contains(authority) && REVISIONS[authority] == revision
  }
}
