// One receiver per workspace store. Finder uses AppKit's openURLs: delegate.
// An invocation of the binary itself can also include a heading. Both paths
// enqueue the same bounded UTF-8 request and never parse commands or URLs.
#import <AppKit/AppKit.h>
#import <objc/runtime.h>
#import <unistd.h>

static NSMutableArray<NSData *> *pending;
static CFMessagePortRef owner;

static BOOL enqueue(NSData *data) {
    if (!data || data.length > 16384 || pending.count >= 128) return NO;
    // An immutable CFMessagePort payload can still borrow the Mach message's
    // storage. Own the bytes before the callback returns to AppKit.
    if (data.length) [pending addObject:[NSData dataWithBytes:data.bytes length:data.length]];
    if (NSApp) {
        [NSApp activateIgnoringOtherApps:YES];
        [NSApp.mainWindow makeKeyAndOrderFront:nil];
        [NSApp postEvent:[NSEvent otherEventWithType:NSEventTypeApplicationDefined location:NSZeroPoint
              modifierFlags:0 timestamp:0 windowNumber:0 context:nil subtype:0 data1:0 data2:0] atStart:NO];
    }
    return YES;
}

static void openURLs(id delegate, SEL cmd, NSApplication *sender, NSArray<NSURL *> *urls) {
    for (NSURL *url in urls) {
        if (!url.isFileURL || (url.host.length && ![url.host isEqual:@"localhost"])) continue;
        NSMutableData *path = [[url.filePathURL.path dataUsingEncoding:NSUTF8StringEncoding] mutableCopy];
        [path appendBytes:"" length:1];
        enqueue(path);
    }
}

static CFDataRef receive(CFMessagePortRef port, SInt32 verb, CFDataRef data, void *ctx) {
    UInt8 ok = verb == 1 && enqueue((__bridge NSData *)data);
    return CFDataCreate(NULL, &ok, 1);
}

// 0 owns the store, 1 forwarded, 2 refused. Never start another writer on timeout.
uint64_t noltz_prepare_open(const unsigned char *dir, size_t count, const unsigned char *bytes,
                            size_t len, uint64_t folder) {
    @autoreleasepool {
        if (len > 16384) return 2;
        NSString *store = [[NSString alloc] initWithBytes:dir length:count encoding:NSUTF8StringEncoding];
        NSData *name = [store.stringByStandardizingPath.stringByResolvingSymlinksInPath dataUsingEncoding:NSUTF8StringEncoding];
        uint64_t key = 14695981039346656037ULL;
        for (size_t i = 0; i < name.length; i++) key = (key ^ ((const uint8_t *)name.bytes)[i]) * 1099511628211ULL;
        NSString *tag = [NSString stringWithFormat:@"dev.noltz.%u.%llx", getuid(), key];
        NSData *packet = [NSData dataWithBytes:bytes length:len];
        owner = CFMessagePortCreateLocal(NULL, (__bridge CFStringRef)tag, receive, NULL, NULL);
        if (!owner) {
            if (folder) return 2;
            CFMessagePortRef peer = CFMessagePortCreateRemote(NULL, (__bridge CFStringRef)tag);
            if (!peer) return 2;
            CFDataRef ack = NULL;
            SInt32 status = CFMessagePortSendRequest(peer, 1, (__bridge CFDataRef)packet, 2, 4,
                                                    kCFRunLoopDefaultMode, &ack);
            BOOL success = status == kCFMessagePortSuccess && ack && CFDataGetLength(ack) == 1 && CFDataGetBytePtr(ack)[0];
            if (ack) CFRelease(ack);
            CFRelease(peer);
            return success ? 1 : 2;
        }
        pending = [NSMutableArray array];
        CFRunLoopSourceRef source = CFMessagePortCreateRunLoopSource(NULL, owner, 0);
        if (!source) return 2;
        CFRunLoopAddSource(CFRunLoopGetMain(), source, kCFRunLoopCommonModes);
        CFRelease(source);
        class_addMethod(NSClassFromString(@"UiAppDelegate"), @selector(application:openURLs:), (IMP)openURLs, "v@:@@");
        return enqueue(packet) ? 0 : 2;
    }
}

uint64_t noltz_take_open(unsigned char *out, size_t cap) {
    NSData *request = pending.firstObject;
    if (!request || cap < request.length) return request.length;
    memcpy(out, request.bytes, request.length);
    [pending removeObjectAtIndex:0];
    return request.length;
}
