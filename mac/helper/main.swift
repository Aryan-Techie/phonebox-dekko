// dekko-mac: what a tap on the phone does on the Mac. PhoneBox starts it with a fixed word and at most one number or the
// id of a shortcut; what that id opens is looked up here, in the user's own config.json.
import AppKit

let usage = """
usage: dekko-mac <command>
  watch                         keep the phone up to date (started by launchd)
  open|close <id>               a shortcut from config.json
  run <id>                      its command, and wait for it
  volume <0-100>                output <n>          refresh
  media prev|playpause|here|next     seek <ms>           lyrics 0|1
  dnd   microphone   unmute   screenshot   screenshots-folder   record   lock   screen-saver   sleep
  join <n>                      open a meeting's link
  session <n>                   the window an AI session runs in
  page <name>                   tasks, shortcuts, music, agents, controls, standby, next or previous
  shown <n>                     the pages say where the phone is, for the way back
  icon <app or picture> <file.png> <size>
"""

let words = Array(CommandLine.arguments.dropFirst())
guard let command = words.first else { fail(usage) }
let word = words.count > 1 ? words[1] : ""

if command == "icon" {   // needs no settings: the installer runs it before they are in place
    guard words.count == 4, let size = Int(words[3]), let file = word.hasPrefix("/") ? URL(fileURLWithPath: word) : Apps.find(word),
          let image = Pictures.image(at: file), let icon = Pictures.icon(image, size: size) else { fail("no icon for “\(word)”") }
    do { try icon.write(to: URL(fileURLWithPath: words[2])) } catch { fail(error.localizedDescription) }
    exit(0)
}

let config = Config.load()
let agent = Agent(address: config.phonebox)

func value() -> Int {
    guard let value = Int(word) else { fail("\(command) needs a number") }
    return value
}

/// The page of Dekko's that is on the phone, counted from 1, as the pages said last. 0 if it is another one.
func onScreen() -> Int {
    ((agent.json("push/dekko-page") as? [String: Any])?["data"] as? Int ?? 0) % 10
}

func item() -> Config.Item {
    guard let item = config.items.first(where: { $0.id == word }) else { fail("no shortcut “\(word)” in config.json") }
    return item
}

func browser(_ item: Config.Item) -> Browser {
    guard let name = item.browser, let browser = Browser(name) else { fail("There is no browser called “\(item.browser ?? "")” on this Mac.") }
    return browser
}

/// Runs the user's own shortcut. If it ends with "Get Current Focus" its output says whether a Focus is on; without an
/// output nobody can know, and the phone does not pretend to.
func toggleFocus(_ name: String) {
    let output = FileManager.default.temporaryDirectory.appendingPathComponent("dekko-focus-\(getpid()).txt")
    defer { try? FileManager.default.removeItem(at: output) }
    start("/usr/bin/shortcuts", ["run", name, "--output-path", output.path, "--output-type", "public.plain-text"])?.waitUntilExit()
    guard let text = try? String(contentsOf: output, encoding: .utf8) else { return }
    agent.push("dnd", ["on": !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty])
}

func toggleRecording() {
    if let text = try? String(contentsOf: Files.recorderPid, encoding: .utf8), let pid = Int32(text),
       NSRunningApplication(processIdentifier: pid)?.bundleIdentifier == "io.github.aryan-techie.dekko.recorder" {
        kill(pid, SIGINT)   // it closes the file and says so
        return
    }
    start("/usr/bin/open", ["-g", Files.home.appendingPathComponent("Dekko Recorder.app").path])
}

func joinMeeting(_ meeting: Int) {
    guard let data = try? Data(contentsOf: Files.meetingLinks), let links = try? JSONDecoder().decode([String: String].self, from: data),
          let link = links[String(meeting)], link.hasPrefix("https://") else { fail("no link for meeting \(meeting)") }
    start("/usr/bin/open", [link])
}

/// The login screen, at once. There is no public call for it; when this one is missing, turning the screens off locks
/// the Mac as soon as System Settings asks for a password then.
func lockScreen() {
    typealias Lock = @convention(c) () -> Int32
    if let library = dlopen("/System/Library/PrivateFrameworks/login.framework/Versions/Current/login", RTLD_LAZY),
       let symbol = dlsym(library, "SACLockScreenImmediate"), unsafeBitCast(symbol, to: Lock.self)() == 0 { return }
    start("/usr/bin/pmset", ["displaysleepnow"])
}

func tellWatcher() {
    DistributedNotificationCenter.default().postNotificationName(.dekkoTap, object: nil, deliverImmediately: true)
}

switch command {
case "watch":
    Watcher(config).run()
case "open":
    let item = item()
    if let app = item.app { Apps.toggle(app) }
    if let path = item.path { start("/usr/bin/open", [Files.expand(path)])?.waitUntilExit() }
    if let url = item.url { browser(item).toggle(Site(address: url, match: item.match)) }
    if item.command != nil { Commands.start(item.id) }
case "close":
    let item = item()
    if let app = item.app { Apps.quit(app) }
    if let url = item.url { browser(item).close(Site(address: url, match: item.match)) }
    if item.command != nil { Commands.stop(item.id) }
case "run":
    Commands.run(item(), agent, changed: tellWatcher)
case "volume":
    Sound.setVolume(value())
case "output":
    Sound.choose(value())
    agent.push("outputs", Sound.list(hidden: config.controls.hideOutputs))
case "refresh":
    agent.push("outputs", Sound.list(hidden: config.controls.hideOutputs))
case "media" where word == "here":   // from the island on another page: PhoneBox is not to turn to Music for it (Music.swift)
    agent.push("here", Int(Date().timeIntervalSince1970 * 1000))
    agent.request("media/playpause", method: "POST")
case "media":
    guard ["prev", "playpause", "next"].contains(word) else { fail(usage) }
    agent.request("media/" + word, method: "POST")
case "seek":
    agent.request("media/seek?ms=\(value())", method: "POST")
case "lyrics":
    agent.push("lyrics", value() == 1)
case "dnd":
    if let name = config.controls.focusShortcut { toggleFocus(name) }
case "microphone":
    Live.toggleMute()
case "unmute":
    Live.unmute()
case "screenshot":
    start("/usr/bin/open", config.controls.screenshot.contains("://") ? [config.controls.screenshot] : ["-b", "com.apple.screenshot.launcher"])
case "screenshots-folder":
    start("/usr/bin/open", [Files.expand(config.controls.screenshotFolder)])
case "record":
    toggleRecording()
case "lock":
    lockScreen()
case "screen-saver":
    start("/usr/bin/open", ["-a", "ScreenSaverEngine"])
case "sleep":
    start("/usr/bin/pmset", ["sleepnow"])
case "join":
    joinMeeting(value())
case "session":
    Sessions.show(value(), agent)
case "page":
    let pages = ["stopwatch": "stopwatch", "tasks": "tasks", "shortcuts": "shortcuts", "music": "music", "agents": "agents", "controls": "shortcuts", "standby": "shortcuts"]
    guard ["next", "previous"].contains(word) || pages[word] != nil else { fail(usage) }
    // A page of Dekko's on the screen does it itself, and knows the way back (pages/shared/hotkeys.js). Any other page cannot
    // hear this, so then PhoneBox is asked to turn to the right one.
    var go: [String: Any] = ["to": word, "id": Int(Date().timeIntervalSince1970 * 1000)]
    guard onScreen() == 0, let page = pages[word] else { agent.push("go", go); break }
    go["turn"] = true
    agent.push("go", go)
    agent.request("goto/dekko-\(page)?countdown=0", method: "POST")      // at once: it would count down from three first
case "shown":
    let trail = min(99, max(0, value()))
    // Ending in 0, the page says that it is gone and none of ours came. PhoneBox tells a page nothing more once it is gone, so it
    // may not know that one did.
    if trail % 10 != 0 || [0, trail / 10].contains(onScreen()) { agent.push("page", trail) }
default:
    fail(usage)
}

if ["open", "close", "volume", "output", "media", "microphone"].contains(command) { tellWatcher() }
