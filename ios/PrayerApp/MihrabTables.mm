#import <Foundation/Foundation.h>
#import <React/RCTBridgeModule.h>
#import <MihrabSpec/MihrabSpec.h>

/** A table's file from the app's resources (scripts/native-tables.sh), as text; src/native/Tables.ts. */
@interface MihrabTables : NSObject <NativeMihrabTablesSpec>
@end

@implementation MihrabTables

RCT_EXPORT_MODULE();

- (NSString *)read:(NSString *)name
{
  NSString *path = [[NSBundle mainBundle] pathForResource:name ofType:@"lzfse" inDirectory:@"tables"];
  NSData *file = path == nil ? nil : [NSData dataWithContentsOfFile:path];
  NSData *text = [file decompressedDataUsingAlgorithm:NSDataCompressionAlgorithmLZFSE error:nil];
  return text == nil ? nil : [[NSString alloc] initWithData:text encoding:NSUTF8StringEncoding];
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
