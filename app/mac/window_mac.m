// What the toolkit has no call for: the title bar's double-click, the system's light or dark setting,
// Reduce Motion, two fingers moving apart, and loading the system's symbols and the GPU early.
#import <AppKit/AppKit.h>
#import <Metal/Metal.h>

// Does what System Settings says a double-click on a title bar does: zoom, unless told otherwise.
void noltz_titlebar_double_click(void) {
    NSWindow *w = NSApp.keyWindow ?: NSApp.mainWindow;
    if (!w || (w.styleMask & NSWindowStyleMaskFullScreen)) return;
    NSString *does = [NSUserDefaults.standardUserDefaults stringForKey:@"AppleActionOnDoubleClick"];
    if ([does isEqualToString:@"None"]) return;
    if ([does isEqualToString:@"Minimize"]) [w performMiniaturize:nil];
    else [w performZoom:nil];
}

// 1 if the system is dark. Asks the app, not a window: the toolkit fixes each window's appearance.
uint64_t noltz_system_dark(void) {
    NSAppearance *now = NSApplication.sharedApplication.effectiveAppearance;
    NSAppearanceName best = [now bestMatchFromAppearancesWithNames:@[NSAppearanceNameAqua, NSAppearanceNameDarkAqua]];
    return [best isEqualToString:NSAppearanceNameDarkAqua];
}

// 1 if System Settings has Reduce Motion on.
uint64_t noltz_reduce_motion(void) {
    return NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceMotion;
}

// Loads the system's symbols on another thread. The first symbol a process asks for takes about 30 ms,
// whichever it is, and every later one well under 1 ms. This one is not in the interface, so no image is
// shared with the thread that draws.
void noltz_warm_symbols(void) {
    dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), ^{
        @autoreleasepool {
            NSImage *image = [NSImage imageWithSystemSymbolName:@"circle" accessibilityDescription:nil];
            NSRect box = NSMakeRect(0, 0, 16, 16);
            [image CGImageForProposedRect:&box context:nil hints:nil];
        }
    });
}

// Wakes the GPU on another thread. The first use of it in a process takes several ms, wherever it is, and AppKit
// and the toolkit both wait for it while the window opens. Nothing made here is shared with them.
void noltz_warm_gpu(void) {
    dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), ^{
        @autoreleasepool {
            NSArray<id<MTLDevice>> *all = MTLCopyAllDevices();
            // With more than one, macOS picks when the window opens, and waking the wrong one is a waste.
            if (all.count != 1) return;
            id<MTLCommandBuffer> work = [[all[0] newCommandQueue] commandBuffer];
            id<MTLBuffer> bytes = [all[0] newBufferWithLength:4096 options:MTLResourceStorageModeShared];
            if (!work || !bytes) return;
            id<MTLBlitCommandEncoder> fill = [work blitCommandEncoder];
            [fill fillBuffer:bytes range:NSMakeRange(0, 4096) value:0];
            [fill endEncoding];
            [work commit];
        }
    });
}

// The toolkit's Window menu has "Close Window" on ⇧⌘W, and AppKit adds "Close All" on ⌥⌘W. A menu wins over the
// app, so both closed the window where Noltz has "Close all tabs" and "Close other tabs". The items stay, without keys.
void noltz_free_close_keys(void) {
    for (NSMenuItem *top in NSApp.mainMenu.itemArray) {
        for (NSMenuItem *item in top.submenu.itemArray) {
            NSString *key = item.keyEquivalent;
            if (![key.lowercaseString isEqualToString:@"w"]) continue;
            NSEventModifierFlags more = item.keyEquivalentModifierMask & (NSEventModifierFlagShift | NSEventModifierFlagOption);
            if (more || [key isEqualToString:@"W"]) item.keyEquivalent = @"";
        }
    }
}

static double g_pinch;

// How much larger two fingers on the trackpad made things since the last call: 0.1 is a tenth. 0 for not.
float noltz_take_pinch(void) {
    static id monitor;
    if (!monitor) monitor = [NSEvent addLocalMonitorForEventsMatchingMask:NSEventMaskMagnify handler:^NSEvent *(NSEvent *e) {
        g_pinch = (1 + g_pinch) * (1 + e.magnification) - 1;
        // Ends the main loop's wait for an event.
        [NSApp postEvent:[NSEvent otherEventWithType:NSEventTypeApplicationDefined location:NSZeroPoint modifierFlags:0
                                           timestamp:0 windowNumber:0 context:nil subtype:0 data1:0 data2:0] atStart:NO];
        return e;
    }];
    double by = g_pinch;
    g_pinch = 0;
    return by;
}
