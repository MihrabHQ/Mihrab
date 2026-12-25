/// As much of React as MihrabPlayer.swift touches: an event emitter that hands
/// its events to whoever drives the test.
import Foundation

public typealias RCTPromiseResolveBlock = (Any?) -> Void
public typealias RCTPromiseRejectBlock = (String?, String?, Error?) -> Void

@objc open class RCTEventEmitter: NSObject {
  public var heard: ((String, Any?) -> Void)?
  @objc open class func requiresMainQueueSetup() -> Bool { true }
  open var methodQueue: DispatchQueue! { .main }
  open func supportedEvents() -> [String]! { [] }
  open func startObserving() {}
  open func stopObserving() {}
  open func invalidate() {}
  open func sendEvent(withName name: String!, body: Any!) { heard?(name, body) }
}
