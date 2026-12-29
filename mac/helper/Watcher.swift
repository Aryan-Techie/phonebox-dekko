// The part that keeps running. It tells the phone what changed on the Mac: open apps and tabs, sound outputs, the lock,
// music and its cover, a microphone or camera in use, and whether anybody is there.
//
// It costs little because it mostly waits: macOS says when apps, sound devices or the lock change. Only a few
// things have to be asked for: browser tabs (while a browser is in front), the song (from PhoneBox) and the microphone,
// every 2 s. With nobody at the Mac or the phone for two minutes it asks for next to nothing, and with no phone connected
// only for the phone, every 10 s.
import AppKit
import CoreAudio

extension Notification.Name {
    /// Sent by every `dekko-mac` a tap on the phone starts, so the dots follow at once.
    static let dekkoTap = Notification.Name("io.github.aryan-techie.dekko.tap")
}

final class Watcher {
    private let config: Config, agent: Agent
    private let workspace = NSWorkspace.shared
    private let network = DispatchQueue(label: "dekko.network", qos: .utility)   // covers only: they may take seconds

    private let appOf: [String: URL]          // shortcut id -> app
    private let browsers: [String: Browser]   // name in config.json -> browser
    private var tabs: [String: [String]] = [:]
    private var glances: [String: String] = [:]
    private var sent: [String: String] = [:]  // push key -> the value the phone has
    private var phoneOnline = false
    private var locked = false
    private var lastTap = Date()
    private var live = Live.Now(), playing = false
    private var ticks = 0
    private let disk = DispatchQueue(label: "dekko.disk", qos: .utility)   // .git only: a disk far away may take its time
    private var readsCheckouts = false

    init(_ config: Config) {
        self.config = config
        agent = Agent(address: config.phonebox)
        appOf = Dictionary(uniqueKeysWithValues: config.items.compactMap { item in item.app.flatMap(Apps.find).map { (item.id, $0) } })
        let names = Set(config.items.compactMap(\.browser) + config.browsers)
        browsers = Dictionary(uniqueKeysWithValues: names.compactMap { name in Browser(name).map { (name, $0) } })
    }

    // MARK: sending

    /// Pushes a value only when it differs from what the phone has.
    private func send(_ key: String, _ value: Any) {
        guard let data = try? JSONSerialization.data(withJSONObject: value, options: [.fragmentsAllowed, .sortedKeys]) else { return }
        let text = String(decoding: data, as: UTF8.self)
        guard sent[key] != text, agent.push(key, value) else { return }
        sent[key] = text
    }

    /// Now and then everything goes out again, in case PhoneBox lost something. Tabs last: a browser may be slow to answer.
    private func sendAll() {
        sent = [:]
        send("locked", locked)
        sendOutputs()
        checkSong()
        checkLive()
        checkAway()
        checkCheckouts()
        readTabs(of: Array(browsers.keys))
        sendRunning()
    }

    private func sendRunning() {
        send("running", config.items.filter(isOpen).map(\.id))
    }

    private func sendOutputs() {
        send("outputs", Sound.list(hidden: config.controls.hideOutputs))
    }

    private func isOpen(_ item: Config.Item) -> Bool {
        if let url = item.url, let browser = item.browser { return (tabs[browser] ?? []).contains(where: Site(address: url, match: item.match).fits) }
        if item.command != nil { return Commands.isRunning(item.id) }
        guard let app = appOf[item.id] else { return false }
        return Apps.isFinder(app) ? Apps.finderHasWindow() : Apps.running(app) != nil
    }

    // MARK: tabs

    /// Only browsers that a shortcut uses are ever asked for their tabs.
    private lazy var used = Set(config.items.compactMap(\.browser))

    private func readTabs(of names: [String]) {
        for name in names where used.contains(name) {
            guard let addresses = browsers[name]?.addresses() else { continue }   // no answer: what was known still counts
            tabs[name] = addresses
        }
    }

    private var browserInFront: String? {
        let front = workspace.frontmostApplication?.bundleIdentifier
        return browsers.first { $0.value.id == front }?.key
    }

    private func lookAtBrowser() {
        guard let name = browserInFront, used.contains(name), let glance = browsers[name]?.glance(), glances[name] != glance else { return }
        glances[name] = glance
        readTabs(of: [name])
        sendRunning()
    }

    // MARK: song

    private static let musicSites = ["music.youtube.com", "open.spotify.com", "soundcloud.com", "music.apple.com", "music.amazon.", "jiosaavn.com",
                                     "gaana.com", "deezer.com", "tidal.com", "bandcamp.com"]
    private var song = "", songIsMusic = false, music = Music()

    /// The Music page opens for music, not for any video. In a browser the address of the playing tab decides.
    private func isMusic(app: String, title: String) -> Bool {
        let name = app.lowercased(), own = Players.running(as: app), names = [app] + own.compactMap(\.localizedName)
        if let chosen = Players.chosen(names, always: config.music.always ?? [], ignore: config.music.ignore ?? []) { return chosen }
        if let browser = browsers.first(where: { $0.key.lowercased() == name || $0.key.lowercased().hasPrefix(name + " ") || $0.key.lowercased().hasSuffix(" " + name) })?.value {
            let address = browser.address(ofTabNamed: title) ?? ""
            return Watcher.musicSites.contains { address.contains($0) }
        }
        if Players.areForFilms(names) { return false }
        // most players of films say in their Info.plist that they are one
        return !(own.compactMap(\.bundleURL) + [Apps.find(app)].compactMap { $0 }).contains {
            Bundle(url: $0)?.infoDictionary?["LSApplicationCategoryType"] as? String == "public.app-category.video"
        }
    }

    private func checkSong() {
        guard let state = agent.json("state") as? [String: Any] else { return }
        let media = state["media"] as? [String: Any]
        let title = media?["title"] as? String ?? "", artist = media?["artist"] as? String ?? "", app = media?["app"] as? String ?? ""
        let art = (media?["artId"] as? NSNumber)?.stringValue ?? ""
        let now = [app, title, artist].joined(separator: "|")
        if now != song {
            song = now
            songIsMusic = !title.isEmpty && isMusic(app: app, title: title)
        }
        playing = media?["playing"] as? Bool == true
        let said = music.look(isMusic: songIsMusic, plays: playing, now: Date().timeIntervalSince1970) {
            // when a tap on the island was the last one to play or pause (main.swift)
            Double(((agent.json("push/dekko-here") as? [String: Any])?["data"] as? NSNumber)?.int64Value ?? 0) / 1000
        }
        send("music", said.music)
        send("open-music", said.opens)
        send("paused", said.paused)
        sendCover(title: title, artist: artist, art: art, length: media?["durMs"] as? Double ?? 0)
    }

    // MARK: cover

    private var coverFor = "", coverLoaded: String?   // kept, so that sending it again asks nobody again
    private func sendCover(title: String, artist: String, art: String, length: Double) {
        let wanted = [title, artist, art].joined(separator: "|")
        guard wanted != coverFor || sent["cover"] == nil else { return }
        if wanted == coverFor, let coverLoaded {
            if agent.push("cover", coverLoaded) { sent["cover"] = wanted }
            return
        }
        coverFor = wanted
        coverLoaded = nil
        sent["cover"] = wanted   // asked for; a song change while it loads asks again
        let country = songIsMusic ? config.music.coverSearch : nil
        network.async { [agent] in
            guard DispatchQueue.main.sync(execute: { wanted == self.coverFor }) else { return }   // that song is over
            var cover: String?
            if let country { cover = CoverSearch.link(title: title, artist: artist, length: length, country: country) }
            if cover == nil, !art.isEmpty { cover = agent.request("art?id=\(art)").flatMap(Pictures.cover) }
            DispatchQueue.main.async {
                guard wanted == self.coverFor else { return }
                self.coverLoaded = cover ?? "none"
                if !agent.push("cover", cover ?? "none") { self.sent["cover"] = nil }
            }
        }
    }

    // MARK: microphone and camera

    private func checkLive() {
        guard config.live.show else { return }
        live = Live.look(ignored: config.live.ignore)
        if live.microphone.isEmpty, !Live.muted().isEmpty { Live.unmute() }
        send("live", live.value)
    }

    // MARK: AI sessions

    /// PhoneBox tells the pages everything about a session but which branch it works on.
    private func checkCheckouts() {
        guard let agents = config.agents, agents.enabled, agents.show != "limits", agents.branch != "never", !readsCheckouts else { return }
        readsCheckouts = true
        disk.async { [agent] in
            let found = Checkouts.every(agent, everywhere: agents.branch == "always")
            DispatchQueue.main.async {
                self.readsCheckouts = false
                if let found { self.send("checkouts", found) }
            }
        }
    }

    // MARK: is anybody there

    /// Seconds since somebody touched the Mac, or something on the phone that the Mac heard of.
    private var quiet: Double {
        let mac = CGEventSource.secondsSinceLastEventType(.hidSystemState, eventType: CGEventType(rawValue: ~0)!)
        return min(mac, -lastTap.timeIntervalSinceNow)
    }

    private var idle: Bool { quiet > 120 }

    /// First Standby, then a dark screen. Never while something plays, in a call or with the stopwatch on: then somebody sits
    /// there and only listens, or works on paper and wants to see the time.
    private func checkAway() {
        let quiet = playing || live.inUse || Stopwatch.runs(try? Data(contentsOf: Files.stopwatch)) ? 0 : quiet
        for (key, minutes) in [("away", config.standby.whenAway), ("dark", config.standby.darkAfter)] where minutes > 0 {
            send(key, quiet >= Double(minutes) * 60)
        }
    }

    private func lookForPhone() {
        let online = agent.hasPhone
        let isBack = online && !phoneOnline && agent.isOurs
        phoneOnline = online && (phoneOnline || isBack)
        if !phoneOnline { round?.invalidate(); round = nil }   // nobody to tell
        if isBack {
            sendAll()
            round = every(2) { [self] in goRound() }
        }
    }

    private var round: Timer?
    private func goRound() {
        ticks += 1
        checkLive()
        checkAway()
        guard !idle || ticks % 5 == 0 else { return }
        checkSong()
        if ticks % 2 == 0 { lookAtBrowser() }
        if ticks % 3 == 0 || ticks % 5 == 0 { checkCheckouts() }   // the fifth is the only one that comes here while nobody is there
    }

    // MARK: waiting

    private func watch(_ center: NotificationCenter, _ names: [Notification.Name], _ action: @escaping (Notification) -> Void) {
        for name in names { center.addObserver(forName: name, object: nil, queue: .main, using: action) }
    }

    private func watchApps() {
        watch(workspace.notificationCenter, [NSWorkspace.didLaunchApplicationNotification, NSWorkspace.didTerminateApplicationNotification]) { [self] _ in
            guard phoneOnline else { return }
            readTabs(of: tabs.keys.filter { browsers[$0]?.isRunning == false })   // a closed browser has no tabs
            sendRunning()
        }
        var before: String?
        watch(workspace.notificationCenter, [NSWorkspace.didActivateApplicationNotification]) { [self] _ in
            guard phoneOnline else { return }
            let now = browserInFront
            readTabs(of: Set([before, now].compactMap { $0 }).sorted())   // the browser you left and the one you came to
            before = now
            sendRunning()
        }
    }

    private func watchTaps() {
        watch(DistributedNotificationCenter.default(), [.dekkoTap]) { [self] _ in
            lastTap = Date()
            checkLive()
            checkAway()
            // an app takes a moment to open or quit
            for delay in [0.3, 1.5] {
                DispatchQueue.main.asyncAfter(deadline: .now() + delay) { [self] in
                    readTabs(of: Array(browsers.keys))
                    sendRunning()
                }
            }
        }
    }

    private func watchLock() {
        let center = DistributedNotificationCenter.default()
        for (name, value) in [("com.apple.screenIsLocked", true), ("com.apple.screenIsUnlocked", false)] {
            watch(center, [Notification.Name(name)]) { [self] _ in
                locked = value
                send("locked", locked)
            }
        }
    }

    private func watchSound() {
        var waiting: DispatchWorkItem?
        for selector in [kAudioHardwarePropertyDevices, kAudioHardwarePropertyDefaultOutputDevice] {
            var place = Sound.address(selector)
            AudioObjectAddPropertyListenerBlock(AudioObjectID(kAudioObjectSystemObject), &place, .main) { [self] _, _ in
                waiting?.cancel()   // one change is announced several times
                let work = DispatchWorkItem { self.sendOutputs() }
                waiting = work
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.4, execute: work)
            }
        }
    }

    @discardableResult
    private func every(_ seconds: Double, _ action: @escaping () -> Void) -> Timer {
        let timer = Timer.scheduledTimer(withTimeInterval: seconds, repeats: true) { _ in action() }
        timer.tolerance = seconds / 4   // lets macOS do it together with other work
        return timer
    }

    func run() -> Never {
        watchApps()
        watchTaps()
        if config.standby.onLock { watchLock() }
        watchSound()
        every(10) { [self] in lookForPhone() }
        every(60) { [self] in
            if phoneOnline && !idle { sendAll() } else if !Live.muted().isEmpty { checkLive() }   // the phone went away during a call
        }
        lookForPhone()
        log("watching \(config.items.count) shortcuts")
        RunLoop.main.run()
        exit(0)
    }
}
