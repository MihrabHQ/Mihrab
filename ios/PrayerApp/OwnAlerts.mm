/// Our own code for the alerts (OwnAlerts.swift, OwnAlertsCenter.swift, MihrabAlerts.swift) as a module of
/// JavaScript's, and its place beside the library (ios/Alerts): where ours is on the library stands down.
#import "MihrabTurbo.h"

#if __has_include(<MihrabAlerts/NotifeeCore.h>)
#import <MihrabAlerts/NotifeeCore.h>
#else
#import "NotifeeCore.h"
#endif

@interface MihrabAlerts (Turbo) <NativeMihrabAlertsSpec>
@end

@implementation MihrabAlerts (Turbo)

RCT_EXPORT_MODULE(MihrabAlerts)

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:(const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::NativeMihrabAlertsSpecJSI>(params);
}

@end

@implementation MihrabOwnAlerts (Engine)

+ (void)load
{
  NotifeeCore.standsDown = MihrabOwnAlerts.isOn;
  if (NotifeeCore.standsDown) [MihrabOwnAlerts beginAtLaunch];
}

@end
