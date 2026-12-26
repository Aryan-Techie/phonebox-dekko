// Dekko Meetings: the coming week from the Mac's calendars for the Standby page, and a popup shortly before a meeting.
// It only reads. Links stay in a file on this Mac; the phone gets a number and asks for the meeting by it.
// It is an app of its own so that macOS asks for, and remembers, calendar access under a name that says what it is for.
import EventKit
import Foundation

let config = Config.load()
let agent = Agent(address: config.phonebox)
let store = EKEventStore()

/// Hosts of the usual calls, and the word for the button.
let services: [(name: String, host: String)] = config.meetings.links.map { ($0.name, $0.host) } + [
    ("Meet", "meet.google.com"), ("Zoom", "zoom.us"), ("Teams", "teams.microsoft.com"), ("Teams", "teams.live.com"),
    ("Webex", "webex.com"), ("FaceTime", "facetime.apple.com"), ("Whereby", "whereby.com"), ("Jitsi", "meet.jit.si"),
]
let links = try! NSDataDetector(types: NSTextCheckingResult.CheckingType.link.rawValue)

func call(in event: EKEvent) -> (name: String, link: String)? {
    for text in [event.url?.absoluteString, event.location, event.notes].compactMap({ $0 }) {
        for match in links.matches(in: text, range: NSRange(text.startIndex..., in: text)) {
            guard let url = match.url, url.scheme == "https", let host = url.host?.lowercased(),
                  let service = services.first(where: { host == $0.host || host.hasSuffix("." + $0.host) }) else { continue }
            return (service.name, url.absoluteString)
        }
    }
    return nil
}

func hex(_ color: CGColor?) -> String {
    guard let rgb = color?.converted(to: CGColorSpace(name: CGColorSpace.sRGB)!, intent: .defaultIntent, options: nil)?.components, rgb.count >= 3 else { return "#0a84ff" }
    return "#" + rgb.prefix(3).map { String(format: "%02x", Int(($0 * 255).rounded())) }.joined()
}

/// The user's groups from config.json, matched on the calendar's or its account's name. Without groups every calendar
/// is in one.
let groups = config.meetings.calendars
func group(of calendar: EKCalendar) -> String? {
    if groups.isEmpty { return "All calendars" }
    let names = [calendar.title, calendar.source?.title ?? ""].map { $0.lowercased() }
    return groups.first { $0.include.contains { names.contains($0.lowercased()) } }?.name
}

let clock: DateFormatter = {
    let formatter = DateFormatter()
    formatter.locale = Locale(identifier: "en_US_POSIX")
    formatter.dateFormat = config.clock == "24h" ? "HH:mm" : "h:mm a"
    return formatter
}()

var lastSent = Data(), lastSentAt = Date.distantPast, lastLinks: [String: String]?
var announced = Set<String>()

func announce(_ event: EKEvent, number: Int, group: String, call: (name: String, link: String)?) {
    let minutes = max(1, Int((event.startDate.timeIntervalSinceNow / 60).rounded()))
    let place = event.location.flatMap { $0.contains("://") || $0.isEmpty ? nil : $0 } ?? call?.name ?? ""
    var note: [String: Any] = [
        "id": number, "kind": "meeting", "ms": 15000, "title": event.title ?? "Meeting", "text": "Starts in \(minutes) min",
        "details": [["Time", clock.string(from: event.startDate) + " to " + clock.string(from: event.endDate)], ["Calendar", group], ["Where", place]],
    ]
    if let call {
        note["badge"] = "video"
        note["join"] = number
        note["joinLabel"] = "Join " + call.name
    }
    if agent.isOurs { agent.push("notify", note) }
}

func update() {
    guard agent.hasPhone else { return }   // nobody would see it. When the phone is back, the next round is at most 20 s away
    let now = Date()
    let calendars = store.calendars(for: .event).filter { group(of: $0) != nil }
    var rows: [[String: Any]] = [], found: [String: String] = [:], used = Set<Int>()
    let events = calendars.isEmpty ? [] : store.events(matching: store.predicateForEvents(withStart: now.addingTimeInterval(-6 * 3600), end: now.addingTimeInterval(7 * 86400), calendars: calendars))
    let coming = events.filter { $0.endDate > now && $0.status != .canceled && $0.startDate != nil }.sorted { $0.startDate < $1.startDate }.prefix(60)
    for event in coming {
        let key = event.calendarItemIdentifier + "@\(Int(event.startDate.timeIntervalSince1970))"
        var id = number(for: key)
        while !used.insert(id).inserted { id = id % 900_000 + 1 }   // two meetings never share a number
        let group = group(of: event.calendar) ?? "", call = call(in: event)
        var row: [String: Any] = [
            "n": id, "title": String((event.title ?? "Busy").prefix(120)), "calendar": group, "colour": hex(event.calendar.cgColor), "allDay": event.isAllDay,
            "start": Int(event.startDate.timeIntervalSince1970 * 1000), "end": Int(event.endDate.timeIntervalSince1970 * 1000),
        ]
        if let call {
            row["join"] = call.name
            found[String(id)] = call.link
        }
        rows.append(row)
        let wait = event.startDate.timeIntervalSince(now)
        if config.meetings.minutesBefore > 0, !event.isAllDay, wait > 0, wait <= Double(config.meetings.minutesBefore) * 60 + 10, announced.insert(key).inserted {
            announce(event, number: id, group: group, call: call)
        }
    }
    if found != lastLinks, let data = try? JSONEncoder().encode(found) {
        lastLinks = found
        try? data.write(to: Files.meetingLinks, options: .atomic)
        try? FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: Files.meetingLinks.path)
    }
    // the order in which the groups are shown; one without events is still there
    let names = groups.isEmpty ? (calendars.isEmpty ? [] : ["All calendars"]) : groups.map(\.name)
    let value: [String: Any] = ["calendars": names, "events": rows]
    guard let data = try? JSONSerialization.data(withJSONObject: value, options: .sortedKeys) else { return }
    if data == lastSent && now.timeIntervalSince(lastSentAt) < 300 { return }   // again every 5 min, in case one got lost
    if agent.isOurs, agent.push("meetings", value) {
        lastSent = data
        lastSentAt = now
    }
}

store.requestFullAccessToEvents { allowed, _ in
    DispatchQueue.main.async {
        guard allowed else {
            log("no calendar access. Allow it in System Settings > Privacy & Security > Calendars, then run ./dekko install again.")
            exit(0)   // launchd starts it again only after a crash
        }
        log("reading the calendars")
        update()
        let timer = Timer.scheduledTimer(withTimeInterval: 20, repeats: true) { _ in update() }
        timer.tolerance = 3
        NotificationCenter.default.addObserver(forName: .EKEventStoreChanged, object: store, queue: .main) { _ in update() }
    }
}
RunLoop.main.run()
