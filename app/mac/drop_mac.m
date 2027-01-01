// Image files dropped on the window. The toolkit has a name for this (`CAP_FILE_DROP`) but no code yet.
// AppKit asks the window's delegate about drags that no view takes, so the toolkit's delegate learns to
// answer here. Everything runs on the main thread, as the main loop does.
#import <AppKit/AppKit.h>
#import <objc/runtime.h>

static NSPoint g_at;
// The paths of the last drop, with a zero byte between them, until the main loop takes them.
static NSData *g_paths;

static NSArray<NSURL *> *files_in(id<NSDraggingInfo> info) {
    return [info.draggingPasteboard readObjectsForClasses:@[[NSURL class]]
                                                 options:@{NSPasteboardURLReadingFileURLsOnlyKey: @YES}] ?: @[];
}

// The plus sign beside the pointer. A drag that only allows moving is refused: the file stays where it is.
static NSDragOperation drop_over(id self, SEL cmd, id<NSDraggingInfo> info) {
    return (info.draggingSourceOperationMask & NSDragOperationCopy) && files_in(info).count > 0
        ? NSDragOperationCopy : NSDragOperationNone;
}

static BOOL drop_done(id self, SEL cmd, id<NSDraggingInfo> info) {
    NSMutableData *paths = [NSMutableData data];
    for (NSURL *url in files_in(info)) {
        const char *path = url.filePathURL.path.UTF8String;
        if (!path) continue;
        if (paths.length > 0) [paths appendBytes:"" length:1];
        [paths appendBytes:path length:strlen(path)];
    }
    NSView *page = info.draggingDestinationWindow.contentView;
    if (paths.length == 0 || !page) return NO;
    NSPoint at = [page convertPoint:info.draggingLocation fromView:nil];
    g_at = page.isFlipped ? at : NSMakePoint(at.x, page.bounds.size.height - at.y);
    g_paths = paths;
    // Ends the main loop's wait for an event.
    [NSApp postEvent:[NSEvent otherEventWithType:NSEventTypeApplicationDefined location:NSZeroPoint modifierFlags:0
                                       timestamp:0 windowNumber:0 context:nil subtype:0 data1:0 data2:0] atStart:NO];
    return YES;
}

// Lets the app's windows take files. Costs nothing once they do.
void noltz_accept_drops(void) {
    static __weak NSWindow *ready;
    NSWindow *w = NSApp.mainWindow;
    if (!w || w == ready || !w.delegate) return;
    ready = w;
    id<NSWindowDelegate> to = w.delegate;
    Class c = object_getClass(to);
    class_addMethod(c, @selector(draggingEntered:), (IMP)drop_over, "Q@:@");
    class_addMethod(c, @selector(draggingUpdated:), (IMP)drop_over, "Q@:@");
    class_addMethod(c, @selector(performDragOperation:), (IMP)drop_done, "B@:@");
    // The window may remember what its delegate could do before.
    w.delegate = nil;
    w.delegate = to;
    [w registerForDraggedTypes:@[NSPasteboardTypeFileURL]];
}

float noltz_drop_x(void) { return g_at.x; }
float noltz_drop_y(void) { return g_at.y; }

// Copies the paths of the last drop to `out` and forgets them. If they don't fit, only says how long they are.
uint64_t noltz_drop_take(unsigned char *out, uint64_t cap) {
    uint64_t n = g_paths.length;
    if (n == 0 || n > cap) return n;
    memcpy(out, g_paths.bytes, n);
    g_paths = nil;
    return n;
}
