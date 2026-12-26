// Commands of the user's own. A tap starts one and a hold ends it; the phone shows a dot while it runs, and how it ended.
//
// PhoneBox ends whatever it started after 20 seconds, so a command runs in a session of its own, beside a second
// `dekko-mac` that waits for it. That one holds a lock on a file with the command's id for as long: a lock is gone when
// its holder is, whatever happened to it.
import Foundation

private var wasStopped = false

enum Commands {
    private static func file(_ id: String, _ ending: String) -> String { Files.state.appendingPathComponent("run-\(id).\(ending)").path }

    private static func wholeFile(_ type: Int32) -> flock { flock(l_start: 0, l_len: 0, l_pid: 0, l_type: Int16(type), l_whence: Int16(SEEK_SET)) }

    /// The process that waits for this command, while it runs.
    private static func holder(_ id: String) -> pid_t? {
        let lock = open(file(id, "lock"), O_RDWR | O_CLOEXEC)
        guard lock >= 0 else { return nil }
        defer { close(lock) }
        var found = wholeFile(F_WRLCK)
        return fcntl(lock, F_GETLK, &found) == 0 && found.l_type == Int16(F_WRLCK) && found.l_pid > 1 ? found.l_pid : nil
    }

    static func isRunning(_ id: String) -> Bool { holder(id) != nil }

    static func start(_ id: String) {
        guard !isRunning(id), let me = Bundle.main.executablePath else { return }
        if spawn(me, ["run", id], ownSession: true) == nil { fail("The command could not be started.") }
    }

    /// Asks everything the command started to end, and after five seconds no longer asks.
    static func stop(_ id: String) {
        guard let runner = holder(id), case let group = getpgid(runner), group > 1 else { return }
        killpg(group, SIGTERM)
        for _ in 0..<50 where isRunning(id) { usleep(100_000) }
        if isRunning(id) { killpg(group, SIGKILL) }
    }

    /// Runs it and waits. `changed` is called when it has started and when it has ended.
    static func run(_ item: Config.Item, _ agent: Agent, changed: () -> Void) {
        guard let words = item.command else { fail("“\(item.name)” is not a command") }
        try? FileManager.default.createDirectory(at: Files.state, withIntermediateDirectories: true)
        let lock = open(file(item.id, "lock"), O_RDWR | O_CREAT | O_CLOEXEC, 0o600)
        var mine = wholeFile(F_WRLCK)
        guard lock >= 0, fcntl(lock, F_SETLK, &mine) == 0 else { return }   // it runs already
        signal(SIGTERM) { _ in wasStopped = true }   // meant for the command. This one still has to say that it ended
        changed()
        var status: Int32 = -1
        let output = open(file(item.id, "log"), O_RDWR | O_CREAT | O_TRUNC | O_CLOEXEC, 0o600)
        if let child = spawn(words[0], Array(words.dropFirst()), output: output) {
            let look = keepSmall(output)
            while waitpid(child, &status, 0) < 0, errno == EINTR {}
            look.cancel()
        }
        close(lock)
        if !wasStopped { agent.push("ran", ["id": item.id, "ok": status == 0]) }
        changed()
    }

    /// A command that runs for weeks would fill the disk with what it says. Beyond 5 MB only the last one stays: the end says why it failed.
    private static func keepSmall(_ log: Int32) -> DispatchSourceTimer {
        let look = DispatchSource.makeTimerSource(queue: .global(qos: .utility))
        look.schedule(deadline: .now() + 10, repeating: 10, leeway: .seconds(2))
        look.setEventHandler {
            var about = stat()
            guard fstat(log, &about) == 0, about.st_size > 5_000_000 else { return }
            var end = [UInt8](repeating: 0, count: 1_000_000)
            let count = pread(log, &end, end.count, about.st_size - off_t(end.count))
            guard count > 0 else { return }
            let first = (end[..<count].firstIndex(of: 10) ?? -1) + 1   // a whole line
            lseek(log, 0, SEEK_SET)   // the command shares this place in the file, and goes on writing behind the end
            _ = end[first..<count].withUnsafeBytes { write(log, $0.baseAddress, $0.count) }
            ftruncate(log, lseek(log, 0, SEEK_CUR))
        }
        look.resume()
        return look
    }

    private static func spawn(_ program: String, _ arguments: [String], output: Int32 = -1, ownSession: Bool = false) -> pid_t? {
        var actions: posix_spawn_file_actions_t?, attributes: posix_spawnattr_t?
        posix_spawn_file_actions_init(&actions)
        posix_spawnattr_init(&attributes)
        defer { posix_spawn_file_actions_destroy(&actions); posix_spawnattr_destroy(&attributes) }
        posix_spawn_file_actions_addopen(&actions, 0, "/dev/null", O_RDONLY, 0)
        if output >= 0 { posix_spawn_file_actions_adddup2(&actions, output, 1) } else { posix_spawn_file_actions_addopen(&actions, 1, "/dev/null", O_WRONLY, 0) }
        posix_spawn_file_actions_adddup2(&actions, 1, 2)
        posix_spawn_file_actions_addchdir_np(&actions, NSHomeDirectory())
        posix_spawnattr_setflags(&attributes, Int16(POSIX_SPAWN_CLOEXEC_DEFAULT | (ownSession ? POSIX_SPAWN_SETSID : 0)))
        let words = ([program] + arguments).map { strdup($0) } + [nil]
        defer { words.forEach { free($0) } }
        var pid: pid_t = 0
        return posix_spawn(&pid, program, &actions, &attributes, words, environ) == 0 ? pid : nil
    }
}

extension Config.Item {
    /// What runs for a "run" or a "shortcut". A command goes through the user's own shell as at login, so that it finds
    /// the programs it finds in the terminal.
    var command: [String]? {
        if let shortcut { return ["/usr/bin/shortcuts", "run", shortcut] }
        guard let run else { return nil }
        let shell = getpwuid(getuid()).flatMap { $0.pointee.pw_shell }.map { String(cString: $0) } ?? ""
        return [shell.isEmpty ? "/bin/zsh" : shell, "-lc", run]
    }
}
