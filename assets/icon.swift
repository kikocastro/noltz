// Draws the app icon: an N whose last stem is the text caret, in the colours of `Palette.dark` in app/theme.blood.
// Run by scripts/icon.sh: `swift icon.swift OUT.iconset`.
import CoreGraphics
import Foundation
import ImageIO

let space = CGColorSpace(name: CGColorSpace.sRGB)!

func rgb(_ hex: UInt32, _ alpha: CGFloat = 1) -> CGColor {
    let part = { (shift: UInt32) in CGFloat((hex >> shift) & 0xFF) / 255 }
    return CGColor(colorSpace: space, components: [part(16), part(8), part(0), alpha])!
}

/// Coordinates are those of a 1024 pt canvas with y going up. Small icons get heavier strokes to stay readable.
func draw(_ pixels: Int) -> CGImage {
    let c = CGContext(data: nil, width: pixels, height: pixels, bitsPerComponent: 8, bytesPerRow: 0, space: space,
                      bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    let k = CGFloat(pixels) / 1024
    c.scaleBy(x: k, y: k)
    let small = pixels <= 32

    // Apple's grid: a tile of 824 with room around it for the shadow.
    let tile = CGPath(roundedRect: CGRect(x: 100, y: 100, width: 824, height: 824), cornerWidth: 186, cornerHeight: 186, transform: nil)
    c.saveGState()
    c.setShadow(offset: CGSize(width: 0, height: -10 * k), blur: 24 * k, color: rgb(0x000000, 0.3))
    c.addPath(tile)
    c.setFillColor(rgb(0x16171B))
    c.fillPath()
    c.restoreGState()

    c.saveGState()
    c.addPath(tile)
    c.clip()
    let fade = CGGradient(colorsSpace: space, colors: [rgb(0x2A2B35), rgb(0x16171B)] as CFArray, locations: [0, 1])!
    c.drawLinearGradient(fade, start: CGPoint(x: 512, y: 924), end: CGPoint(x: 512, y: 100), options: [])
    if !small {
        // A hairline keeps the tile apart from a dark Dock.
        c.addPath(tile)
        c.setStrokeColor(rgb(0x4A4C58))
        c.setLineWidth(6)
        c.strokePath()
    }
    c.restoreGState()

    let w: CGFloat = small ? 112 : 92
    let (left, right, low, high): (CGFloat, CGFloat, CGFloat, CGFloat) = (336, 688, 332, 692)
    c.setLineWidth(w)
    c.setLineCap(.round)
    c.setLineJoin(.round)
    c.setStrokeColor(rgb(0xDEDFE4))
    c.move(to: CGPoint(x: left, y: low))
    c.addLine(to: CGPoint(x: left, y: high))
    c.addLine(to: CGPoint(x: right, y: low))
    c.strokePath()

    // The caret stands taller than the letter, as it does in a line of text.
    c.setStrokeColor(rgb(0x9D8CFF))
    c.move(to: CGPoint(x: right, y: low - 60))
    c.addLine(to: CGPoint(x: right, y: high + 60))
    c.strokePath()
    return c.makeImage()!
}

let out = URL(fileURLWithPath: CommandLine.arguments[1])
for points in [16, 32, 128, 256, 512] {
    for scale in [1, 2] {
        let name = "icon_\(points)x\(points)\(scale == 2 ? "@2x" : "").png"
        let to = CGImageDestinationCreateWithURL(out.appendingPathComponent(name) as CFURL, "public.png" as CFString, 1, nil)!
        CGImageDestinationAddImage(to, draw(points * scale), nil)
        guard CGImageDestinationFinalize(to) else { fatalError("cannot write \(name)") }
    }
}
