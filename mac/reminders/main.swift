// Dekko Reminders: the Tasks page from Apple's Reminders. It shows what is due and what has no date, and changes a reminder
// when it is tapped on the phone. The phone gets a number for each; which reminder that is stays in here.
// It is an app of its own so that macOS asks for, and remembers, access to the reminders under a name that says what it is for.
import EventKit
import Foundation

let config = Config.load()
let agent = Agent(address: config.phonebox)
let store = EKEventStore()
let shown = 60, mostBytes = 60_000      // rows per list; PhoneBox takes 64 KB per value

var numbers: [String: Int] = [:], reminders: [Int: String] = [:]
var lastSent = Data(), lastSentAt = Date.distantPast

func giveNumber(_ reminder: EKReminder) -> Int {
    let id = reminder.calendarItemIdentifier
    if let known = numbers[id] { return known }
    var n = number(for: id)
    while reminders[n] != nil { n = n % 900_000 + 1 }      // taken by another: a tap must never reach the wrong one
    numbers[id] = n
    reminders[n] = id
    return n
}

func json(_ value: Any) -> Data { (try? JSONSerialization.data(withJSONObject: value, options: .sortedKeys)) ?? Data() }

func show(_ found: [EKReminder], always: Bool) {
    let (today, undated) = sorted(found)
    var lists = ["today": today, "inbox": undated].mapValues { $0.prefix(shown).map { row($0, number: giveNumber($0)) } }
    while json(lists).count > mostBytes, let longest = lists.max(by: { $0.value.count < $1.value.count })?.key { lists[longest]!.removeLast() }
    var value: [String: Any] = lists
    if today.count > lists["today"]!.count { value["moreToday"] = today.count - lists["today"]!.count }
    if undated.count > lists["inbox"]!.count { value["moreInbox"] = undated.count - lists["inbox"]!.count }
    send(value, always: always)
}

func send(_ value: [String: Any], always: Bool) {
    let data = json(value)
    if !always && data == lastSent && Date().timeIntervalSince(lastSentAt) < 300 { return }      // again every 5 min, in case one got lost
    if agent.isOurs, agent.push("tasks", value) {
        lastSent = data
        lastSentAt = Date()
    }
}

func update(always: Bool = false) {
    var lists = store.calendars(for: .reminder)
    if !config.tasks.lists.isEmpty {
        let wanted = config.tasks.lists.map { $0.lowercased() }
        lists = lists.filter { wanted.contains($0.title.lowercased()) }
        if lists.isEmpty { return send(["today": [Any](), "inbox": [Any](), "problem": "Reminders has no list named " + config.tasks.lists.joined(separator: " or ")], always: always) }
    }
    store.fetchReminders(matching: store.predicateForIncompleteReminders(withDueDateStarting: nil, ending: nil, calendars: lists)) { found in
        DispatchQueue.main.async { show(found ?? [], always: always) }
    }
}

// ---- taps. PhoneBox starts dekko_tasks.py, which leaves them in a folder: only this app may change reminders.

let taps = Files.state.appendingPathComponent("taps", isDirectory: true)
var tapsArrive: DispatchSourceFileSystemObject?

func takeTaps() {
    let files = (try? FileManager.default.contentsOfDirectory(at: taps, includingPropertiesForKeys: [.contentModificationDateKey])) ?? []
    for file in files.filter({ $0.pathExtension == "tap" }).sorted(by: { $0.lastPathComponent < $1.lastPathComponent }) {
        let words = ((try? String(contentsOf: file, encoding: .utf8)) ?? "").split(separator: " ").map(String.init)
        let made = (try? file.resourceValues(forKeys: [.contentModificationDateKey]))?.contentModificationDate ?? .distantPast
        try? FileManager.default.removeItem(at: file)
        if Date().timeIntervalSince(made) < 30 { act(words) }      // not one from before this app was started
    }
}

func act(_ words: [String]) {
    guard words.count == 2, let n = Int(words[1]) else { return update(always: true) }      // "sync"
    guard let id = reminders[n], let reminder = store.calendarItem(withIdentifier: id) as? EKReminder else {
        log("\(words[0]): no reminder \(n)")
        return update(always: true)
    }
    if words[0] == "open" { start("/usr/bin/open", ["x-apple-reminderkit://REMCDReminder/" + id]); return }
    do {
        if change(reminder, words[0]) { try store.save(reminder, commit: true) }
    } catch {
        reminder.reset()
        log("\(words[0]): \(error.localizedDescription)")
    }
    update(always: true)      // also after a failure, so the phone shows what is true
}

store.requestFullAccessToReminders { allowed, _ in
    DispatchQueue.main.async {
        guard allowed else {
            let problem = "Dekko may not read your reminders. Allow Dekko Reminders in System Settings > Privacy & Security > Reminders, then run dekko install"
            log(problem)
            send(["today": [Any](), "inbox": [Any](), "problem": problem], always: true)
            exit(0)   // launchd starts it again only after a crash
        }
        log("reading the reminders")
        try? FileManager.default.createDirectory(at: taps, withIntermediateDirectories: true)
        tapsArrive = DispatchSource.makeFileSystemObjectSource(fileDescriptor: open(taps.path, O_EVTONLY), eventMask: .write, queue: .main)
        tapsArrive?.setEventHandler(handler: takeTaps)
        tapsArrive?.resume()
        takeTaps()
        update()
        var day = days.startOfDay(for: Date())
        let timer = Timer.scheduledTimer(withTimeInterval: 20, repeats: true) { _ in
            if days.startOfDay(for: Date()) == day && Date().timeIntervalSince(lastSentAt) < 300 { return }
            day = days.startOfDay(for: Date())
            update()
        }
        timer.tolerance = 3
        NotificationCenter.default.addObserver(forName: .EKEventStoreChanged, object: store, queue: .main) { _ in update() }
    }
}
RunLoop.main.run()
