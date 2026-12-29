// The Live Activity's own extension.
//
// WHY IT IS SEPARATE, AND WHY THIS HALF IS THE ONE THAT MOVED.
//
// The home-screen widgets need iOS 17 so their buttons can be real buttons
// (`Button(intent:)`) instead of taps that open the app. The Live Activity
// needs to keep working on 16.1, where the Dynamic Island lives. One target
// cannot have two deployment targets, so something had to move out.
//
// It had to be THIS half. WidgetKit ties a widget a user has placed to the
// extension bundle that vends it: move `PrayerTimesWidget` to a new bundle
// identifier and every widget already sitting on someone's home screen turns
// into a dead placeholder they have to notice, delete and re-add. Nobody
// places a Live Activity — the app requests it, per prayer, and it ends
// hours later — so moving it costs exactly nothing. The plan originally had
// this the other way round.
//
// The consequence that remains: home-screen widgets now require iOS 17.
// Live Activities still reach 16.1, which is this target's whole job.
//
// ON THE MAC, FROM macOS 27.3. Before it only a nearby iPhone's activities were
// shown there and a Mac app could start none, so there is nothing for this
// extension to vend — and one that declares no widgets is not a thing worth
// loading. The Mac build therefore marks it as needing 27.3
// (scripts/release/catalyst.ts), and an older macOS passes it over. Built with
// an SDK from before 27.3 (`NO_MAC_ACTIVITIES`: GitHub's machines, which only
// check that it compiles) it has a widget that is nothing, and is not shipped.

import SwiftUI
import WidgetKit
#if canImport(AlarmKit)
import AlarmKit
#endif

@main
struct MihrabLiveActivityBundle: WidgetBundle {
  @WidgetBundleBuilder
  var body: some Widget {
    // ActivityKit is 16.1+, and this target deploys to exactly that — so the
    // availability check is a formality rather than the load-bearing guard it
    // was when this lived alongside a 16.0 widget.
    #if NO_MAC_ACTIVITIES
    NoWidget()
    #else
    if #available(iOSApplicationExtension 16.1, macCatalystApplicationExtension 27.3, *) {
      PrayerLiveActivityWidget()
    }
    #endif
    // The countdown a prayer alarm shows after a Snooze (issue #63). AlarmKit
    // is iOS 26+, and Apple requires this widget to exist for any alarm that
    // can count down — see PrayerAlarmWidget.swift.
    #if canImport(AlarmKit) && !targetEnvironment(macCatalyst)
    if #available(iOSApplicationExtension 26.0, *) {
      PrayerAlarmWidget()
    }
    #endif
  }
}

#if NO_MAC_ACTIVITIES
/// A bundle has to hold something to compile.
private struct NoWidget: Widget {
  var body: some WidgetConfiguration { EmptyWidgetConfiguration() }
}
#endif
