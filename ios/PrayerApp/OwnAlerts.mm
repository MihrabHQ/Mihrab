/// The door from the alerts' engine (ios/Alerts) to OwnAlerts.swift, as AlertPlan.mm's is the other way.
#import "MihrabTurbo.h"

#if __has_include(<MihrabAlerts/NotifeeCore.h>)
#import <MihrabAlerts/NotifeeCore.h>
#else
#import "NotifeeCore.h"
#endif

@implementation MihrabOwnAlerts (Engine)

+ (void)load
{
  NotifeeCore.ownContent = ^UNMutableNotificationContent *(NSDictionary *notification, NSDictionary *trigger) {
    return MihrabOwnAlerts.isOn ? [MihrabOwnAlerts contentFor:notification trigger:trigger] : nil;
  };
  NotifeeCore.ownMoment = ^UNNotificationTrigger *(NSDictionary *trigger) {
    return MihrabOwnAlerts.isOn ? [MihrabOwnAlerts momentFor:trigger] : nil;
  };
}

@end
