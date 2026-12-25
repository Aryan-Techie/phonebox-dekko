// Reminders made up here, never the user's own: what the page gets to see of them, and what a tap changes.
import EventKit

let store = EKEventStore()
var failed = 0
func expect<T: Equatable>(_ got: T, _ wanted: T, line: Int = #line) {
    if got != wanted { print("line \(line): \(got) is not \(wanted)"); failed += 1 }
}

func reminder(_ title: String, _ year: Int? = nil, _ month: Int = 0, _ day: Int = 0, at time: (Int, Int)? = nil, zone: String? = nil) -> EKReminder {
    let one = EKReminder(eventStore: store)
    one.title = title
    if let year { one.dueDateComponents = DateComponents(timeZone: zone.flatMap { TimeZone(identifier: $0) }, year: year, month: month, day: day, hour: time?.0, minute: time?.1) }
    return one
}
func date(_ year: Int, _ month: Int, _ day: Int, _ hour: Int = 0, _ minute: Int = 0) -> Date { days.date(from: DateComponents(year: year, month: month, day: day, hour: hour, minute: minute))! }

let friday = date(2026, 12, 25, 10)

// what is shown
let paint = reminder("Paint", 2026, 12, 25), call = reminder("Call", 2026, 12, 25, at: (9, 30)), late = reminder("Late", 2026, 12, 20), later = reminder("Later", 2026, 12, 26)
let some = reminder("Some day"), urgent = reminder("Urgent", 2026, 12, 25)
urgent.priority = 1
expect(due(paint), "2026-12-25")
expect(due(call), "2026-12-25T09:30:00")
expect(due(some), nil)
expect(sorted([some, later, call, paint, late, urgent], today: friday).today.map { $0.title ?? "" }, ["Late", "Urgent", "Paint", "Call"])
expect(sorted([some, later, call], today: friday).undated.map { $0.title ?? "" }, ["Some day"])
expect([0, 1, 4, 5, 6, 9].map(level), [4, 1, 1, 2, 3, 3])
late.notes = "  First line\nsecond"
late.addRecurrenceRule(EKRecurrenceRule(recurrenceWith: .weekly, interval: 2, end: nil))
expect(row(late, number: 7)["note"] as? String, "First line")
expect(row(late, number: 7)["again"] as? String, "every 2 weeks")
expect(row(some, number: 8)["due"] is NSNull, true)
expect(JSONSerialization.isValidJSONObject(row(some, number: 8)), true)

// nine o'clock in Auckland is another time here, and perhaps another day
let far = reminder("Far", 2026, 12, 25, at: (9, 0), zone: "Pacific/Auckland"), here = reminder("Here")
here.dueDateComponents = days.dateComponents([.year, .month, .day, .hour, .minute], from: days.date(from: far.dueDateComponents!)!)
expect(due(far), due(here))
expect(ISO8601DateFormatter().string(from: days.date(from: far.dueDateComponents!)!), "2026-12-24T20:00:00Z")

// the days a move goes to
let names = ["today", "tomorrow", "weekend", "next-week"]
func goals(_ day: Date) -> [String?] {
    names.map { name in
        let one = reminder("x")
        move(one, to: targetDay(name, from: day))
        return due(one)
    }
}
expect(goals(friday), ["2026-12-25", "2026-12-26", "2026-12-26", "2026-12-28"])
expect(goals(date(2026, 12, 26)), ["2026-12-26", "2026-12-27", "2027-01-02", "2026-12-28"])      // from a Saturday
expect(goals(date(2026, 12, 27)), ["2026-12-27", "2026-12-28", "2027-01-02", "2026-12-28"])      // from a Sunday
expect(goals(date(2026, 12, 28)), ["2026-12-28", "2026-12-29", "2027-01-02", "2027-01-04"])      // from a Monday
expect(targetDay("rm", from: friday), nil)

// a move keeps the time, and the bell rings on the new day, as long before as it did
call.addAlarm(EKAlarm(absoluteDate: date(2026, 12, 25, 9, 15)))
call.addAlarm(EKAlarm(relativeOffset: -60))
expect(change(call, "next-week", today: friday), true)
expect(due(call), "2026-12-28T09:30:00")
expect(call.alarms?.compactMap(\.absoluteDate) ?? [], [date(2026, 12, 28, 9, 15)])
expect(call.alarms?.count, 2)
expect(change(call, "no-date"), true)
expect(due(call), nil)
expect(call.alarms?.compactMap(\.absoluteDate).count, 0)
expect(change(some, "tomorrow", today: friday), true)
expect(due(some), "2026-12-26")
expect(change(far, "today", today: friday), true)
expect(due(far)?.prefix(10), "2026-12-25")

// priorities and ticks
for (word, value) in [("p1", 1), ("p2", 2), ("p3", 3), ("p4", 4)] {
    expect(change(paint, word), true)
    expect(level(paint.priority), value)
}
expect(paint.isCompleted, false)
expect(change(paint, "done"), true)
expect(paint.isCompleted, true)
expect(change(paint, "everything"), false)

exit(failed == 0 ? 0 : 1)
