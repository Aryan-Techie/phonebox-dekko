// Which tabs belong to a site, and which app a program belongs to. Built together with the helper's own files by tests/python/test_mac.py.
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
