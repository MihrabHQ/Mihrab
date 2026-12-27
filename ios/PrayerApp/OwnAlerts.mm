/// The alerts (OwnAlerts.swift, OwnAlertsCenter.swift, MihrabAlerts.swift) as a module of JavaScript's, and their start.
#import "MihrabTurbo.h"

@interface MihrabAlerts (Turbo) <NativeMihrabAlertsSpec>
@end

@implementation MihrabAlerts (Turbo)

RCT_EXPORT_MODULE(MihrabAlerts)

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:(const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::NativeMihrabAlertsSpecJSI>(params);
}

@end

@implementation MihrabOwnAlerts (Start)

+ (void)load
{
  [MihrabOwnAlerts beginAtLaunch];
}

@end
