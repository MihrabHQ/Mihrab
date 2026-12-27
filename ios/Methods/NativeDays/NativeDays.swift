/// Whether the native side may work out an authority's days itself, with the
/// copy of its method beside this folder (scripts/sync-methods.ts):
/// android/…/NativeDays.kt says when one goes on the list. What they are for is
/// FurtherAlerts.swift.
enum NativeDays {
  static let mayAnswer: Set<String> = ["sweden", "diyanet", "morocco", "algeria", "indonesia", "tatarstan", "cdum", "albania", "bulgaria", "egypt", "kuwait", "qatar", "jordan", "kazakhstan", "brunei", "banuri", "uae", "tehran", "wifaq", "tunisia", "saudi", "norway", "maldives", "oman", "srilanka", "mjc", "iggo"]

  /// `revision`: the method's, as the days on this iPhone were made with it.
  static func mayAnswer(_ authority: String, revision: Int, allowed: Set<String> = NativeDays.mayAnswer) -> Bool {
    allowed.contains(authority) && REVISIONS[authority] == revision
  }
}
