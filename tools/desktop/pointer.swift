// Moves the real pointer for the desktop tests: `pointer move X Y`, `pointer click X Y`, `pointer scroll X Y DY`.
// Coordinates are global screen points with the origin at the top left, as CGEvent takes them. Posting events needs
// the Accessibility permission for the app that runs this (System Settings › Privacy & Security › Accessibility).
import ApplicationServices
import CoreGraphics
import Foundation

let args = CommandLine.arguments
guard args.count >= 4, let x = Double(args[2]), let y = Double(args[3]) else {
    FileHandle.standardError.write("usage: pointer move|click|scroll X Y [DY]\n".data(using: .utf8)!)
    exit(2)
}
let point = CGPoint(x: x, y: y)
let source = CGEventSource(stateID: .hidSystemState)

func post(_ type: CGEventType, _ button: CGMouseButton = .left) {
    CGEvent(mouseEventSource: source, mouseType: type, mouseCursorPosition: point, mouseButton: button)?.post(tap: .cghidEventTap)
}

switch args[1] {
case "move":
    post(.mouseMoved)
case "click":
    post(.mouseMoved)
    usleep(50_000)
    post(.leftMouseDown)
    usleep(50_000)
    post(.leftMouseUp)
case "scroll":
    post(.mouseMoved)
    usleep(50_000)
    let dy = Int32(args.count > 4 ? Int(args[4]) ?? -5 : -5)
    // A scroll event has no position of its own until given one; without it, it goes nowhere.
    for _ in 0..<5 {
        let event = CGEvent(scrollWheelEvent2Source: nil, units: .line, wheelCount: 1, wheel1: dy, wheel2: 0, wheel3: 0)
        event?.location = point
        event?.post(tap: .cgSessionEventTap)
        usleep(30_000)
    }
default:
    exit(2)
}
// AXIsProcessTrusted() is false when the events were dropped.
print(AXIsProcessTrusted() ? "ok" : "untrusted")
