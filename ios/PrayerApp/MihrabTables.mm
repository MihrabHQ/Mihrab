#import <Foundation/Foundation.h>
#import <React/RCTBridgeModule.h>
#import <MihrabSpec/MihrabSpec.h>

/** A table's file from the app's resources, as text; src/native/Tables.ts. */
@interface MihrabTables : NSObject <NativeMihrabTablesSpec>
@end

@implementation MihrabTables

RCT_EXPORT_MODULE();

- (NSString *)read:(NSString *)name
{
  NSString *path = [[NSBundle mainBundle] pathForResource:name ofType:@"json"];
  return path == nil ? nil : [NSString stringWithContentsOfFile:path encoding:NSUTF8StringEncoding error:nil];
}

+ (BOOL)requiresMainQueueSetup
{
  return NO;
}

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:(const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::NativeMihrabTablesSpecJSI>(params);
}

@end
