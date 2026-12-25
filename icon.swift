import AppKit

let r = CommandLine.arguments[1]
for s in [16, 32, 128, 256, 512] {
  for factor in [1, 2] {
    let n = s * factor
    let f = CGFloat(n) / 1024
    let b = NSBitmapImageRep(
      bitmapDataPlanes: nil, pixelsWide: n, pixelsHigh: n, bitsPerSample: 8, samplesPerPixel: 4,
      hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: b)
    let ctx = NSGraphicsContext.current!.cgContext
    ctx.scaleBy(x: f, y: f)
    let base = NSBezierPath(
      roundedRect: NSRect(x: 90, y: 90, width: 844, height: 844), xRadius: 194, yRadius: 194)
    NSGradient(
      starting: NSColor(calibratedRed: 0.59, green: 0.47, blue: 1, alpha: 1),
      ending: NSColor(calibratedRed: 0.31, green: 0.17, blue: 0.79, alpha: 1))!.draw(
        in: base, angle: -70)
    ctx.translateBy(x: 512, y: 512)
    ctx.rotate(by: 0.30)
    NSColor.white.setFill()
    NSBezierPath(
      roundedRect: NSRect(x: -315, y: -208, width: 630, height: 416), xRadius: 58, yRadius: 58
    ).fill()
    let purple = NSColor(calibratedRed: 0.40, green: 0.26, blue: 0.86, alpha: 1)
    purple.setStroke()
    purple.setFill()
    for x in [-315, 315] {
      NSBezierPath(ovalIn: NSRect(x: x - 52, y: -52, width: 104, height: 104)).fill()
    }
    for y in [-198, -106, -14, 78, 170] {
      NSBezierPath(
        roundedRect: NSRect(x: 133, y: y, width: 26, height: 39), xRadius: 13, yRadius: 13
      ).fill()
    }
    let p = NSBezierPath()
    p.move(to: NSPoint(x: -165, y: -94))
    p.line(to: NSPoint(x: 25, y: 94))
    p.lineWidth = 43
    p.lineCapStyle = .round
    p.stroke()
    for (x, y) in [(-160, 91), (20, -91)] {
      let circle = NSBezierPath(ovalIn: NSRect(x: x - 34, y: y - 34, width: 68, height: 68))
      circle.lineWidth = 30
      circle.stroke()
    }
    let filename = r + "/icon_\(s)x\(s)" + (factor == 2 ? "@2x" : "") + ".png"
    try! b.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: filename))
  }
}
