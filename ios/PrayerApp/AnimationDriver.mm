#import "MihrabTurbo.h"
#import <react/featureflags/ReactNativeFeatureFlags.h>
#import <react/featureflags/ReactNativeFeatureFlagsOverridesOSSStable.h>

using namespace facebook::react;

namespace {
/// React Native's own choices for a release, but for the shared animation backend (AnimationDriver.swift says why).
class MihrabFeatureFlags : public ReactNativeFeatureFlagsOverridesOSSStable {
 public:
  bool useSharedAnimatedBackend() override
  {
    return false;
  }
};
} // namespace

@interface MihrabAnimationDriverLoader : NSObject
@end

@implementation MihrabAnimationDriverLoader
+ (void)load
{
  // After the factory has made React Native's choices, which it may do only once, and before anything is drawn by them.
  MihrabAnimationDriver.keepFormer = ^{
    if (auto read = ReactNativeFeatureFlags::dangerouslyForceOverride(std::make_unique<MihrabFeatureFlags>())) {
      NSLog(@"[Mihrab] feature flags read before they were set: %s", read->c_str());
    }
  };
}
@end
