import UIKit
import React
import React_RCTAppDelegate
import ReactAppDependencyProvider
import WidgetKit

/**
 The app, as the PROCESS: one React Native factory for as long as it runs.

 The WINDOW is not made here any more. It belongs to `SceneDelegate` below,
 because iOS 27 refuses to launch an app built with its SDK that has no
 scene: UIKit stops it at launch with "UIScene life cycle is required for
 apps built with this SDK". That is what every build from 2.22.0 to
 2.27.1 did on iOS/iPadOS 27 (all but 2.24.0 were built with Xcode 27) —
 App Review rejected 2.27.1 for it on an iPad Air, and 2.27.0 was live.

 What stays here is what is per-process, not per-window: the factory, and
 the background task, which iOS requires registered before launch ends.
 */
@main
class AppDelegate: UIResponder, UIApplicationDelegate {
  /// The scene's window, mirrored here for code that still asks the app
  /// delegate for "the" window. `SceneDelegate` sets it; nothing here does.
  var window: UIWindow?

  var reactNativeDelegate: ReactNativeDelegate?
  var reactNativeFactory: RCTReactNativeFactory?

  /**
   The orientations the app may ever take, once it is running — asked
   instead of Info.plist's list, which the iPhone's says portrait only so
   that the LAUNCH is portrait (Info.plist's note). The screens narrow this
   (react-native-screens: portrait app-wide, 'default' for the readers that
   turn); this is only the ceiling, as the plist's landscapes used to be.
   */
  func application(
    _ application: UIApplication,
    supportedInterfaceOrientationsFor window: UIWindow?
  ) -> UIInterfaceOrientationMask {
    UIDevice.current.userInterfaceIdiom == .phone ? .allButUpsideDown : .all
  }

  func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    // First: the kept Today screen decodes while everything below runs, so
    // the window's first frame can be it (MihrabLaunchSnapshot.swift).
    LaunchSnapshotStore.shared.preload()
    let delegate = ReactNativeDelegate()
    let factory = RCTReactNativeFactory(delegate: delegate)
    AnimationDriver.keepFormer?()
    delegate.dependencyProvider = RCTAppDependencyProvider()
    // Left is left, on every phone: React Native must not turn `left`/`right`
    // into `start`/`end` on a right-to-left device. The app mirrors itself by
    // the language chosen in it (MainApplication.kt has the whole reason).
    // Before React Native starts, so it holds from this launch on.
    RCTI18nUtil.sharedInstance().swapLeftAndRight(inRTL: false)

    reactNativeDelegate = delegate
    reactNativeFactory = factory

    // "My location" kept up while the app is closed (optional): iOS may be
    // starting the app for a change of place, and the location manager has
    // to be there, with its delegate, to be told (BackgroundLocation.swift).
    MihrabBackgroundLocation.shared.needsEngine = { [weak self] in
      self?.startEngineWithoutWindow()
    }
    MihrabBackgroundLocation.shared.resume()

    // CarPlay: a row pressed in a car that found no JavaScript to hear it
    // (the app started for the car, with no window) starts it, as a move
    // does above. MihrabCarPlay.swift.
    CarPlayStore.shared.needsEngine = { [weak self] in
      self?.startEngineForCar()
    }
    // The Tilawah widget's buttons, which take the same way in.
    TilawahWidgetBridge.start()

    // Register the Live Activity background-refresh task (local rollover, no
    // server). MUST run before launch finishes. No-op when no activity exists.
    LiveActivityRefresher.registerTask()

    // The time zone changed under a running app: start its JavaScript again.
    NotificationCenter.default.addObserver(
      self,
      selector: #selector(timeZoneChanged),
      name: NSNotification.Name.NSSystemTimeZoneDidChange,
      object: nil
    )
    NotificationCenter.default.addObserver(
      self,
      selector: #selector(becameActive),
      name: UIApplication.didBecomeActiveNotification,
      object: nil
    )

    return true
  }

  /**
   The JavaScript engine works out the zone's offset once and keeps it
   (Hermes says so itself: its cache "does not automatically detect changes
   to the system timezone", and React Native never clears it). An app left
   in memory across a change of zone — a flight, the app not closed — goes
   on reading every prayer time on the OLD clock, an hour or more wrong,
   until the process happens to be restarted. Seen on Android (2.38.3,
   Nov 2026; `BackgroundLocation.kt` reloads there); the engine is the same
   one here. Nothing in JavaScript can see it — its own clock is the thing
   that is stale — so the native side, which is told, reloads React Native:
   a new engine, the right clock. iOS posts this for a new zone, not for
   the clocks going forward or back within one.
   */
  ///
  /// Away from the screen it is reloaded at once all the same — the
  /// background update for a move runs in this engine, and on the old clock
  /// would write the alerts an hour off — and once more when the app is
  /// next active: on Android a reload with the window not shown came back
  /// to a blank page, and a second reload in front mended it.
  @objc private func timeZoneChanged() {
    DispatchQueue.main.async {
      if UIApplication.shared.applicationState != .active {
        self.zoneReloadPending = true
      }
      RCTTriggerReloadCommandListeners("time zone changed")
    }
  }

  /**
   STARTED FOR A MOVE, WITH NO WINDOW. React Native starts where the window
   is made — `scene(_:willConnectTo:)` — and an app iOS starts in the
   background for a change of place (it had been closed, or put out of
   memory) may be given no scene at all: the move then waited in `pending`
   with no JavaScript to take it, the half minute iOS lends ran out, and
   the alerts and widgets stayed on the town left behind until the app was
   opened — which is what "Update my location in the background" says it
   spares the reader.

   So a move that finds no engine starts one: the JavaScript only, no view.
   The app's entry listens for the move and takes the one that is waiting
   (`startBackgroundMoveListener`, index.js). When a window does come, it
   is given a view from this same engine (`startReactNative` makes one
   only when there is none).

   A moment later, not at once: on an ordinary start a position can arrive
   before the scene has connected, and the scene is about to start the
   engine itself.
   */
  fileprivate func startEngineWithoutWindow() {
    DispatchQueue.main.asyncAfter(deadline: .now() + 1) { [weak self] in
      guard let self, let factory = self.reactNativeFactory else { return }
      guard !factory.rootViewFactory.hasEngine else { return }
      guard MihrabBackgroundLocation.shared.pending != nil else { return }
      factory.rootViewFactory.startEngine(
        bundle: factory.bundleConfiguration,
        devMenu: factory.devMenuConfiguration
      )
    }
  }

  /**
   STARTED FOR A CAR, WITH NO WINDOW. CarPlay can start the app with only
   its own scene: the phone locked in a pocket, the app not running. The
   car's lists are drawn from what JavaScript wrote the last time it ran
   (`CarPlayStore`), but a row pressed needs JavaScript now — so the
   engine is started, with no view, exactly as for a move. At once: there
   is no window scene on its way to wait for, and when one does come it is
   given a view from this same engine.
   */
  func startEngineForCar() {
    DispatchQueue.main.async { [weak self] in
      guard let self, let factory = self.reactNativeFactory else { return }
      guard !factory.rootViewFactory.hasEngine else { return }
      factory.rootViewFactory.startEngine(
        bundle: factory.bundleConfiguration,
        devMenu: factory.devMenuConfiguration
      )
    }
  }

  @objc private func becameActive() {
    guard zoneReloadPending else { return }
    zoneReloadPending = false
    RCTTriggerReloadCommandListeners("time zone changed while in the background")
  }

  private var zoneReloadPending = false
}

/// Whether React Native's engine has been started. `reactHost` is the
/// factory's own property; its type (`RCTHost`) is C++-backed and Swift is
/// not shown it, so it is asked for by name.
fileprivate extension RCTRootViewFactory {
  var hasEngine: Bool { value(forKey: "reactHost") != nil }

  /// React Native's own "the engine, and no view":
  /// `initializeReactHostWithLaunchOptions:bundleConfiguration:devMenuConfiguration:`,
  /// as `startReactNative` calls it — with the dev menu's configuration
  /// nil, which is what it is in a release build
  /// (`[RCTDevMenuConfiguration defaultConfiguration]` returns nil there).
  /// Swift is shown that argument as one that cannot be nil, and making one
  /// up crashed the app at this line on an iPhone 13 (the first try of
  /// this, Nov 2026). So the method is called as Objective-C calls it.
  func startEngine(bundle: RCTBundleConfiguration, devMenu: RCTDevMenuConfiguration?) {
    let selector = NSSelectorFromString(
      "initializeReactHostWithLaunchOptions:bundleConfiguration:devMenuConfiguration:"
    )
    guard responds(to: selector), let implementation = method(for: selector) else { return }
    typealias Start = @convention(c) (AnyObject, Selector, NSDictionary?, AnyObject, AnyObject?) -> Void
    unsafeBitCast(implementation, to: Start.self)(self, selector, nil, bundle, devMenu)
  }
}

/**
 The window, and the links that arrive at it.

 One scene, never more (`UIApplicationSupportsMultipleScenes` is false in
 Info.plist): Mihrab is one app with one navigation stack, and a second
 window would be a second React tree with its own idea of where you are.

 A LINK NOW ARRIVES IN TWO PLACES, and both are needed. A widget tap that
 LAUNCHES the app comes in `connectionOptions.urlContexts`; one that finds
 it already running comes to `scene(_:openURLContexts:)`. The app
 delegate's `application(_:open:options:)` is never called for a
 scene-based app, so without both a widget opens Mihrab on whatever screen
 it was last on — the link accepted by the system and silently dropped.
 */
class SceneDelegate: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?

  private var app: AppDelegate? {
    UIApplication.shared.delegate as? AppDelegate
  }

  func scene(
    _ scene: UIScene,
    willConnectTo session: UISceneSession,
    options connectionOptions: UIScene.ConnectionOptions
  ) {
    guard let windowScene = scene as? UIWindowScene, let app else { return }
    #if targetEnvironment(macCatalyst)
    // Started out of sight, it may be for the Live Activity's card alone
    // (`MacCard`), whose link comes a moment after this: nothing is begun
    // until then.
    if app.window == nil, MacCard.isHidden {
      begin = { [weak self] in self?.open(windowScene, connectionOptions, in: app) }
      if connectionOptions.urlContexts.contains(where: { $0.url == MacCard.passed }) {
        MacCard.settle(orBegin: begin)
        begin = nil
        return
      }
      DispatchQueue.main.asyncAfter(deadline: .now() + 2) { [weak self] in
        self?.begin?()
        self?.begin = nil
      }
      return
    }
    #endif
    open(windowScene, connectionOptions, in: app)
  }

  #if targetEnvironment(macCatalyst)
  private var begin: (() -> Void)?
  #endif

  private func open(
    _ scene: UIWindowScene, _ connectionOptions: UIScene.ConnectionOptions, in app: AppDelegate
  ) {
    let window = UIWindow(windowScene: scene)

    // The key the widgets sign their links with (LinkGuard.swift), made the
    // first time the app has a window. A widget drawn before there was one
    // has unsigned links, so it is drawn again.
    if LinkGuard.makeKeyIfMissing() {
      WidgetCenter.shared.reloadTimelines(ofKind: "MihrabReading")
    }

    // A scene can be disconnected while the process lives on — iPadOS
    // reclaiming a backgrounded app's scene, or the Mac window closed and
    // reopened from the Dock — and connected again later. The React tree
    // outlived it, so move it into the new window rather than starting a
    // second one beside it.
    if let existing = app.window?.rootViewController {
      app.window?.rootViewController = nil
      window.rootViewController = existing
      self.window = window
      app.window = window
      window.makeKeyAndVisible()
      if !connectionOptions.urlContexts.isEmpty {
        deliver(connectionOptions.urlContexts)
      }
      return
    }

    self.window = window
    app.window = window
    #if targetEnvironment(macCatalyst)
    // Smaller than this and the pages do not fit: Tasbih's ring lay over its
    // words and a sheet's title under the window's own buttons.
    scene.sizeRestrictions?.minimumSize = MacWindow.smallest
    // The app's theme from its first frame. The window began in the system's,
    // and a dark theme on a light Mac opened with a flash of cream.
    window.overrideUserInterfaceStyle = MacWindow.lastStyle
    #endif

    // `Linking.getInitialURL()` reads the launching link from the launch
    // options, as it always has — so that is where it is put.
    var launchOptions: [UIApplication.LaunchOptionsKey: Any] = [:]
    if let context = connectionOptions.urlContexts.first {
      launchOptions[.url] = LinkGuard.vet(context.url)
      if let source = context.options.sourceApplication {
        launchOptions[.sourceApplication] = source
      }
    }

    // An engine started for a move, before any window (the app delegate's
    // `startEngineWithoutWindow`), was started with no launch options: the
    // link that opens the app now is not its "initial URL". It is handed
    // over as a link that found the app running — once the first screen is
    // up, when the navigation is there to hear it.
    let engineWasRunning = app.reactNativeFactory?.rootViewFactory.hasEngine == true

    app.reactNativeFactory?.startReactNative(
      withModuleName: "PrayerApp",
      in: window,
      launchOptions: launchOptions.isEmpty ? nil : launchOptions
    )
    // The last Today screen over the window, as its first frame, until the
    // live one has committed under it — MihrabLaunchSnapshot.swift.
    LaunchSnapshotStore.shared.show(in: window, options: connectionOptions)
    // Between the launch screen and React Native's first frame the window
    // showed the root view's own ground — the system's white or black, not
    // the launch screen's colour. The same colour as the launch screen now,
    // so nothing changes until the app has something to show.
    window.backgroundColor = LaunchSnapshotStore.launchColor
    window.rootViewController?.view.backgroundColor = LaunchSnapshotStore.launchColor
    // The link, for an engine that was started before there was a window.
    if engineWasRunning, !connectionOptions.urlContexts.isEmpty {
      let contexts = connectionOptions.urlContexts
      var token: NSObjectProtocol?
      token = NotificationCenter.default.addObserver(
        forName: NSNotification.Name("RCTContentDidAppearNotification"),
        object: nil,
        queue: .main
      ) { [weak self] _ in
        if let token { NotificationCenter.default.removeObserver(token) }
        token = nil
        self?.deliver(contexts)
      }
    }
  }

  /// Hand `mihrab://…` to React Native's Linking module, which turns it into
  /// the `url` event React Navigation's linking config listens for.
  ///
  /// BY THE SCENE'S OWN DOOR. React Native 0.88 gave RCTLinkingManager one
  /// (`scene:openURLContexts:`) and made the app delegate's
  /// (`application:openURL:options:`) answer NO and do nothing in an app
  /// that has a scene delegate — which this is. This method went on calling
  /// the old one: every link that found the app already running was
  /// accepted by the system and dropped, so a widget tap or a `mihrab://`
  /// link changed nothing unless it also launched the app. Found on an
  /// iPhone, with main installed over 2.39.0.
  ///
  /// VETTED FIRST, so no longer through that door. What a link asks to
  /// happen is honoured only from the app's own links (LinkGuard.swift), and
  /// `scene:openURLContexts:` takes the system's own `UIOpenURLContext`,
  /// whose address cannot be changed. All that method does with it is post
  /// `RCTOpenURLNotification` with the address as `url`, which the Linking
  /// module is listening for, so the vetted address is posted the same way
  /// (`__tests__/linkGuardIos.test.ts` holds React Native's source to that).
  func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
    #if targetEnvironment(macCatalyst)
    if URLContexts.contains(where: { $0.url == MacCard.passed }) {
      let begin = begin
      self.begin = nil
      MacCard.settle(orBegin: begin)
      return
    }
    #endif
    deliver(URLContexts)
  }

  /// One link, as RCTLinkingManager takes one: vetted, then handed to the
  /// Linking module.
  private func deliver(_ contexts: Set<UIOpenURLContext>) {
    guard let context = contexts.first else { return }
    NotificationCenter.default.post(
      name: NSNotification.Name("RCTOpenURLNotification"),
      object: nil,
      userInfo: ["url": LinkGuard.vet(context.url).absoluteString]
    )
  }

  /** Still on screen: the moment to keep it for the next launch's first frame. */
  func sceneWillResignActive(_ scene: UIScene) {
    LaunchSnapshotStore.shared.capture(window)
    #if targetEnvironment(macCatalyst)
    if let window { MacWindow.lastStyle = window.overrideUserInterfaceStyle }
    #endif
  }

  func sceneDidEnterBackground(_ scene: UIScene) {
    // Queue the next background refresh as we background (the Live
    // Activity's and the prayer alerts'), so iOS has a pending task to run
    // while suspended (no-op with neither). This was `applicationDidEnterBackground`, which a
    // scene-based app never receives.
    LiveActivityRefresher.scheduleRefresh()
  }
}

#if targetEnvironment(macCatalyst)
/**
 The Live Activity's card, once the prayer it counts to has come: taken down
 ("Show from"), or moved on to the next. The card's own extension asks for it,
 by `mihrab://card-passed`: the app is told if it is running, and is otherwise
 started, hidden, for this alone — no React Native — and quits again
 (`CardPassed`, PrayerLiveActivityWidget.swift, says why).
 */
@MainActor
enum MacCard {
  static let passed = URL(string: "mihrab://card-passed")!

  /// The app out of sight, windows and all.
  static var isHidden: Bool { mac?.value(forKey: "hidden") as? Bool == true }
  private static var mac: NSObject? {
    (NSClassFromString("NSApplication") as? NSObject.Type)?.value(forKey: "sharedApplication") as? NSObject
  }

  /// `begin`: what a start for this alone has held back. It quits instead,
  /// unless the app was brought up in the meantime.
  static func settle(orBegin begin: (() -> Void)?) {
    Task {
      #if canImport(ActivityKit) && !NO_MAC_ACTIVITIES
      if #available(macCatalyst 27.3, *) { await LiveActivityRefresher.refreshRunningActivities() }
      #endif
      guard let begin else { return }
      // What was asked of the system goes out after the call returns.
      try? await Task.sleep(nanoseconds: 1_000_000_000)
      if isHidden { exit(0) } else { begin() }
    }
  }
}

/** What a Mac window is opened with. */
enum MacWindow {
  /// In the app's own points, which the Mac draws at about three quarters.
  static let smallest = CGSize(width: 900, height: 720)
  private static let styleKey = "MihrabMacWindowStyle"
  /// The theme the window wore when it was last left: light, dark, or the system's.
  static var lastStyle: UIUserInterfaceStyle {
    get { UIUserInterfaceStyle(rawValue: UserDefaults.standard.integer(forKey: styleKey)) ?? .unspecified }
    set { UserDefaults.standard.set(newValue.rawValue, forKey: styleKey) }
  }
}
#endif

/**
 The root view controller React Native would make — a plain
 `UIViewController` that answers for the status bar — with one addition: it
 hears about a rotation BEFORE UIKit animates it, which nothing in JavaScript
 can, and tells the muṣḥaf's rotation cover (MihrabRotationCover.swift).
 */
final class MihrabRootViewController: UIViewController {
  /// What the app's `<StatusBar>` says, as React Native's own root answers.
  /// Without these the bar never hides and never changes its ink (Info.plist,
  /// UIViewControllerBasedStatusBarAppearance).
  override var prefersStatusBarHidden: Bool { RCTStatusBarAppearance.hidden }
  override var preferredStatusBarStyle: UIStatusBarStyle { RCTStatusBarAppearance.style }
  override var preferredStatusBarUpdateAnimation: UIStatusBarAnimation {
    RCTStatusBarAppearance.updateAnimation
  }
  /// And nobody else: react-native-screens has every controller hand the
  /// question to the screen on show, which says "shown" and "default" when it
  /// was given no `statusBar…` option. Only the welcome is given one: it is
  /// presented over this controller, and iOS asks it and not this.
  override var childForStatusBarHidden: UIViewController? { nil }
  override var childForStatusBarStyle: UIViewController? { nil }

  /**
   PORTRAIT UNTIL A SCREEN SAYS OTHERWISE. react-native-screens answers this
   for the root from the screen on show (its `orientation` option: portrait
   app-wide, 'default' for the readers that turn) — but only once that
   screen's view controller is here. Before it, through the launch and the
   load, this was UIKit's own answer, every orientation but upside down on
   an iPhone: opened on its side, the app came up in landscape and turned
   back to portrait when the first screen mounted. The iPad keeps UIKit's
   answer (Info.plist gives it every orientation, and it ignores a lock in
   Split View anyway).
   */
  override var supportedInterfaceOrientations: UIInterfaceOrientationMask {
    if traitCollection.userInterfaceIdiom == .phone, screensHaveNotSpoken {
      return .portrait
    }
    // UIViewController's own, which react-native-screens has taken over to
    // ask the screen on show.
    return super.supportedInterfaceOrientations
  }

  /// No screen's orientation yet: no screen stack, or a stack whose answer
  /// is still "inherit" (RNSOrientationInherit, 0) because its first
  /// screen's options are not in — which would mean the app's whole
  /// ceiling, landscape included, for the moment the first screen mounts.
  private var screensHaveNotSpoken: Bool {
    let ask = NSSelectorFromString("evaluateOrientation")
    guard let child = children.last, child.responds(to: ask) else { return true }
    typealias Evaluate = @convention(c) (AnyObject, Selector) -> Int
    let evaluate = unsafeBitCast(child.method(for: ask), to: Evaluate.self)
    return evaluate(child, ask) == 0
  }

  override func viewWillTransition(
    to size: CGSize,
    with coordinator: UIViewControllerTransitionCoordinator
  ) {
    MihrabRotationCover.shared.willTransition(
      from: view.bounds.size,
      to: size,
      in: view.window
    )
    super.viewWillTransition(to: size, with: coordinator)
  }
}

class ReactNativeDelegate: RCTDefaultReactNativeFactoryDelegate {
  override func createRootViewController() -> UIViewController {
    MihrabRootViewController()
  }

  override func bundleURL() -> URL? {
#if DEBUG
    RCTBundleURLProvider.sharedSettings().jsBundleURL(forBundleRoot: "index")
#else
    Bundle.main.url(forResource: "main", withExtension: "jsbundle")
#endif
  }
}
