// Exercise the same native entry points as a packaged app without opening a desktop window.
#import "app/mac/open_mac.m"

@interface UiAppDelegate : NSObject<NSApplicationDelegate>
@end
@implementation UiAppDelegate
@end

int main(int argc, char **argv) {
    @autoreleasepool {
        if (argc != 3) return 1;
        const unsigned char *dir = (void *)argv[1];
        NSString *file = [NSString stringWithUTF8String:argv[2]];
        NSMutableData *payload = [[file dataUsingEncoding:NSUTF8StringEncoding] mutableCopy];
        [payload appendBytes:"\0Watering" length:9];
        if (noltz_prepare_open(dir, strlen(argv[1]), payload.bytes, payload.length, 0) != 0) return 2;
        uint8_t bytes[16384];
        if (noltz_take_open(NULL, 0) != payload.length ||
            noltz_take_open(bytes, sizeof(bytes)) != payload.length ||
            memcmp(payload.bytes, bytes, payload.length)) return 3;
        id<NSApplicationDelegate> app = [[UiAppDelegate alloc] init];
        [app application:NSApp openURLs:@[[NSURL URLWithString:@"https://example.invalid/Skip.md"],
                                       [NSURL fileURLWithPath:file]]];
        if (noltz_take_open(bytes, sizeof(bytes)) != strlen(argv[2]) + 1 ||
            strcmp((void *)bytes, argv[2]) || noltz_take_open(NULL, 0)) return 4;
        // The message port lends the handler its bytes only during the call.
        uint8_t borrowed[] = { 'a', 0, 'b' };
        CFDataRef msg = CFDataCreateWithBytesNoCopy(NULL, borrowed, sizeof(borrowed), kCFAllocatorNull);
        CFDataRef ack = receive(NULL, 1, msg, NULL);
        CFRelease(msg);
        CFRelease(ack);
        borrowed[0] = 'x';
        if (noltz_take_open(bytes, sizeof(bytes)) != sizeof(borrowed) || memcmp(bytes, "a\0b", 3)) return 5;
        puts("ready");
        fflush(stdout);
        for (int i = 0; i < 50; i++) {
            CFRunLoopRunInMode(kCFRunLoopDefaultMode, 0.2, YES);
            if (pending.count < 3) continue;
            if (noltz_take_open(bytes, sizeof(bytes)) != payload.length ||
                memcmp(payload.bytes, bytes, payload.length)) return 6;
            const char prefix[] = "noltz-review-v1\0diff";
            const char option[] = "\0--history";
            NSMutableData *review = [NSMutableData dataWithBytes:prefix length:sizeof(prefix)];
            [review appendData:[file dataUsingEncoding:NSUTF8StringEncoding]];
            [review appendBytes:option length:sizeof(option) - 1];
            if (noltz_take_open(bytes, sizeof(bytes)) != review.length ||
                memcmp(review.bytes, bytes, review.length)) return 7;
            NSString *folder = file.stringByDeletingLastPathComponent;
            NSArray *parts = @[@"noltz-layout-v1", @"layout", @"--folder", folder, @"--left", file,
                               @"--right", [folder stringByAppendingPathComponent:@"Right.md"],
                               @"--tab", [folder stringByAppendingPathComponent:@"Behind.md"]];
            NSData *layout = [[parts componentsJoinedByString:@"\0"] dataUsingEncoding:NSUTF8StringEncoding];
            if (noltz_take_open(bytes, sizeof(bytes)) != layout.length ||
                memcmp(layout.bytes, bytes, layout.length)) return 9;
            return 0;
        }
        return 8;
    }
}
