#import "MihrabTurbo.h"

@interface MihrabCarPlay (Turbo) <NativeMihrabCarPlaySpec>
@end

@implementation MihrabCarPlay (Turbo)

RCT_EXPORT_MODULE(MihrabCarPlay)

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:(const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::NativeMihrabCarPlaySpecJSI>(params);
}

@end
