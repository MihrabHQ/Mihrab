/// The door from AlertPlan.swift, which contract-tests compile alone, to the alerts (OwnAlerts.swift).
#import "MihrabTurbo.h"

@implementation MihrabAlertPlan (Engine)

+ (void)load
{
  MihrabAlertPlan.post = ^(NSDictionary *notification, NSDictionary *trigger, void (^done)(NSError *)) {
    [MihrabOwnAlerts add:notification trigger:trigger done:done];
  };
}

@end
