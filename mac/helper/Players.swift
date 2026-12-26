// What a player is: one for music, or one for films.
import AppKit

enum Players {
    private static let forFilms: Set = ["quicktime player", "vlc", "iina", "infuse", "tv", "photos", "safari", "firefox", "arc", "zen", "orion",
                                        "nuvio", "stremio", "plex", "jellyfin", "kodi", "mpv", "elmedia player", "movist pro"]

    /// PhoneBox calls a player by the last word of its bundle id. For com.nuvio.media.desktop that is "desktop", which says
    /// nothing, so its real name counts as well. Several apps may end in the same word: then those that make a sound.
    static func running(as name: String) -> [NSRunningApplication] {
        let all = NSWorkspace.shared.runningApplications.filter { $0.bundleIdentifier?.components(separatedBy: ".").last == name }
        guard all.count > 1 else { return all }
        let loud = Live.playing(), heard = all.filter { app in loud.contains { path in app.bundleURL.map { path.hasPrefix($0.path + "/") } ?? false } }
        return heard.isEmpty ? all : heard
    }

    /// What the settings say about it, if anything. `always` comes first.
    static func chosen(_ names: [String], always: [String], ignore: [String]) -> Bool? {
        func has(_ list: [String]) -> Bool { list.contains { one in names.contains { $0.caseInsensitiveCompare(one) == .orderedSame } } }
        return has(always) ? true : has(ignore) ? false : nil
    }

    /// "Plex HTPC" is one as well, and Plexamp is not.
    static func areForFilms(_ names: [String]) -> Bool {
        names.map { $0.lowercased() }.contains { name in forFilms.contains(name) || forFilms.contains(String(name.prefix { $0 != " " })) }
    }
}
