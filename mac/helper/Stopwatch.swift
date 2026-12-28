// The stopwatch belongs to dekko_stopwatch.py. The helper only wants to know whether it counts right now.
import Foundation

enum Stopwatch {
    /// That program looks every ten seconds, so a time nobody looked at for a minute is from before. (The helper for Linux
    /// and Windows has the same function.)
    static func runs(_ state: Data?, now: Double = Date().timeIntervalSince1970) -> Bool {
        guard let state = state.flatMap({ try? JSONSerialization.jsonObject(with: $0) }) as? [String: Any], let seen = state["seen"] as? Double,
              let since = (state["session"] as? [String: Any])?["since"] as? Double else { return false }
        return since > 0 && now - seen < 60
    }
}
