// The recitation module's TurboModule face (src/native/specs/NativeMihrabRecite.ts).
// The Swift class answers with its own labels (resolver:rejecter:); this passes on.

#import "MihrabTurbo.h"

#include <algorithm>
#include <memory>
#include <vector>

#if __has_include(<onnxruntime/onnxruntime_cxx_api.h>)
#include <onnxruntime/onnxruntime_cxx_api.h>

/**
 The recitation model over ONNX Runtime's C++ API (the runtime from
 ios/MihrabOnnxRuntime.podspec): what the onnxruntime-objc pod used to wrap.
 MihrabRecite.swift finds it by name and speaks to it through `ReciteScorer`.
 Inputs `x` [1, T, 80] and `x_lens` [1]; outputs `log_probs` [1, T', vocab]
 and `log_probs_len` [1]. Nothing is logged but ONNX Runtime's warnings.
 */
@interface ReciteOrt : NSObject <ReciteScorer>
@end

@implementation ReciteOrt {
  std::unique_ptr<Ort::Env> _env;
  std::unique_ptr<Ort::Session> _session;
}

static NSError *ReciteOrtError(const char *what)
{
  return [NSError errorWithDomain:@"MihrabRecite" code:1 userInfo:@{NSLocalizedDescriptionKey : @(what)}];
}

- (BOOL)loadModel:(NSString *)path error:(NSError **)error
{
  try {
    auto env = std::make_unique<Ort::Env>(ORT_LOGGING_LEVEL_WARNING, "mihrab-recite");
    Ort::SessionOptions opts;
    opts.SetIntraOpNumThreads(2);
    _session = std::make_unique<Ort::Session>(*env, path.UTF8String, opts);
    _env = std::move(env);
    return YES;
  } catch (const std::exception &e) {
    if (error) *error = ReciteOrtError(e.what());
    return NO;
  }
}

- (nullable NSData *)run:(NSData *)feats frames:(NSInteger)frames bins:(NSInteger)bins vocab:(NSInteger)vocab error:(NSError **)error
{
  if (!_session) {
    if (error) *error = ReciteOrtError("not loaded");
    return nil;
  }
  try {
    Ort::MemoryInfo mem = Ort::MemoryInfo::CreateCpu(OrtArenaAllocator, OrtMemTypeDefault);
    const int64_t xShape[3] = {1, (int64_t)frames, (int64_t)bins};
    int64_t len = frames;
    const int64_t lenShape[1] = {1};
    std::vector<Ort::Value> inputs;
    inputs.push_back(Ort::Value::CreateTensor<float>(
        mem, const_cast<float *>(static_cast<const float *>(feats.bytes)), (size_t)(frames * bins), xShape, 3));
    inputs.push_back(Ort::Value::CreateTensor<int64_t>(mem, &len, 1, lenShape, 1));
    const char *inNames[] = {"x", "x_lens"};
    const char *outNames[] = {"log_probs", "log_probs_len"};
    auto outs = _session->Run(Ort::RunOptions{nullptr}, inNames, inputs.data(), 2, outNames, 2);
    const float *lp = outs[0].GetTensorData<float>();
    const size_t count = outs[0].GetTensorTypeAndShapeInfo().GetElementCount();
    const int64_t t = outs[1].GetTensorData<int64_t>()[0];
    const size_t keep = std::min((size_t)std::max<int64_t>(t, 0), count / (size_t)vocab) * (size_t)vocab;
    return [NSData dataWithBytes:lp length:keep * sizeof(float)];
  } catch (const std::exception &e) {
    if (error) *error = ReciteOrtError(e.what());
    return nil;
  }
}

@end
#endif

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
