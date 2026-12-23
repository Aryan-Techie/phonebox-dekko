// Websites, as tabs of a Chromium browser. All of these browsers understand the same few AppleScript words.
import AppKit

struct Browser {
    let name: String, url: URL, id: String

    init?(_ name: String) {
        guard let url = Apps.find(name), let id = Bundle(url: url)?.bundleIdentifier else { return nil }
        self.name = name
        self.url = url
        self.id = id
    }

    /// Asking a closed browser anything would open it, so every script checks this first.
    var isRunning: Bool { !NSRunningApplication.runningApplications(withBundleIdentifier: id).isEmpty }
    var isInFront: Bool { NSWorkspace.shared.frontmostApplication?.bundleIdentifier == id }
    private var tell: String { "tell application id \(Script.quoted(id))" }

    func addresses() -> [String] {
        isRunning ? Script.texts(Script.run("\(tell) to get URL of tabs of windows")) : []
    }

    /// The tab in front and the number of tabs: cheap to ask, and enough to see that something changed.
    func glance() -> String {
        guard isRunning else { return "" }
        let result = Script.run("\(tell) to if (count of windows) > 0 then return {URL of active tab of front window, count of tabs of windows}")
        return Script.texts(result).joined(separator: " ")
    }

    /// The address of the tab that plays `title`.
    func address(ofTabNamed title: String) -> String? {
        guard isRunning, !title.isEmpty else { return nil }
        let words = Script.quoted(String(title.prefix(40)))
        return Script.texts(Script.run("\(tell) to get URL of (every tab of every window whose title contains \(words))")).first
    }

    /// Shows the site's tab, or opens it. When it is the tab in front already its window goes to the Dock.
    func toggle(_ address: String, matching match: String) {
        let page = Script.quoted(address), part = Script.quoted(match)
        guard isRunning else {
            start("/usr/bin/open", ["-a", url.path, address])
            return
        }
        Script.run("""
        \(tell)
          if (count of windows) is 0 then
            make new window
            set URL of active tab of front window to \(page)
            activate
            return
          end if
          if \(isInFront) and (minimized of front window is false) and (URL of active tab of front window contains \(part)) then
            set minimized of front window to true
            return
          end if
          repeat with w in windows
            set i to 0
            repeat with t in tabs of w
              set i to i + 1
              if URL of t contains \(part) then
                set active tab index of w to i
                set minimized of w to false
                set index of w to 1
                activate
                return
              end if
            end repeat
          end repeat
          tell front window to make new tab with properties {URL:\(page)}
          set minimized of front window to false
          activate
        end tell
        """)
    }

    func close(matching match: String) {
        guard isRunning else { return }
        let part = Script.quoted(match)
        Script.run("""
        \(tell)
          repeat with w in windows
            repeat with i from (count of tabs of w) to 1 by -1
              if URL of tab i of w contains \(part) then close tab i of w
            end repeat
          end repeat
        end tell
        """)
    }
}
