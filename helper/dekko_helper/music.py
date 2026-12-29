"""What the phone hears about music. PhoneBox turns to the Music page when music starts, but not when a tap on the small
island (pages/shared/island.js) set it going: that one is there to stay on the page one is on. mac/helper/Music.swift is the
same for the Mac."""

GAP = 10      # seconds of silence between two songs, or from a tap until the player plays


class Music:
    def __init__(self):
        self.quiet_since, self.from_island, self.paused_at = float("-inf"), False, 0

    def look(self, is_music, plays, now, tapped):
        """`now` in seconds. `tapped()` says when the island was tapped last, and is asked only when music starts."""
        if is_music and plays:
            if self.quiet_since is not None:
                self.from_island = now - tapped() < GAP or (self.from_island and now - self.quiet_since < GAP)
            self.quiet_since, self.paused_at = None, 0
        else:
            if self.quiet_since is None:
                self.quiet_since = self.paused_at = now
            if not is_music:
                self.paused_at = 0
        going = self.quiet_since is None
        return {"music": going, "open-music": going and not self.from_island, "paused": int(self.paused_at * 1000)}
