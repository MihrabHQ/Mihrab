// The recitation module's TurboModule face (src/native/specs/NativeMihrabRecite.ts).
// The Swift class answers with its own labels (resolver:rejecter:); this passes on.

#import "MihrabTurbo.h"

@interface MihrabRecite (Turbo) <NativeMihrabReciteSpec>
@end

@implementation MihrabRecite (Turbo)

RCT_EXPORT_MODULE(MihrabRecite)

- (void)permission:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [self permission:resolve rejecter:reject];
}

- (void)requestPermission:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [self requestPermission:resolve rejecter:reject];
}

- (void)load:(NSString *)dir resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [self load:dir resolver:resolve rejecter:reject];
}

- (void)benchmark:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [self benchmark:resolve rejecter:reject];
}

- (void)start:(double)hopMs perPause:(BOOL)perPause resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [self start:hopMs perPause:perPause resolver:resolve rejecter:reject];
}

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:(const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::NativeMihrabReciteSpecJSI>(params);
}

@end
