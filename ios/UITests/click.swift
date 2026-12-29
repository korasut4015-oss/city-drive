// Clicks inside the simulator's CarPlay window: swift click.swift x y w h fx fy (window frame, then where in it, 0 to 1)
import CoreGraphics
import Foundation
let n = CommandLine.arguments.dropFirst().compactMap(Double.init)
guard n.count == 6 else { exit(2) }
let p = CGPoint(x: n[0] + n[2] * n[4], y: n[1] + n[3] * n[5])
for type in [CGEventType.mouseMoved, .leftMouseDown, .leftMouseUp] {
    CGEvent(mouseEventSource: nil, mouseType: type, mouseCursorPosition: p, mouseButton: .left)?.post(tap: .cghidEventTap)
    usleep(150_000)
}
print("clicked", p)
