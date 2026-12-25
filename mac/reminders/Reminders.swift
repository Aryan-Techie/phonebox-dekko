// Reminders as the Tasks page wants them, and the changes a tap asks for. None of it needs access to the user's own, so the
// tests try it with reminders they make up.
import EventKit

let days: Calendar = {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = .autoupdatingCurrent
    return calendar
}()

private func format(_ pattern: String) -> DateFormatter {
    let formatter = DateFormatter()
    formatter.locale = Locale(identifier: "en_US_POSIX")
    formatter.calendar = days
    formatter.timeZone = .autoupdatingCurrent
    formatter.dateFormat = pattern
    return formatter
}
private let dayText = format("yyyy-MM-dd"), momentText = format("yyyy-MM-dd'T'HH:mm:ss")

/// 2026-12-25, or 2026-12-25T09:30:00 if it has a time, both as the clock on the wall says it.
func due(_ reminder: EKReminder) -> String? {
    guard var parts = reminder.dueDateComponents else { return nil }
    let timed = parts.hour != nil
    if !timed { parts.timeZone = nil }      // a whole day is the same day everywhere
    return days.date(from: parts).map((timed ? momentText : dayText).string)
}

func again(_ reminder: EKReminder) -> String {
    guard let rule = reminder.recurrenceRules?.first else { return "" }
    let unit = switch rule.frequency { case .daily: "day"; case .weekly: "week"; case .monthly: "month"; case .yearly: "year"; @unknown default: "time" }
    return rule.interval > 1 ? "every \(rule.interval) \(unit)s" : "every \(unit)"
}

/// Reminders has high, medium and low, which are 1 to 4, 5 and 6 to 9 in here, and 0 for none. The page has 1 to 4.
func level(_ priority: Int) -> Int { priority == 0 ? 4 : priority < 5 ? 1 : priority == 5 ? 2 : 3 }

func hex(_ color: CGColor?) -> String {
    guard let rgb = color?.converted(to: CGColorSpace(name: CGColorSpace.sRGB)!, intent: .defaultIntent, options: nil)?.components, rgb.count >= 3 else { return "#0a84ff" }
    return "#" + rgb.prefix(3).map { String(format: "%02x", Int((min(max($0, 0), 1) * 255).rounded())) }.joined()
}

func row(_ reminder: EKReminder, number: Int) -> [String: Any] {
    let note = (reminder.notes ?? "").trimmingCharacters(in: .whitespacesAndNewlines).components(separatedBy: .newlines)[0]
    return [
        "n": number, "text": String((reminder.title ?? "").prefix(300)), "note": String(note.prefix(140)), "priority": level(reminder.priority), "due": due(reminder) ?? NSNull(),
        "again": again(reminder), "project": reminder.calendar?.title ?? "", "colour": hex(reminder.calendar?.cgColor), "labels": [String](), "child": false,
    ]
}

/// Those for today or from before, by time and priority; and those without a date, the oldest first.
func sorted(_ reminders: [EKReminder], today: Date = Date()) -> (today: [EKReminder], undated: [EKReminder]) {
    let end = dayText.string(from: today) + "T99", dated = reminders.compactMap { one in due(one).map { (day: $0, one) } }
    return (dated.filter { $0.day < end }.sorted { ($0.day, level($0.1.priority)) < ($1.day, level($1.1.priority)) }.map(\.1),
            reminders.filter { $0.dueDateComponents == nil }.sorted { ($0.creationDate ?? .distantPast) < ($1.creationDate ?? .distantPast) })
}

// ---- changes

/// Weekend and next week are the coming Saturday and Monday, never today.
func targetDay(_ what: String, from today: Date) -> Date? {
    let weekday = (days.component(.weekday, from: today) + 5) % 7      // Monday is 0
    let ahead = switch what { case "today": 0; case "tomorrow": 1; case "weekend": weekday == 5 ? 7 : (12 - weekday) % 7; case "next-week": 7 - weekday; default: -1 }
    return ahead < 0 ? nil : days.date(byAdding: .day, value: ahead, to: today)
}

/// Another day, at the time it has. Reminders rings by an alarm with a moment of its own, so that one moves along.
func move(_ reminder: EKReminder, to day: Date?) {
    let old = reminder.dueDateComponents, before = old.flatMap(days.date)
    let bells = (reminder.alarms ?? []).filter { $0.absoluteDate != nil }
    bells.forEach(reminder.removeAlarm)
    guard let day else {
        reminder.startDateComponents = nil
        reminder.dueDateComponents = nil
        return
    }
    var parts = days.dateComponents([.year, .month, .day], from: day)
    if old?.hour != nil, let before {
        let time = days.dateComponents([.hour, .minute, .second], from: before)
        (parts.hour, parts.minute, parts.second) = (time.hour, time.minute, time.second)
        if old?.timeZone != nil { parts.timeZone = days.timeZone }
    }
    if reminder.startDateComponents != nil { reminder.startDateComponents = parts }
    reminder.dueDateComponents = parts
    guard let before, let after = days.date(from: parts) else { return }
    for bell in bells { reminder.addAlarm(EKAlarm(absoluteDate: after.addingTimeInterval(bell.absoluteDate!.timeIntervalSince(before)))) }
}

/// False if there is no such change.
func change(_ reminder: EKReminder, _ what: String, today: Date = Date()) -> Bool {
    switch what {
    case "done": reminder.isCompleted = true
    case "p1": reminder.priority = 1
    case "p2": reminder.priority = 5
    case "p3": reminder.priority = 9
    case "p4": reminder.priority = 0
    case "no-date": move(reminder, to: nil)
    default:
        guard let day = targetDay(what, from: today) else { return false }
        move(reminder, to: day)
    }
    return true
}
