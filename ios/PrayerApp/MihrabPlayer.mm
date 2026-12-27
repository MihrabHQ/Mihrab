#import "MihrabTurbo.h"

@interface MihrabPlayer (Turbo) <NativeMihrabPlayerSpec>
@end

@implementation MihrabPlayer (Turbo)

RCT_EXPORT_MODULE(MihrabPlayer)

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:(const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::NativeMihrabPlayerSpecJSI>(params);
}

@end
