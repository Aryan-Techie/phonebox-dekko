// Which tabs belong to a site, which app a program belongs to, which window of VS Code shows a folder, which branch a folder is on, what a player is, and what the phone hears about music. Built together with the helper's own files by tests/python/test_mac.py.
import Foundation

let cases: [(address: String, match: String?, tab: String, fits: Bool)] = [
    ("https://github.com", nil, "https://github.com/", true),
    ("https://github.com", nil, "https://github.com/someone/project?tab=1#top", true),
    ("https://github.com", nil, "https://www.google.com/search?q=github.com", false),
    ("https://google.com", nil, "https://www.google.com/", true),
    ("https://google.com", nil, "https://docs.google.com/document/1", false),
    ("https://example.com/team", nil, "https://example.com/team/42", true),
    ("https://example.com/team/", nil, "https://example.com/team", true),
    ("https://example.com/team", nil, "https://example.com/teams", false),
    ("https://example.com/board?id=1", nil, "https://example.com/board?view=all&id=1", true),
    ("https://example.com/board?id=1", nil, "https://example.com/board?id=2", false),
    ("https://example.com/#inbox", nil, "https://example.com/#inbox", true),
    ("https://example.com/#inbox", nil, "https://example.com/#sent", false),
    ("http://localhost:3000", nil, "http://localhost:4000/", false),
    ("https://mail.example.com/inbox", "mail.example.com", "https://mail.example.com/sent", true),
    ("https://example.com", nil, "", false),
    ("https://example.com", nil, "about:blank", false),
]
for (address, match, tab, fits) in cases where Site(address: address, match: match).fits(tab) != fits {
    fail("\(address) \(match ?? "") and \(tab): should be \(fits)")
}

let programs: [(path: String, name: String?)] = [
    ("/Applications/zoom.us.app/Contents/MacOS/zoom.us", "zoom.us"),
    ("/Applications/Google Chrome.app/Contents/Frameworks/X.framework/Helpers/Google Chrome Helper.app/Contents/MacOS/Google Chrome Helper", "Google Chrome"),
    ("/System/Applications/FaceTime.app/Contents/MacOS/FaceTime", "FaceTime"),
    ("/System/Library/Frameworks/WebKit.framework/Versions/A/XPCServices/com.apple.WebKit.GPU.xpc/Contents/MacOS/com.apple.WebKit.GPU", "Safari"),
    ("/usr/libexec/replayd", "Screen recording"),
    ("/opt/homebrew/bin/ffmpeg", "ffmpeg"),
    ("/System/Library/PrivateFrameworks/CoreSpeech.framework/corespeechd", nil),   // "Hey Siri"
    ("", nil),
]
for (path, name) in programs where Live.appName(path) != name { fail("\(path): should be \(name ?? "nobody")") }

// ---- which window of VS Code: the deepest folder around the place, and never one that has no window
let folder = URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("dekko-\(getpid())")
try FileManager.default.createDirectory(at: folder.appendingPathComponent("two"), withIntermediateDirectories: true)
try Data("""
    {   // as VS Code writes it, with what a hand adds
        "folders": [ { "path": "two" }, { "path": "/work/three" }, ],
    }
    """.utf8).write(to: folder.appendingPathComponent("both.code-workspace"))
let several = folder.appendingPathComponent("both.code-workspace")
let windows: [[String: Any]] = [
    ["folder": "file:///work/one"], ["folder": "file:///work/one/packages/My%20app"], ["folder": "vscode-remote://ssh-remote%2Bbox/work/four"], ["backupPath": "/x"],
    ["workspaceIdentifier": ["id": "1", "configURIPath": several.absoluteString]],
]
let places: [(place: String, opens: String?)] = [
    ("/work/one", "/work/one"), ("/work/one/src/deep", "/work/one"), ("/Work/One", "/work/one"),
    ("/work/one/packages/My app/src", "/work/one/packages/My app"),
    ("/work/one-more", nil), ("/work", nil), ("/work/four", nil), ("/", nil),
    (folder.appendingPathComponent("two/src").path, several.path), ("/work/three", several.path), (folder.path, nil),
]
for (place, opens) in places where Editors.nearest(to: place, windows) != opens { fail("\(place): should open \(opens ?? "nothing"), not \(Editors.nearest(to: place, windows) ?? "nothing")") }
try FileManager.default.removeItem(at: folder)
for (words, place) in [(["Code"], nil), (["Code", "--user-data-dir", "/a b"], "/a b"), (["Code", "--user-data-dir=/c", "x"], "/c")] as [([String], String?)] where Editors.dataFolder(words) != place {
    fail("\(words): should be \(place ?? "nothing")")
}

// ---- the repository and branch of a folder, from what Git keeps there
let me = URL(fileURLWithPath: NSTemporaryDirectory()).resolvingSymlinksInPath().appendingPathComponent("dekko-home-\(getpid())")
let commit = String(repeating: "0123456789", count: 4)
for (file, text) in [
    ".git/HEAD": "ref: refs/heads/settings\n",      // all of the home folder is a repository of settings
    "code/site/.git/HEAD": "ref: refs/heads/feature/new-search\n", "code/site/.git/worktrees/oak/HEAD": "ref: refs/heads/oak\n", "code/site/.git/worktrees/oak/commondir": "../..\n",
    "oak-1/.git": "gitdir: \(me.path)/code/site/.git/worktrees/oak\n", "code/site/part/.git": "gitdir: ../.git/modules/part\n", "code/site/.git/modules/part/HEAD": commit + "\n",
    "bare.git/HEAD": "ref: refs/heads/main\n", "bare.git/worktrees/two/HEAD": "ref: refs/heads/two\n", "bare.git/worktrees/two/commondir": "../..\n", "two/.git": "gitdir: ../bare.git/worktrees/two\n",
    "tables/.git/HEAD": "ref: refs/heads/.invalid\n", "empty/.git/HEAD": "", "plain/notes.txt": "x",
    "Documents/book/.git/HEAD": "ref: refs/heads/draft\n", "Documents/book/.git/worktrees/far/HEAD": "ref: refs/heads/far\n", "Documents/book/.git/worktrees/far/commondir": "../..\n", "far/.git": "gitdir: \(me.path)/Documents/book/.git/worktrees/far\n",
] {
    let place = me.appendingPathComponent(file)
    try FileManager.default.createDirectory(at: place.deletingLastPathComponent(), withIntermediateDirectories: true)
    try Data(text.utf8).write(to: place)
}
try FileManager.default.createSymbolicLink(at: me.appendingPathComponent("linked"), withDestinationURL: me.appendingPathComponent("Documents/book"))
try FileManager.default.createDirectory(at: me.appendingPathComponent("code/site/src/deep"), withIntermediateDirectories: true)
let checkouts: [(place: String, everywhere: Bool, repo: String?, branch: String?)] = [
    ("code/site", false, "site", "feature/new-search"), ("code/site/src/deep", false, "site", "feature/new-search"), ("oak-1", false, "site", "oak"),
    ("code/site/part", false, "part", "0123456"), ("two", false, "bare", "two"), ("tables", false, "tables", nil), ("empty", false, nil, nil), ("plain", false, nil, nil),
    ("Documents/book", false, nil, nil), ("Documents/book", true, "book", "draft"), ("far", false, nil, nil), ("far", true, "book", "far"), ("linked", false, nil, nil), ("gone", false, nil, nil),
]
for (place, everywhere, repo, branch) in checkouts {
    let found = Checkouts.about(me.path + "/" + place, home: me.path, everywhere: everywhere)
    if found["repo"] != repo || found["branch"] != branch || found["folder"] != "~/" + place { fail("\(place): should be \(repo ?? "-") and \(branch ?? "-"), not \(found)") }
}
if Checkouts.about("/", home: me.path, everywhere: false) != ["folder": "/"] || Checkouts.about(me.path, home: me.path, everywhere: true) != ["folder": me.path] { fail("the home folder is no project") }
let reader = Checkouts.Reader(home: "/Users/me", everywhere: false)
for (path, may) in [("/Users/me/code/.git", true), ("/Users/me/Documents", false), ("/Users/me/documents/x/.git", false), ("/Users/me/Documents-old/.git", true), ("/Volumes/disk/x/.git", false), ("/Users/me/Library/Mobile Documents/x", false)]
where reader.mayRead(path) != may { fail("\(path): should \(may ? "" : "not ")be read") }
try FileManager.default.removeItem(at: me)

// ---- the stopwatch: with it on nobody is away
let states: [(text: String, runs: Bool)] = [
    (#"{"session": {"since": 100, "name": ""}, "seen": 991}"#, true), (#"{"session": {"since": 100}, "seen": 930}"#, false),      // whatever looked after it has ended
    (#"{"session": {"since": null, "held": "finger"}, "seen": 999}"#, false), (#"{"session": null, "seen": 999}"#, false), (#"{"session": 7, "seen": "?"}"#, false), ("", false),
]
for (text, runs) in states where Stopwatch.runs(Data(text.utf8), now: 1000) != runs { fail("\(text): should \(runs ? "" : "not ")run") }
if Stopwatch.runs(nil) { fail("without a file nothing runs") }

// ---- players: what the settings say comes first
let players: [(names: [String], chosen: Bool?, films: Bool)] = [
    (["desktop", "Nuvio"], true, true), (["Plex HTPC"], nil, true), (["plexamp", "Plexamp"], nil, false), (["desktop", "TIDAL"], nil, false),
    (["client", "Talks"], false, false), (["Both"], true, false), (["TV"], nil, true),
]
for (names, chosen, films) in players {
    if Players.chosen(names, always: ["nuvio", "both"], ignore: ["talks", "Both"]) != chosen { fail("\(names): should be \(String(describing: chosen))") }
    if Players.areForFilms(names) != films { fail("\(names): should \(films ? "" : "not ")be for films") }
}

// ---- music: when the phone may turn to its page, and since when it is paused. The same cases as for the other helper
let songs = try JSONSerialization.jsonObject(with: Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]))) as! [String: Any]
for (name, steps) in songs {
    guard let steps = steps as? [[Any]] else { continue }   // what the file is about
    var music = Music()
    for step in steps {
        let number = { (value: Any) in (value as? NSNumber)?.doubleValue ?? 0 }, wanted = step[4] as! [Any]
        let said = music.look(isMusic: step[1] as! Bool, plays: step[2] as! Bool, now: number(step[0])) { number(step[3]) }
        if said != Music.Said(music: wanted[0] as! Bool, opens: wanted[1] as! Bool, paused: Int(number(wanted[2])) * 1000) { fail("\(name), second \(step[0]): \(said)") }
    }
}
