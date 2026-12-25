/// The door from AlertPlan.swift to the alerts' engine (ios/Alerts), which
/// Swift cannot name: this target has no bridging header.
#import "MihrabTurbo.h"

#if __has_include(<MihrabAlerts/NotifeeCore.h>)
#import <MihrabAlerts/NotifeeCore.h>
#else
#import "NotifeeCore.h"
#endif

@implementation MihrabAlertPlan (Engine)

+ (void)load
{
  MihrabAlertPlan.post = ^(NSDictionary *notification, NSDictionary *trigger, void (^done)(NSError *)) {
    if (MihrabOwnAlerts.isOn) {
      [MihrabOwnAlerts add:notification trigger:trigger done:done];
      return;
    }
    [NotifeeCore createTriggerNotification:notification
                               withTrigger:trigger
                                 withBlock:^(NSError *error) {
                                   done(error);
                                 }];
  };
}

@end
