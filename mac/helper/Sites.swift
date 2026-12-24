// Websites, as tabs of a browser. All Chromium browsers understand the same few AppleScript words; Safari has some of its own.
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

    private var isSafari: Bool { id.hasPrefix("com.apple.Safari") }
    private var active: String { isSafari ? "current tab" : "active tab" }
    private var title: String { isSafari ? "name" : "title" }
    private var minimized: String { isSafari ? "miniaturized" : "minimized" }

    // MARK: reading. The watcher does this all day, so a browser that hangs may cost it three seconds, once a minute.

    private static var pausedUntil: [String: Date] = [:]

    private func read(_ script: String) -> NSAppleEventDescriptor? {
        if let until = Browser.pausedUntil[id], until > Date() { return nil }
        let result = Script.run(script, seconds: 3)
        if Script.timedOut { Browser.pausedUntil[id] = Date().addingTimeInterval(60) }
        return result
    }

    /// Every tab's address; nil when the browser did not answer.
    func addresses() -> [String]? {
        isRunning ? read("\(tell) to get URL of tabs of windows").map(Script.texts) : []
    }

    /// The tab in front and the number of tabs: cheap to ask, and enough to see that something changed.
    func glance() -> String? {
        guard isRunning else { return "" }
        return read("\(tell) to if (count of windows) > 0 then return {URL of \(active) of front window, count of tabs of windows}")
            .map { Script.texts($0).joined(separator: " ") }
    }

    /// The address of the tab that plays `title`.
    func address(ofTabNamed title: String) -> String? {
        guard isRunning, !title.isEmpty else { return nil }
        let words = Script.quoted(String(title.prefix(40)))
        return Script.texts(read("\(tell) to get URL of (every tab of every window whose \(self.title) contains \(words))")).first
    }

    // MARK: acting. Which tab is meant is decided here and not in AppleScript, and the script checks that it is still there.

    private struct Tab { let window: Int, index: Int, address: String, isInFront: Bool }

    /// The site's tab: the one in front if it shows the site, else the first that does. nil when there is none.
    private func tab(of site: Site) -> Tab? {
        let list = Script.run("""
        \(tell)
          set found to {}
          repeat with w in windows
            try
              set end of found to {\(isSafari ? "index of current tab" : "active tab index") of w, URL of tabs of w}
            on error -- Safari's settings are a window without tabs
              set end of found to {0, {}}
            end try
          end repeat
          return found
        end tell
        """)
        var tabs: [Tab] = []
        for w in 0..<(list?.numberOfItems ?? 0) {
            guard let window = list?.atIndex(w + 1), let addresses = window.atIndex(2) else { continue }
            let active = Int(window.atIndex(1)?.int32Value ?? 0)
            for t in 0..<addresses.numberOfItems {
                tabs.append(Tab(window: w + 1, index: t + 1, address: addresses.atIndex(t + 1)?.stringValue ?? "", isInFront: w == 0 && t + 1 == active))
            }
        }
        let fitting = tabs.filter { site.fits($0.address) }
        return fitting.first(where: \.isInFront) ?? fitting.first
    }

    /// Shows the site's tab, or opens it. When it is the tab in front already its window goes to the Dock.
    func toggle(_ site: Site) {
        guard isRunning else {
            start("/usr/bin/open", ["-a", url.path, site.address])
            return
        }
        guard let tab = tab(of: site) else {
            start("/usr/bin/open", ["-a", url.path, site.address])
            return
        }
        Script.run("""
        \(tell)
          set w to window \(tab.window)
          if URL of tab \(tab.index) of w is not \(Script.quoted(tab.address)) then return
          if \(isInFront && tab.isInFront) and (\(minimized) of w is false) then
            set \(minimized) of w to true
            return
          end if
          set \(isSafari ? "current tab of w to tab \(tab.index) of w" : "active tab index of w to \(tab.index)")
          set \(minimized) of w to false
          set index of w to 1
          activate
        end tell
        """)
    }

    /// Closes one tab. Others with the same site stay, since something unsaved may be in them.
    func close(_ site: Site) {
        guard isRunning, let tab = tab(of: site) else { return }
        Script.run("""
        \(tell)
          if URL of tab \(tab.index) of window \(tab.window) is \(Script.quoted(tab.address)) then close tab \(tab.index) of window \(tab.window)
        end tell
        """)
    }
}

/// A website from config.json, and which addresses belong to it.
struct Site {
    let address: String, match: String?

    /// With "match", every address that contains it. Without, the same site (www. or not) at the same path or below it,
    /// with the same ?words=… and #part if the address has any.
    func fits(_ other: String) -> Bool {
        if let match { return other.contains(match) }
        guard let mine = URLComponents(string: address), let theirs = URLComponents(string: other),
              let host = mine.host, host.isSameSite(as: theirs.host), mine.port == theirs.port else { return false }
        let path = mine.path.hasSuffix("/") ? String(mine.path.dropLast()) : mine.path
        guard theirs.path == path || theirs.path.hasPrefix(path + "/") else { return false }
        let words = theirs.queryItems ?? []
        guard (mine.queryItems ?? []).allSatisfy(words.contains) else { return false }
        return (mine.fragment ?? "").isEmpty || mine.fragment == theirs.fragment
    }
}

private extension String {
    func isSameSite(as other: String?) -> Bool {
        func bare(_ host: String) -> String { host.lowercased().hasPrefix("www.") ? String(host.lowercased().dropFirst(4)) : host.lowercased() }
        return other.map { bare($0) == bare(self) } ?? false
    }
}
