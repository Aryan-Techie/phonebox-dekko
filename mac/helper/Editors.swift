// VS Code and the editors made from it, such as Cursor: one program has all their windows, so bringing the program to the
// front is not enough. Each writes down which folders its windows show. To open such a folder again brings its window to the
// front and nothing else.
import AppKit

enum Editors {
    /// What to open so that the window with this place comes to the front. Nil for any other app, with only one window, and
    /// when no window shows the place: it would open a new one.
    static func window(with place: String, in app: NSRunningApplication) -> String? {
        guard let bundle = app.bundleURL, let name = read(bundle.appendingPathComponent("Contents/Resources/app/product.json").path)?["nameShort"] as? String else { return nil }
        let data = dataFolder(Sessions.texts(app.processIdentifier)) ?? "\(NSHomeDirectory())/Library/Application Support/\(name)"
        let state = read(data + "/User/globalStorage/storage.json")?["windowsState"] as? [String: Any]
        return nearest(to: place, state?["openedWindows"] as? [[String: Any]] ?? [])
    }

    /// Of all windows whose folder has the place in it, the one with the deepest folder.
    static func nearest(to place: String, _ windows: [[String: Any]]) -> String? {
        let there = parts(place)
        var found: String?, depth = 0
        for window in windows {
            var opens = path(window["folder"]), roots = opens.map { [$0] } ?? []
            if let file = path((window["workspaceIdentifier"] as? [String: Any])?["configURIPath"]) {      // several folders in one window
                opens = file
                roots = (read(file)?["folders"] as? [[String: Any]] ?? []).compactMap { folder in
                    path(folder["uri"]) ?? (folder["path"] as? String).map { URL(fileURLWithPath: $0, relativeTo: URL(fileURLWithPath: file).deletingLastPathComponent()).path }
                }
            }
            for root in roots.map(parts) where root.count > depth && there.starts(with: root) { (found, depth) = (opens, root.count) }
        }
        return found
    }

    /// It was started with a folder of its own for its settings.
    static func dataFolder(_ words: [String]) -> String? {
        for (word, next) in zip(words, words.dropFirst() + [""]) {
            if word == "--user-data-dir" { return next }
            if word.hasPrefix("--user-data-dir=") { return String(word.dropFirst(16)) }
        }
        return nil
    }

    private static func read(_ file: String) -> [String: Any]? {
        FileManager.default.contents(atPath: file).flatMap { try? JSONSerialization.jsonObject(with: $0, options: .json5Allowed) } as? [String: Any]
    }

    /// Folders on another computer have another kind of address.
    private static func path(_ address: Any?) -> String? {
        guard let address = address as? String, let url = URL(string: address), url.isFileURL else { return nil }
        return url.path
    }

    private static func parts(_ path: String) -> [String] {
        URL(fileURLWithPath: path).resolvingSymlinksInPath().standardizedFileURL.pathComponents.map { $0.lowercased() }
    }
}
