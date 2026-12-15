// A card video, made on this device (docs/daily-cards-plan.md §8).
//
// The same contract as Android's MihrabCardVideoModule.kt (see there for
// what it is given and why it draws nothing itself): the background under
// a slow drift, the text layers at their times, and the ayah recordings
// one after another. `src/daily/video/job.ts` is the job.
//
// WHY AVASSETWRITER AND CORE GRAPHICS. Each frame is drawn into a pixel
// buffer — the background under an affine transform, then the layers —
// and handed to the system's H.264 encoder. AVFoundation's Core Animation
// tool would do the layering, but it needs a real video track underneath
// and works only in an export session; a still card has no video track.
// (§12.10 step 1a.)
//
// THE AUDIO. The recordings are joined end to end in an
// AVMutableComposition, read back as PCM through an audio mix output, and
// written as AAC at 44.1 kHz stereo (the recordings are often 22.05 kHz;
// the shared file is what the apps it goes to expect).
//
// One export at a time, on a queue of its own; the writer pulls video and
// audio on two more, and interleaves them itself.

#import <AVFoundation/AVFoundation.h>
#import <CoreGraphics/CoreGraphics.h>
#import <ImageIO/ImageIO.h>
#import <UIKit/UIKit.h>

#import "MihrabTurbo.h"

@interface MihrabCardVideo : NSObject <NativeMihrabCardVideoSpec>
@end

/// One picture of a layer: where and when it shows.
@interface MCVPicture : NSObject
@property (nonatomic, copy) NSString *path;
@property (nonatomic) double startMs;
@property (nonatomic) double endMs;
@property (nonatomic) double x;
@property (nonatomic) double y;
@property (nonatomic) double fadeInMs;
@property (nonatomic) double fadeOutMs;
@end
@implementation MCVPicture
@end

static NSString *MCVPlain(NSString *path)
{
  return [path hasPrefix:@"file://"] ? ([[NSURL URLWithString:path] path] ?: [path substringFromIndex:7]) : path;
}

static CGImageRef MCVLoad(NSString *path)
{
  NSURL *url = [NSURL fileURLWithPath:MCVPlain(path)];
  CGImageSourceRef src = CGImageSourceCreateWithURL((__bridge CFURLRef)url, NULL);
  if (!src) return NULL;
  CGImageRef img = CGImageSourceCreateImageAtIndex(src, 0, NULL);
  CFRelease(src);
  return img;
}

@implementation MihrabCardVideo {
  dispatch_queue_t _queue;
  BOOL _running;
  volatile BOOL _cancelled;
  volatile double _progress;
  AVAssetWriter *_writer;
  RCTPromiseRejectBlock _reject;
}

RCT_EXPORT_MODULE(MihrabCardVideo)

+ (BOOL)requiresMainQueueSetup
{
  return NO;
}

- (instancetype)init
{
  if ((self = [super init])) {
    _queue = dispatch_queue_create("com.mihrab.cardvideo", DISPATCH_QUEUE_SERIAL);
    _progress = -1;
  }
  return self;
}

- (void)make:(NSString *)job resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(_queue, ^{
    if (self->_running) {
      reject(@"E_BUSY", @"a card video is already being made", nil);
      return;
    }
    NSError *err = nil;
    NSDictionary *j = [NSJSONSerialization JSONObjectWithData:[job dataUsingEncoding:NSUTF8StringEncoding] options:0 error:&err];
    if (![j isKindOfClass:[NSDictionary class]]) {
      reject(@"E_JOB", err.localizedDescription ?: @"the job is not JSON", err);
      return;
    }
    self->_running = YES;
    self->_cancelled = NO;
    self->_progress = 0;
    self->_reject = reject;
    @try {
      [self run:j resolve:resolve reject:reject];
    } @catch (NSException *e) {
      self->_running = NO;
      self->_progress = -1;
      reject(@"E_EXPORT", e.reason ?: e.name, nil);
    }
  });
}

- (void)progress:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  resolve(@(_running ? _progress : -1));
}

- (void)cancel
{
  _cancelled = YES;
}

/// Each file's length in ms, or -1 (JavaScript cannot read an MP3's length; the timeline needs it).
- (void)durations:(NSString *)pathsJson resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), ^{
    NSArray *paths = [NSJSONSerialization JSONObjectWithData:[pathsJson dataUsingEncoding:NSUTF8StringEncoding] options:0 error:nil];
    if (![paths isKindOfClass:[NSArray class]]) paths = @[];
    NSMutableArray *out = [NSMutableArray arrayWithCapacity:paths.count];
    for (NSString *p in paths) {
      AVURLAsset *asset = [AVURLAsset URLAssetWithURL:[NSURL fileURLWithPath:MCVPlain(p)] options:@{AVURLAssetPreferPreciseDurationAndTimingKey : @YES}];
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wdeprecated-declarations"
      CMTime d = asset.duration;
#pragma clang diagnostic pop
      [out addObject:@(CMTIME_IS_NUMERIC(d) && CMTimeGetSeconds(d) > 0 ? round(CMTimeGetSeconds(d) * 1000.0) : -1)];
    }
    resolve(out);
  });
}

- (void)run:(NSDictionary *)j resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  const NSInteger W = [j[@"width"] integerValue];
  const NSInteger H = [j[@"height"] integerValue];
  const double fps = j[@"fps"] ? [j[@"fps"] doubleValue] : 30;
  const double durationMs = [j[@"durationMs"] doubleValue];
  const NSInteger frames = MAX(1, (NSInteger)llround(durationMs / 1000.0 * fps));
  NSDictionary *bg = j[@"background"];
  NSDictionary *from = bg[@"from"];
  NSDictionary *to = bg[@"to"];

  NSMutableArray<NSArray<MCVPicture *> *> *layers = [NSMutableArray array];
  for (NSArray *layer in (NSArray *)(j[@"layers"] ?: @[])) {
    NSMutableArray *pics = [NSMutableArray array];
    for (NSDictionary *p in layer) {
      MCVPicture *pic = [MCVPicture new];
      pic.path = p[@"path"];
      pic.startMs = [p[@"startMs"] doubleValue];
      pic.endMs = [p[@"endMs"] doubleValue];
      pic.x = [p[@"x"] doubleValue];
      pic.y = [p[@"y"] doubleValue];
      pic.fadeInMs = [p[@"fadeInMs"] doubleValue];
      pic.fadeOutMs = [p[@"fadeOutMs"] doubleValue];
      [pics addObject:pic];
    }
    [layers addObject:pics];
  }

  CGImageRef background = MCVLoad(bg[@"path"]);
  if (!background) {
    _running = NO;
    reject(@"E_JOB", @"the background could not be read", nil);
    return;
  }

  NSString *caches = NSSearchPathForDirectoriesInDomains(NSCachesDirectory, NSUserDomainMask, YES).firstObject;
  NSString *dir = [caches stringByAppendingPathComponent:@"card-video"];
  [[NSFileManager defaultManager] createDirectoryAtPath:dir withIntermediateDirectories:YES attributes:nil error:nil];
  NSCharacterSet *bad = [[NSCharacterSet characterSetWithCharactersInString:@"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789._-"] invertedSet];
  NSString *name = [[(NSString *)(j[@"name"] ?: @"card.mp4") componentsSeparatedByCharactersInSet:bad] componentsJoinedByString:@""];
  if (![name hasSuffix:@".mp4"]) name = [name stringByAppendingString:@".mp4"];
  NSString *outPath = [dir stringByAppendingPathComponent:name];
  [[NSFileManager defaultManager] removeItemAtPath:outPath error:nil];

  NSError *err = nil;
  AVAssetWriter *writer = [AVAssetWriter assetWriterWithURL:[NSURL fileURLWithPath:outPath] fileType:AVFileTypeMPEG4 error:&err];
  if (!writer) {
    CGImageRelease(background);
    _running = NO;
    reject(@"E_EXPORT", err.localizedDescription, err);
    return;
  }
  _writer = writer;

  AVAssetWriterInput *videoIn = [AVAssetWriterInput assetWriterInputWithMediaType:AVMediaTypeVideo outputSettings:@{
    AVVideoCodecKey : AVVideoCodecTypeH264,
    AVVideoWidthKey : @(W),
    AVVideoHeightKey : @(H),
    AVVideoCompressionPropertiesKey : @{
      // Mostly still pictures: 4 Mbps, the same as Android's VIDEO_BITRATE.
      AVVideoAverageBitRateKey : @(4000000),
      AVVideoProfileLevelKey : AVVideoProfileLevelH264HighAutoLevel,
      AVVideoExpectedSourceFrameRateKey : @(fps),
    },
  }];
  videoIn.expectsMediaDataInRealTime = NO;
  AVAssetWriterInputPixelBufferAdaptor *adaptor = [AVAssetWriterInputPixelBufferAdaptor
      assetWriterInputPixelBufferAdaptorWithAssetWriterInput:videoIn
                                 sourcePixelBufferAttributes:@{
                                   (id)kCVPixelBufferPixelFormatTypeKey : @(kCVPixelFormatType_32BGRA),
                                   (id)kCVPixelBufferWidthKey : @(W),
                                   (id)kCVPixelBufferHeightKey : @(H),
                                   (id)kCVPixelBufferCGBitmapContextCompatibilityKey : @YES,
                                 }];
  [writer addInput:videoIn];

  // The recordings, end to end, read back as PCM.
  AVAssetReader *reader = nil;
  AVAssetReaderAudioMixOutput *audioOut = nil;
  AVAssetWriterInput *audioIn = nil;
  NSArray *audio = j[@"audio"] ?: @[];
  if (audio.count > 0) {
    AVMutableComposition *comp = [AVMutableComposition composition];
    AVMutableCompositionTrack *track = [comp addMutableTrackWithMediaType:AVMediaTypeAudio preferredTrackID:kCMPersistentTrackID_Invalid];
    // The opening breath (§8.1): the recitation starts after a silence.
    CMTime cursor = CMTimeMakeWithSeconds([j[@"audioStartMs"] doubleValue] / 1000.0, 600);
    if (CMTimeGetSeconds(cursor) > 0) [track insertEmptyTimeRange:CMTimeRangeMake(kCMTimeZero, cursor)];
    for (NSString *p in audio) {
      AVURLAsset *asset = [AVURLAsset URLAssetWithURL:[NSURL fileURLWithPath:MCVPlain(p)] options:@{AVURLAssetPreferPreciseDurationAndTimingKey : @YES}];
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wdeprecated-declarations"
      AVAssetTrack *t = [asset tracksWithMediaType:AVMediaTypeAudio].firstObject;
      CMTime d = asset.duration;
#pragma clang diagnostic pop
      if (!t) continue;
      [track insertTimeRange:CMTimeRangeMake(kCMTimeZero, d) ofTrack:t atTime:cursor error:nil];
      cursor = CMTimeAdd(cursor, d);
    }
    reader = [AVAssetReader assetReaderWithAsset:comp error:&err];
    if (reader) {
      reader.timeRange = CMTimeRangeMake(kCMTimeZero, CMTimeMinimum(cursor, CMTimeMakeWithSeconds(durationMs / 1000.0, 600)));
      audioOut = [AVAssetReaderAudioMixOutput assetReaderAudioMixOutputWithAudioTracks:@[ track ] audioSettings:@{
        AVFormatIDKey : @(kAudioFormatLinearPCM),
        AVSampleRateKey : @44100,
        AVNumberOfChannelsKey : @2,
        AVLinearPCMBitDepthKey : @16,
        AVLinearPCMIsFloatKey : @NO,
        AVLinearPCMIsBigEndianKey : @NO,
        AVLinearPCMIsNonInterleaved : @NO,
      }];
      if ([reader canAddOutput:audioOut]) [reader addOutput:audioOut];
      AudioChannelLayout layout = {};
      layout.mChannelLayoutTag = kAudioChannelLayoutTag_Stereo;
      audioIn = [AVAssetWriterInput assetWriterInputWithMediaType:AVMediaTypeAudio outputSettings:@{
        AVFormatIDKey : @(kAudioFormatMPEG4AAC),
        AVSampleRateKey : @44100,
        AVNumberOfChannelsKey : @2,
        AVEncoderBitRateKey : @128000,
        AVChannelLayoutKey : [NSData dataWithBytes:&layout length:sizeof(layout)],
      }];
      audioIn.expectsMediaDataInRealTime = NO;
      [writer addInput:audioIn];
    }
  }

  const CFTimeInterval began = CACurrentMediaTime();
  if (![writer startWriting]) {
    CGImageRelease(background);
    _running = NO;
    reject(@"E_EXPORT", writer.error.localizedDescription ?: @"the writer did not start", writer.error);
    return;
  }
  [writer startSessionAtSourceTime:kCMTimeZero];
  if (reader) [reader startReading];

  dispatch_group_t group = dispatch_group_create();
  CGColorSpaceRef rgb = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
  const double bgW = CGImageGetWidth(background);
  const double bgH = CGImageGetHeight(background);
  // The background covers the frame (cropped to it), then drifts.
  const double cover = MAX(W / bgW, H / bgH);
  NSMutableDictionary<NSString *, id> *decoded = [NSMutableDictionary dictionary];
  __block NSInteger frame = 0;

  dispatch_group_enter(group);
  dispatch_queue_t vq = dispatch_queue_create("com.mihrab.cardvideo.video", DISPATCH_QUEUE_SERIAL);
  [videoIn requestMediaDataWhenReadyOnQueue:vq usingBlock:^{
    while (videoIn.readyForMoreMediaData) {
      if (self->_cancelled || frame >= frames) {
        [videoIn markAsFinished];
        dispatch_group_leave(group);
        return;
      }
      const double tMs = frame * 1000.0 / fps;
      const double p = MIN(1.0, MAX(0.0, tMs / durationMs));
      const double e = 0.5 - 0.5 * cos(M_PI * p);
      const double s = [from[@"scale"] doubleValue] + ([to[@"scale"] doubleValue] - [from[@"scale"] doubleValue]) * e;
      const double dx = [from[@"x"] doubleValue] + ([to[@"x"] doubleValue] - [from[@"x"] doubleValue]) * e;
      const double dy = [from[@"y"] doubleValue] + ([to[@"y"] doubleValue] - [from[@"y"] doubleValue]) * e;

      CVPixelBufferRef buf = NULL;
      CVPixelBufferPoolCreatePixelBuffer(NULL, adaptor.pixelBufferPool, &buf);
      if (!buf) {
        [videoIn markAsFinished];
        dispatch_group_leave(group);
        return;
      }
      CVPixelBufferLockBaseAddress(buf, 0);
      CGContextRef ctx = CGBitmapContextCreate(CVPixelBufferGetBaseAddress(buf), W, H, 8, CVPixelBufferGetBytesPerRow(buf), rgb,
                                               kCGImageAlphaPremultipliedFirst | kCGBitmapByteOrder32Little);
      CGContextSetInterpolationQuality(ctx, kCGInterpolationHigh);
      CGContextSetRGBFillColor(ctx, 0, 0, 0, 1);
      CGContextFillRect(ctx, CGRectMake(0, 0, W, H));
      // Core Graphics has y up: a drift downwards (y > 0) is a move by −y.
      CGContextSaveGState(ctx);
      CGContextTranslateCTM(ctx, W / 2.0 + dx * W, H / 2.0 - dy * H);
      CGContextScaleCTM(ctx, s, s);
      const double dw = bgW * cover, dh = bgH * cover;
      CGContextDrawImage(ctx, CGRectMake(-dw / 2, -dh / 2, dw, dh), background);
      CGContextRestoreGState(ctx);

      NSMutableSet<NSString *> *showing = [NSMutableSet set];
      for (NSArray<MCVPicture *> *layer in layers) {
        for (MCVPicture *pic in layer) {
          if (tMs < pic.startMs || tMs >= pic.endMs) continue;
          [showing addObject:pic.path];
          id held = decoded[pic.path];
          if (!held) {
            CGImageRef img = MCVLoad(pic.path);
            if (img) {
              held = (__bridge_transfer id)img;
              decoded[pic.path] = held;
            }
          }
          if (held) {
            CGImageRef img = (__bridge CGImageRef)held;
            const double iw = CGImageGetWidth(img), ih = CGImageGetHeight(img);
            // The cross-fade between screens (§8.1): ramp over the picture's own fades.
            double alpha = 1;
            if (pic.fadeInMs > 0 && tMs < pic.startMs + pic.fadeInMs) alpha = MIN(alpha, (tMs - pic.startMs) / pic.fadeInMs);
            if (pic.fadeOutMs > 0 && tMs > pic.endMs - pic.fadeOutMs) alpha = MIN(alpha, (pic.endMs - tMs) / pic.fadeOutMs);
            CGContextSaveGState(ctx);
            CGContextSetAlpha(ctx, MAX(0, MIN(1, alpha)));
            CGContextDrawImage(ctx, CGRectMake(pic.x, H - pic.y - ih, iw, ih), img);
            CGContextRestoreGState(ctx);
          }
          break; // a layer shows one picture at a time
        }
      }
      // Only what is on show is kept: a long passage's screens are not all held at once.
      for (NSString *k in decoded.allKeys) {
        if (![showing containsObject:k]) [decoded removeObjectForKey:k];
      }
      CGContextRelease(ctx);
      CVPixelBufferUnlockBaseAddress(buf, 0);
      [adaptor appendPixelBuffer:buf withPresentationTime:CMTimeMake(frame * 600 / (int64_t)llround(fps), 600)];
      CVPixelBufferRelease(buf);
      frame++;
      self->_progress = 100.0 * frame / frames;
    }
  }];

  if (audioIn && audioOut) {
    dispatch_group_enter(group);
    dispatch_queue_t aq = dispatch_queue_create("com.mihrab.cardvideo.audio", DISPATCH_QUEUE_SERIAL);
    [audioIn requestMediaDataWhenReadyOnQueue:aq usingBlock:^{
      while (audioIn.readyForMoreMediaData) {
        CMSampleBufferRef sb = self->_cancelled ? NULL : [audioOut copyNextSampleBuffer];
        if (!sb) {
          [audioIn markAsFinished];
          dispatch_group_leave(group);
          return;
        }
        [audioIn appendSampleBuffer:sb];
        CFRelease(sb);
      }
    }];
  }

  dispatch_group_notify(group, _queue, ^{
    CGColorSpaceRelease(rgb);
    CGImageRelease(background);
    [decoded removeAllObjects];
    if (self->_cancelled) {
      [writer cancelWriting];
      [reader cancelReading];
      self->_running = NO;
      self->_progress = -1;
      reject(@"E_CANCELLED", @"cancelled", nil);
      return;
    }
    [writer endSessionAtSourceTime:CMTimeMakeWithSeconds(durationMs / 1000.0, 600)];
    [writer finishWritingWithCompletionHandler:^{
      dispatch_async(self->_queue, ^{
        self->_running = NO;
        self->_progress = -1;
        if (writer.status != AVAssetWriterStatusCompleted) {
          reject(@"E_EXPORT", writer.error.localizedDescription ?: @"the video was not finished", writer.error);
          return;
        }
        NSDictionary *a = [[NSFileManager defaultManager] attributesOfItemAtPath:outPath error:nil];
        resolve(@{
          @"path" : outPath,
          @"durationMs" : @(durationMs),
          @"elapsedMs" : @((CACurrentMediaTime() - began) * 1000.0),
          @"bytes" : @([a fileSize]),
        });
      });
    }];
  });
}

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:(const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::NativeMihrabCardVideoSpecJSI>(params);
}

@end
