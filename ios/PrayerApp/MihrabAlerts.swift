import Foundation
import React

/**
 The alerts as JavaScript asks for them (src/native/specs/NativeMihrabAlerts.ts),
 answered by our own code. Asked only where that is on (`isOn`; OwnAlerts.swift).
 */
@objc(MihrabAlerts)
final class MihrabAlerts: RCTEventEmitter {
  private var center: OwnAlertsCenter { .shared }

  @objc override static func requiresMainQueueSetup() -> Bool { false }
  override var methodQueue: DispatchQueue { .main }

  override func supportedEvents() -> [String]! { ["app.notifee.notification-event", "app.notifee.notification-event-background"] }

  override func startObserving() { center.listen { [weak self] name, body in self?.sendEvent(withName: name, body: body) } }
  override func stopObserving() { center.listen(nil) }

  @objc func isOn() -> NSNumber { NSNumber(value: OwnAlerts.isOn) }

  private func answer(_ resolve: @escaping RCTPromiseResolveBlock, _ reject: @escaping RCTPromiseRejectBlock) -> (Error?) -> Void {
    { error in if let error { reject("alerts", error.localizedDescription, error) } else { resolve(nil) } }
  }

  // MARK: Waiting and shown

  @objc(createTriggerNotification:trigger:resolve:reject:)
  func create(_ alert: [String: Any], trigger: [String: Any], resolve: @escaping RCTPromiseResolveBlock, reject: @escaping RCTPromiseRejectBlock) {
    center.add(alert, trigger: trigger, done: answer(resolve, reject))
  }

  @objc(displayNotification:resolve:reject:)
  func display(_ alert: [String: Any], resolve: @escaping RCTPromiseResolveBlock, reject: @escaping RCTPromiseRejectBlock) {
    center.add(alert, trigger: nil, done: answer(resolve, reject))
  }

  @objc(getTriggerNotificationIds:reject:)
  func waitingIds(_ resolve: @escaping RCTPromiseResolveBlock, reject _: @escaping RCTPromiseRejectBlock) { center.waitingIds { resolve($0) } }

  @objc(getTriggerNotifications:reject:)
  func waiting(_ resolve: @escaping RCTPromiseResolveBlock, reject _: @escaping RCTPromiseRejectBlock) { center.waiting { resolve($0) } }

  @objc(getDisplayedNotifications:reject:)
  func shown(_ resolve: @escaping RCTPromiseResolveBlock, reject _: @escaping RCTPromiseRejectBlock) { center.shown { resolve($0) } }

  @objc(cancelWaiting:resolve:reject:)
  func cancelWaiting(_ ids: [String]?, resolve: RCTPromiseResolveBlock, reject _: RCTPromiseRejectBlock) {
    center.cancelWaiting(ids)
    resolve(nil)
  }

  @objc(cancelShown:tag:resolve:reject:)
  func cancelShown(_ ids: [String], tag _: String?, resolve: RCTPromiseResolveBlock, reject _: RCTPromiseRejectBlock) {
    center.takeDown(ids)
    resolve(nil)
  }

  @objc(getInitialNotification:reject:)
  func openedBy(_ resolve: RCTPromiseResolveBlock, reject _: RCTPromiseRejectBlock) { resolve(center.openedBy()) }

  // MARK: What is allowed, and the buttons

  @objc(getNotificationSettings:reject:)
  func settings(_ resolve: @escaping RCTPromiseResolveBlock, reject _: @escaping RCTPromiseRejectBlock) { center.allowed { resolve($0) } }

  @objc(requestPermission:resolve:reject:)
  func ask(_ options: [String: Any]?, resolve: @escaping RCTPromiseResolveBlock, reject _: @escaping RCTPromiseRejectBlock) {
    center.ask(options ?? [:]) { resolve($0) }
  }

  @objc(setNotificationCategories:resolve:reject:)
  func setCategories(_ all: [[String: Any]], resolve: RCTPromiseResolveBlock, reject _: RCTPromiseRejectBlock) {
    center.setCategories(all)
    resolve(nil)
  }

  @objc(getNotificationCategories:reject:)
  func categories(_ resolve: @escaping RCTPromiseResolveBlock, reject _: @escaping RCTPromiseRejectBlock) { center.categories { resolve($0) } }

  // MARK: Android's, which an iPhone does not have

  @objc(createChannel:resolve:reject:)
  func createChannel(_: [String: Any], resolve: RCTPromiseResolveBlock, reject _: RCTPromiseRejectBlock) { resolve(nil) }
  @objc(deleteChannel:resolve:reject:)
  func deleteChannel(_: String, resolve: RCTPromiseResolveBlock, reject _: RCTPromiseRejectBlock) { resolve(nil) }
  @objc(getChannel:resolve:reject:)
  func getChannel(_: String, resolve: RCTPromiseResolveBlock, reject _: RCTPromiseRejectBlock) { resolve(nil) }
  @objc(openAlarmPermissionSettings:reject:)
  func openAlarmPermissionSettings(_ resolve: RCTPromiseResolveBlock, reject _: RCTPromiseRejectBlock) { resolve(nil) }
  @objc(isBatteryOptimizationEnabled:reject:)
  func isBatteryOptimizationEnabled(_ resolve: RCTPromiseResolveBlock, reject _: RCTPromiseRejectBlock) { resolve(false) }
  @objc(openBatteryOptimizationSettings:reject:)
  func openBatteryOptimizationSettings(_ resolve: RCTPromiseResolveBlock, reject _: RCTPromiseRejectBlock) { resolve(nil) }
  @objc(stopForegroundService:reject:)
  func stopForegroundService(_ resolve: RCTPromiseResolveBlock, reject _: RCTPromiseRejectBlock) { resolve(nil) }
}
