/// Whether the native side may work out an authority's days itself, with the
/// copy of its method beside this folder (scripts/sync-methods.js). None may
/// yet: android/…/NativeDays.kt says when one goes on the list. Until then the
/// app is built without these files; scripts/contract-test-native.sh runs them.
enum NativeDays {
  static let mayAnswer: Set<String> = []

  /// `revision`: the method's, as the days on this iPhone were made with it.
  static func mayAnswer(_ authority: String, revision: Int, allowed: Set<String> = mayAnswer) -> Bool {
    allowed.contains(authority) && REVISIONS[authority] == revision
  }
}
