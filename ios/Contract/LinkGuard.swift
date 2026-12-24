//  Which mihrab:// links are the app's own (security review, Dec 2026).
//
//  This file is in BOTH targets: the widget signs its links with it, the app
//  vets every link with it. Android's twin is LinkGuard.kt, and the why is
//  the same. Any web page and any app can open a mihrab:// link. Most links
//  only choose a page, and a stranger's link may do that. A few ask for
//  something to HAPPEN on arrival (the recitation to start, the page opened
//  as the khatmah's session, the share sheet), and those are the widgets' to
//  ask for, not a web page's: a page somebody merely visited could otherwise
//  start the phone reciting.
//
//  So the app's own links carry a key nobody else has: a random value the
//  APP makes once and keeps in the app group, where the widget can read it
//  and no other app can. A widget has no door to the app but the address,
//  so on iOS the key rides in the address (Android puts it on the intent);
//  the system hands that address to the app alone. `vet` runs before React
//  Native is shown the link: with the key the link is left as it is, without
//  it the acting parameters are taken off and the link opens its page like
//  any other. The key is taken off either way, so JavaScript never sees it.
//
//  ONLY THE APP MAKES THE KEY, and only with its window on its way. Group
//  defaults that cannot be read (a locked phone, a container that is not
//  there) look exactly like defaults with no key in them, and a side that
//  made a new one then would silently unsign every link already drawn.
//
//  A build without the app group (the ad-hoc Mac build) has no key at all:
//  nothing can be signed, so a link there opens its page and nothing acts.

import Foundation
import Security

enum LinkGuard {
  /// The parameters that act on arrival. `__tests__/linkParamsAreListed.test.ts`
  /// marks the same three, and `__tests__/linkGuardIos.test.ts` holds them equal.
  static let acting: Set<String> = ["playFromAyah", "sessionKhatmah", "share"]

  /// The parameter the key rides in. Not one any route reads.
  static let param = "linkKey"

  static let stored = "link_guard_key"

  #if targetEnvironment(macCatalyst)
  private static let suite = "GAW23HT439.group.com.prayerapp"
  #else
  private static let suite = "group.com.prayerapp"
  #endif

  /// The key, if there is one. The widget's side: read, never make.
  static func key(in defaults: UserDefaults? = UserDefaults(suiteName: suite)) -> String? {
    guard let found = defaults?.string(forKey: stored), found.utf8.count == 64 else { return nil }
    return found
  }

  /// The app's side: the key, made now if there has never been one.
  /// Answers whether it was made by this call (the widgets are then redrawn).
  @discardableResult
  static func makeKeyIfMissing(in defaults: UserDefaults? = UserDefaults(suiteName: suite)) -> Bool {
    guard let defaults, key(in: defaults) == nil else { return false }
    var bytes = [UInt8](repeating: 0, count: 32)
    guard SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes) == errSecSuccess else { return false }
    defaults.set(bytes.map { String(format: "%02x", $0) }.joined(), forKey: stored)
    return key(in: defaults) != nil
  }

  /// Mark a link as the app's own. Without a key the link goes as it is.
  static func sign(_ url: URL?, in defaults: UserDefaults? = UserDefaults(suiteName: suite)) -> URL? {
    guard let url, let key = key(in: defaults),
          var parts = URLComponents(url: url, resolvingAgainstBaseURL: false) else { return url }
    parts.queryItems = (parts.queryItems ?? []).filter { $0.name != param } + [URLQueryItem(name: param, value: key)]
    return parts.url ?? url
  }

  /// Before the link is read: the key comes off, and a link that is not the
  /// app's own loses what acts.
  static func vet(_ url: URL, in defaults: UserDefaults? = UserDefaults(suiteName: suite)) -> URL {
    guard url.scheme?.lowercased() == "mihrab" else { return url }
    guard var parts = URLComponents(url: url, resolvingAgainstBaseURL: false) else {
      // An address that cannot be taken apart cannot be vetted: its page, at most.
      return URL(string: "mihrab://") ?? url
    }
    let items = parts.queryItems ?? []
    let given = items.filter { $0.name == param }.compactMap(\.value)
    let own = given.count == 1 && key(in: defaults).map { same(given[0], $0) } == true
    let kept = items.filter { $0.name != param && (own || !acting.contains($0.name)) }
    if kept.count == items.count { return url }
    parts.queryItems = kept.isEmpty ? nil : kept
    return parts.url ?? URL(string: "mihrab://") ?? url
  }

  /// Equal or not, in the same time whichever byte differs.
  private static func same(_ a: String, _ b: String) -> Bool {
    let x = Array(a.utf8), y = Array(b.utf8)
    guard x.count == y.count else { return false }
    var diff: UInt8 = 0
    for i in 0..<x.count { diff |= x[i] ^ y[i] }
    return diff == 0
  }
}
