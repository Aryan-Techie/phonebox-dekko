// Opening, hiding and quitting apps, and knowing which run.
import AppKit

enum Apps {
    private static let folders = ["/Applications", "/System/Applications", "/System/Applications/Utilities", "/Applications/Utilities",
                                  "~/Applications", "/System/Library/CoreServices"].map(Files.expand)

    /// An app by path, bundle id or name. Web apps made by a browser sit in a folder of their own inside ~/Applications.
    static func find(_ app: String) -> URL? {
        let files = FileManager.default
        if app.hasPrefix("/") || app.hasPrefix("~") {
            let path = Files.expand(app)
            return files.fileExists(atPath: path) ? URL(fileURLWithPath: path) : nil
        }
        for folder in folders {
            let path = "\(folder)/\(app).app"
            if files.fileExists(atPath: path) { return URL(fileURLWithPath: path) }
        }
        let wanted = app.lowercased()
        for folder in folders {
            for name in (try? files.contentsOfDirectory(atPath: folder)) ?? [] {
                let path = "\(folder)/\(name)"
                if name.hasSuffix(".app") {
                    // the Finder shows some apps under another name, for example in another language
                    if files.displayName(atPath: path).lowercased() == wanted { return URL(fileURLWithPath: path) }
                } else if files.fileExists(atPath: "\(path)/\(app).app") {
                    return URL(fileURLWithPath: "\(path)/\(app).app")
                }
            }
        }
        return app.contains(".") ? NSWorkspace.shared.urlForApplication(withBundleIdentifier: app) : nil
    }

    static func running(_ url: URL) -> NSRunningApplication? {
        let id = Bundle(url: url)?.bundleIdentifier
        return NSWorkspace.shared.runningApplications.first {
            $0.bundleURL?.standardizedFileURL == url.standardizedFileURL || (id != nil && $0.bundleIdentifier == id)
        }
    }

    static func isFinder(_ url: URL) -> Bool { url.lastPathComponent == "Finder.app" }

    /// The Finder always runs, so its dot stands for an open window. Window owners need no permission to read.
    static func finderHasWindow() -> Bool {
        let list = CGWindowListCopyWindowInfo([.excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] ?? []
        return list.contains {
            guard $0[kCGWindowOwnerName as String] as? String == "Finder", $0[kCGWindowLayer as String] as? Int == 0,
                  let bounds = $0[kCGWindowBounds as String] as? [String: Double] else { return false }
            return (bounds["Width"] ?? 0) > 200 && (bounds["Height"] ?? 0) > 150
        }
    }

    /// Opens the app or brings it to the front. When it is in front already it hides, as a second tap should.
    static func toggle(_ name: String) {
        guard let url = find(name) else { fail("There is no app called “\(name)” on this Mac.") }
        let app = running(url)
        if let app, app.processIdentifier == NSWorkspace.shared.frontmostApplication?.processIdentifier, !isFinder(url) || finderHasWindow() {
            hide(app)
        } else {
            start("/usr/bin/open", ["-a", url.path])?.waitUntilExit()
        }
    }

    private static func hide(_ app: NSRunningApplication) {
        if app.hide() { return }
        // macOS often refuses this from the background; System Events may do it, once the user allowed that
        Script.run("tell application \"System Events\" to set visible of (first application process whose unix id is \(app.processIdentifier)) to false")
    }

    static func quit(_ name: String) {
        guard let url = find(name) else { fail("There is no app called “\(name)” on this Mac.") }
        if isFinder(url) { Script.run("tell application \"Finder\" to close every window") } else { running(url)?.terminate() }
    }
}

enum Script {
    static func quoted(_ text: String) -> String {
        "\"" + text.replacingOccurrences(of: "\\", with: "\\\\").replacingOccurrences(of: "\"", with: "\\\"") + "\""
    }

    /// Whether the last script got no answer in time.
    private(set) static var timedOut = false
    private static var said = Set<String>()

    /// AppleScript itself waits two minutes for an app that hangs. `seconds` is enough for one that does not.
    @discardableResult
    static func run(_ source: String, seconds: Int = 20) -> NSAppleEventDescriptor? {
        var error: NSDictionary?
        let result = NSAppleScript(source: "with timeout of \(seconds) seconds\n\(source)\nend timeout")?.executeAndReturnError(&error)
        timedOut = (error?[NSAppleScript.errorNumber] as? Int) == -1712
        if let error {
            let text = "AppleScript: \(error[NSAppleScript.errorMessage] ?? error)"
            if said.count < 100, said.insert(text).inserted { log(text) }   // once: a browser that may not be asked says so every four seconds
            return nil
        }
        return result
    }

    /// The texts in a list of any depth.
    static func texts(_ list: NSAppleEventDescriptor?) -> [String] {
        guard let list else { return [] }
        if list.numberOfItems == 0 { return list.stringValue.map { [$0] } ?? [] }
        return (1...list.numberOfItems).flatMap { texts(list.atIndex($0)) }
    }
}
