// Mihrab in the car, on CarPlay: docs/carplay-plan.md.
//
// A Mac has no CarPlay and its SDK has no such framework to import, so none
// of this is built for Mac Catalyst.
#if canImport(CarPlay) && !targetEnvironment(macCatalyst)
import CarPlay
import MediaPlayer
import UIKit

/**
 The car's screens: a tab bar of lists, and the system's playing screen.

 CarPlay draws an audio app itself, from templates the app fills in. This
 fills them from the two documents JavaScript keeps in `CarPlayStore` — the
 same tree and live document Android Auto is drawn from
 (src/car/carCatalogue.ts) — so the two cars show one catalogue: Tilawah
 (carry on, what suits the hour, shuffle, recently played), Quran (surahs,
 juz, passages), Hifz when revision is due, and Reciter.

 WHAT A ROW DOES is the app's: a press goes to JavaScript as a request
 (`CarPlayStore.request`), which starts the listen the way the Listen page
 does, and the playing screen is shown. The playing screen itself is the
 system's, fed by the player as the Lock Screen is; this adds its buttons
 — an ayah back, an ayah on, shuffle, speed — which run the same four
 controls as the Tilawah widget's.

 Nothing is played because the car connected.
 */
class CarPlaySceneDelegate: UIResponder, CPTemplateApplicationSceneDelegate {
  private var interface: CPInterfaceController?
  private var tabBar: CPTabBarTemplate?
  /// The list on screen for each folder of the tree, to refill when it changes.
  private var lists: [String: CPListTemplate] = [:]

  func templateApplicationScene(
    _ templateApplicationScene: CPTemplateApplicationScene,
    didConnect interfaceController: CPInterfaceController
  ) {
    interface = interfaceController
    // The words on the rows are JavaScript's: with none kept from an earlier
    // run there is nothing to draw until it has run once.
    (UIApplication.shared.delegate as? AppDelegate)?.startEngineForCar()
    CarPlayStore.shared.onChange = { [weak self] change in self?.changed(change) }
    setUpPlayingScreen()
    showRoot()
  }

  func templateApplicationScene(
    _ templateApplicationScene: CPTemplateApplicationScene,
    didDisconnectInterfaceController interfaceController: CPInterfaceController
  ) {
    CarPlayStore.shared.onChange = nil
    interface = nil
    tabBar = nil
    lists = [:]
    tabIds = []
  }

  // MARK: - The tree

  private typealias Row = [String: Any]

  private func rows(_ id: String) -> [Row] {
    ((CarPlayStore.shared.tree?["nodes"] as? [String: Any])?[id] as? [Row]) ?? []
  }

  private func symbol(_ icon: String?) -> UIImage? {
    // The tree names Android's drawables; these are their SF Symbols.
    let name: String
    switch icon {
    case "ic_car_listen": name = "headphones"
    case "ic_car_quran": name = "book"
    case "ic_car_hifz": name = "arrow.triangle.2.circlepath"
    case "ic_car_reciter": name = "person.wave.2"
    default: name = "music.note.list"
    }
    return UIImage(systemName: name)
  }

  /// The tabs on screen, by id, in order.
  private var tabIds: [String] = []

  private func showRoot() {
    guard let interface else { return }
    let tabs = (CarPlayStore.shared.tree?["tabs"] as? [Row]) ?? []
    let ids = tabs.prefix(CPTabBarTemplate.maximumTabCount).compactMap { $0["id"] as? String }
    // The same tabs with other rows (the hour moved on, something was
    // played): the lists on screen are refilled where they stand. Making
    // them again would take the driver back to the first tab, and off the
    // playing screen a moment after a row was pressed.
    if tabBar != nil, !ids.isEmpty, ids == tabIds {
      for (id, list) in lists { list.updateSections(sections(id)) }
      return
    }
    tabIds = ids
    lists = [:]
    var templates: [CPTemplate] = []
    for tab in tabs.prefix(CPTabBarTemplate.maximumTabCount) {
      guard let id = tab["id"] as? String else { continue }
      let list = CPListTemplate(title: tab["t"] as? String, sections: sections(id))
      list.tabTitle = tab["t"] as? String
      list.tabImage = symbol(tab["icon"] as? String)
      lists[id] = list
      templates.append(list)
    }
    if templates.isEmpty {
      // Before JavaScript has ever written a tree: one empty list under the
      // app's name, filled in as soon as it has.
      let waiting = CPListTemplate(title: "Mihrab", sections: [])
      waiting.tabImage = symbol("ic_car_listen")
      templates = [waiting]
    }
    if let tabBar {
      tabBar.updateTemplates(templates)
    } else {
      let bar = CPTabBarTemplate(templates: templates)
      tabBar = bar
      interface.setRootTemplate(bar, animated: false, completion: nil)
    }
  }

  /// A folder's rows as sections: rows that share a heading and follow one another are one section.
  private func sections(_ id: String) -> [CPListSection] {
    let live = CarPlayStore.shared.live
    let at = live?["at"] as? [String: Any]
    var out: [CPListSection] = []
    var items: [CPListItem] = []
    var heading: String?
    var count = 0
    func close() {
      if !items.isEmpty { out.append(CPListSection(items: items, header: heading, sectionIndexTitle: nil)) }
      items = []
    }
    for row in rows(id) {
      // What the car will not draw is not sent: it takes so many rows, and
      // so many sections, and says how many.
      if count >= CPListTemplate.maximumItemCount { break }
      let group = row["g"] as? String
      if group != heading {
        close()
        if out.count >= CPListTemplate.maximumSectionCount { break }
        heading = group
      }
      if let item = item(row, live: live, at: at) {
        items.append(item)
        count += 1
      }
    }
    close()
    return out
  }

  private func item(_ row: Row, live: [String: Any]?, at: [String: Any]?) -> CPListItem? {
    guard let id = row["id"] as? String, var title = row["t"] as? String else { return nil }
    var detail = row["s"] as? String
    let kind = row["k"] as? String ?? "play"
    // The Carry on row's words are the live document's: where the listen is.
    if id == "resume", let resume = live?["resume"] as? [String: Any] {
      title = resume["t"] as? String ?? title
      detail = resume["s"] as? String ?? detail
    }
    let item = CPListItem(text: title, detailText: detail)
    // How far through the surah being listened to.
    if let current = at?["id"] as? String, current == id, let progress = at?["p"] as? Double {
      item.playbackProgress = CGFloat(min(1, max(0, progress)))
    }
    switch kind {
    case "dir":
      item.accessoryType = .disclosureIndicator
      item.handler = { [weak self] _, done in
        self?.open(id, title: title)
        done()
      }
    case "play":
      item.handler = { [weak self] _, done in
        self?.play(id)
        done()
      }
    default:
      // A line to read: the next prayer and its time.
      break
    }
    return item
  }

  private func open(_ id: String, title: String) {
    guard let interface else { return }
    let list = CPListTemplate(title: title, sections: sections(id))
    lists[id] = list
    interface.pushTemplate(list, animated: true, completion: nil)
  }

  private func play(_ id: String) {
    CarPlayStore.shared.error = nil
    CarPlayStore.shared.request(["action": "playId", "mediaId": id])
    showPlaying()
  }

  private func showPlaying() {
    guard let interface, !(interface.topTemplate is CPNowPlayingTemplate) else { return }
    interface.pushTemplate(CPNowPlayingTemplate.shared, animated: true, completion: nil)
  }

  // MARK: - What changed

  private func changed(_ change: CarPlayStore.Change) {
    switch change {
    case .tree:
      showRoot()
    case .live:
      // Where the listen is: the Carry on row, and the surah's progress.
      for (id, list) in lists { list.updateSections(sections(id)) }
    case .shuffle:
      setUpPlayingScreen()
    case .error:
      guard let message = CarPlayStore.shared.error, let interface else { return }
      let ok = CPAlertAction(title: "OK", style: .cancel) { [weak interface] _ in
        interface?.dismissTemplate(animated: true, completion: nil)
      }
      // Over whatever is showing; not twice.
      guard interface.presentedTemplate == nil else { return }
      interface.presentTemplate(CPAlertTemplate(titleVariants: [message], actions: [ok]), animated: true, completion: nil)
    }
  }

  // MARK: - The playing screen

  private func control(_ name: String) {
    CarPlayStore.shared.request(["action": "control", "control": name])
  }

  private func setUpPlayingScreen() {
    let playing = CPNowPlayingTemplate.shared
    var buttons: [CPNowPlayingButton] = []
    if let back = UIImage(systemName: "backward.end") {
      buttons.append(CPNowPlayingImageButton(image: back) { [weak self] _ in self?.control("prevAyah") })
    }
    let shuffle = CPNowPlayingShuffleButton { [weak self] _ in self?.control("shuffle") }
    shuffle.isSelected = CarPlayStore.shared.shuffle
    buttons.append(shuffle)
    buttons.append(CPNowPlayingPlaybackRateButton { [weak self] _ in self?.control("speed") })
    if let forward = UIImage(systemName: "forward.end") {
      buttons.append(CPNowPlayingImageButton(image: forward) { [weak self] _ in self?.control("nextAyah") })
    }
    playing.updateNowPlayingButtons(buttons)
    // The speed button takes what it shows from this command, and reads "0×"
    // while it is off. The press itself is the button's own, above; a speed
    // asked for by voice is not something the app takes yet.
    let speeds = MPRemoteCommandCenter.shared().changePlaybackRateCommand
    speeds.supportedPlaybackRates = [0.75, 1, 1.25, 1.5, 2]
    speeds.isEnabled = true
    speeds.removeTarget(nil)
    speeds.addTarget { _ in .commandFailed }
    playing.isUpNextButtonEnabled = false
    playing.isAlbumArtistButtonEnabled = false
  }
}
#endif
