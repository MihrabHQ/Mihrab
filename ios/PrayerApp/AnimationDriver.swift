import Foundation

/**
 React Native 0.89 moved `useNativeDriver` animations onto a new engine, its
 shared animation backend. On iOS 26 that engine can lose a view's first
 animation: a page that is set clear and then faded in stays clear. The welcome's
 second page was blank on a new iPhone, with nothing to press. Views keep an old
 value after an animation by it too (react-native #60603).

 So the app keeps the engine every version up to 2.47 had. Take this out, with
 AnimationDriver.mm, when React Native has mended it: walk the welcome on a new
 iOS 26 simulator without it first.
 */
@objc(MihrabAnimationDriver)
final class AnimationDriver: NSObject {
  /// Set by AnimationDriver.mm, which can name React Native's switches.
  @objc static var keepFormer: (() -> Void)?
}
