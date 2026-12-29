// What the phone hears about music. PhoneBox turns to the Music page when music starts, but not when a tap on the small
// island (pages/shared/island.js) set it going: that one is there to stay on the page one is on. helper/dekko_helper/music.py
// is the same for Windows and Linux.
import Foundation

struct Music {
    private static let gap = 10.0   // seconds of silence between two songs, or from a tap until the player plays
    private var quietSince: Double? = -Double.infinity, fromIsland = false, pausedAt = 0.0

    struct Said: Equatable { let music: Bool, opens: Bool, paused: Int }

    /// `now` in seconds. `tapped` says when the island was tapped last, and is asked only when music starts.
    mutating func look(isMusic: Bool, plays: Bool, now: Double, tapped: () -> Double) -> Said {
        if isMusic && plays {
            if let quietSince { fromIsland = now - tapped() < Music.gap || (fromIsland && now - quietSince < Music.gap) }
            quietSince = nil
            pausedAt = 0
        } else {
            if quietSince == nil {
                quietSince = now
                pausedAt = now
            }
            if !isMusic { pausedAt = 0 }
        }
        let going = quietSince == nil
        return Said(music: going, opens: going && !fromIsland, paused: Int(pausedAt * 1000))
    }
}
