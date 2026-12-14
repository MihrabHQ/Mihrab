// MihrabSecureStore — the Keychain behind src/native/SecureStore.ts: the
// saved place, the prayer journal, the fasting log and this device's sync
// identity.
//
// The app's own, in place of react-native-encrypted-storage, which is no
// longer maintained. IT READS AND WRITES THE SAME ITEMS: generic-password
// items found by account (the key) alone, with no service and no access
// group named — exactly the query the library made — so everything a copy
// of the app stored through the library is here as it was, with nothing to
// move. Add no attribute to these queries without a migration: an item
// written without a service is not found by a query that names one, and
// that is an empty journal.
//
// One thing is left out on purpose: the library's `clear`, which deleted
// every Keychain item the app can see, of every class. Nothing called it.

#import <React/RCTBridgeModule.h>
#import <MihrabSpec/MihrabSpec.h>
#import <Security/Security.h>

@interface MihrabSecureStore : NSObject <NativeMihrabSecureStoreSpec>
@end

@implementation MihrabSecureStore

RCT_EXPORT_MODULE(MihrabSecureStore)

+ (BOOL)requiresMainQueueSetup
{
  return NO;
}

static void rejectWith(RCTPromiseRejectBlock reject, NSString *message, OSStatus status)
{
  NSError *error = [NSError errorWithDomain:NSOSStatusErrorDomain code:status userInfo:nil];
  reject([NSString stringWithFormat:@"%d", (int)status], message, error);
}

- (void)setItem:(NSString *)key
          value:(NSString *)value
        resolve:(RCTPromiseResolveBlock)resolve
         reject:(RCTPromiseRejectBlock)reject
{
  NSData *data = [value dataUsingEncoding:NSUTF8StringEncoding];
  if (data == nil) {
    rejectWith(reject, @"The value is not text that can be stored", errSecParam);
    return;
  }
  // UPDATED IN PLACE, AND ADDED ONLY WHEN THERE IS NOTHING TO UPDATE.
  //
  // The library deleted the old item and then added the new one, and so
  // did this: an add that failed after the delete had gone through (the
  // Keychain locked between the two, the disk full) left NOTHING — the
  // journal or this device's sync identity gone, for a write that reported
  // an error (security review, December 2026). An update that fails leaves
  // the old value where it was.
  //
  // The query is the library's own, by account alone, so an item it stored
  // is the item updated; nothing is added to an item's attributes.
  NSDictionary *query = @{
    (__bridge id)kSecClass : (__bridge id)kSecClassGenericPassword,
    (__bridge id)kSecAttrAccount : key,
  };
  NSDictionary *change = @{ (__bridge id)kSecValueData : data };
  OSStatus status = SecItemUpdate((__bridge CFDictionaryRef)query, (__bridge CFDictionaryRef)change);
  if (status == errSecItemNotFound) {
    NSDictionary *item = @{
      (__bridge id)kSecClass : (__bridge id)kSecClassGenericPassword,
      (__bridge id)kSecAttrAccount : key,
      (__bridge id)kSecValueData : data,
    };
    status = SecItemAdd((__bridge CFDictionaryRef)item, NULL);
  }
  if (status == errSecSuccess) {
    resolve(nil);
  } else {
    rejectWith(reject, @"The value could not be saved", status);
  }
}

- (void)getItem:(NSString *)key
        resolve:(RCTPromiseResolveBlock)resolve
         reject:(RCTPromiseRejectBlock)reject
{
  NSDictionary *query = @{
    (__bridge id)kSecClass : (__bridge id)kSecClassGenericPassword,
    (__bridge id)kSecAttrAccount : key,
    (__bridge id)kSecReturnData : (__bridge id)kCFBooleanTrue,
    (__bridge id)kSecMatchLimit : (__bridge id)kSecMatchLimitOne,
  };
  CFTypeRef found = NULL;
  OSStatus status = SecItemCopyMatching((__bridge CFDictionaryRef)query, &found);
  if (status == errSecSuccess) {
    NSData *data = (__bridge_transfer NSData *)found;
    resolve([[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding]);
  } else if (status == errSecItemNotFound) {
    resolve(nil);
  } else {
    // Locked, or refused: an error to the caller, never "nothing stored" —
    // durableWrite tells the two apart before it writes.
    rejectWith(reject, @"The value could not be read", status);
  }
}

- (void)removeItem:(NSString *)key
           resolve:(RCTPromiseResolveBlock)resolve
            reject:(RCTPromiseRejectBlock)reject
{
  NSDictionary *query = @{
    (__bridge id)kSecClass : (__bridge id)kSecClassGenericPassword,
    (__bridge id)kSecAttrAccount : key,
  };
  OSStatus status = SecItemDelete((__bridge CFDictionaryRef)query);
  // The library rejected when there was nothing to remove; the callers
  // caught it. Nothing there is what was asked for.
  if (status == errSecSuccess || status == errSecItemNotFound) {
    resolve(nil);
  } else {
    rejectWith(reject, @"The value could not be removed", status);
  }
}


- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:(const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::NativeMihrabSecureStoreSpecJSI>(params);
}
@end
