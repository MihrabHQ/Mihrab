#import "NotifeeCore.h"
#import "NotifeeCoreUtil.h"
@interface NotifeeCore (Test)
+ (UNMutableNotificationContent *)buildNotificationContent:(NSDictionary *)notification withTrigger:(NSDictionary *)trigger;
@end
