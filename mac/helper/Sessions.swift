// The window an AI session runs in. The phone sends the number of the session's process, and only one that PhoneBox lists
// itself is looked for.
import AppKit

enum Sessions {
    static func show(_ number: Int, _ agent: Agent) {
        guard let data = agent.request("work"), let work = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              (work["sessions"] as? [[String: Any]] ?? []).contains(where: { $0["pid"] as? Int == number }), let process = pid_t(exactly: number)
        else { fail("There is no AI session \(number).") }
        if bringToFront(process) { return }
        for viewer in viewers(of: process) where bringToFront(viewer) { return }
        fail("No window shows this session.")
    }

    /// The app that started what started … this process, and in it the tab, where it can be asked for one.
    private static func bringToFront(_ process: pid_t) -> Bool {
        var one = process, seen = Set<pid_t>()
        while one > 1, seen.insert(one).inserted, let about = info(one) {
            let server = name(about).hasPrefix("iTermServer")      // iTerm keeps its sessions in a program that nothing started
            if let app = server ? NSRunningApplication.runningApplications(withBundleIdentifier: iTerm).first : NSRunningApplication(processIdentifier: one),
               app.activationPolicy == .regular, let url = app.bundleURL {
                if let terminal = info(process).flatMap(terminal) { selectTab(terminal, in: app.bundleIdentifier) }
                let several = NSWorkspace.shared.runningApplications.filter { $0.bundleURL == url }.count > 1
                let window = several ? nil : folder(process).flatMap { Editors.window(with: $0, in: app) }
                if several { app.activate() } else { start("/usr/bin/open", ["-a", url.path] + [window].compactMap { $0 })?.waitUntilExit() }      // open also brings back a window in the Dock
                return true
            }
            one = pid_t(about.pbi_ppid)
        }
        return false
    }

    private static let iTerm = "com.googlecode.iterm2"

    private static func selectTab(_ terminal: String, in app: String?) {
        if app == "com.apple.Terminal" {
            Script.run("""
                tell application id "com.apple.Terminal" to repeat with w in windows
                    repeat with t in tabs of w
                        if tty of t is \(Script.quoted(terminal)) then
                            set selected of t to true
                            set index of w to 1
                            return
                        end if
                    end repeat
                end repeat
                """, seconds: 3)
        } else if app == iTerm {
            Script.run("""
                tell application id "\(iTerm)" to repeat with w in windows
                    repeat with t in tabs of w
                        repeat with s in sessions of t
                            if tty of s is \(Script.quoted(terminal)) then
                                select w
                                tell t to select
                                tell s to select
                                return
                            end if
                        end repeat
                    end repeat
                end repeat
                """, seconds: 3)
        }
    }

    // MARK: - tmux and herdr

    /// These keep sessions in a program of their own, away from any window, and leave a pane's number in its environment.
    /// They are asked to show that pane. What they give back are the programs that show it, each in some window.
    private static func viewers(of process: pid_t) -> [pid_t] {
        let values = environment(process)
        if let pane = values["TMUX_PANE"], let socket = values["TMUX"]?.split(separator: ",").first, let tmux = program("tmux") {
            func ask(_ words: String...) -> [[String]] { output(tmux, ["-S", String(socket)] + words).split(separator: "\n").map { $0.components(separatedBy: " ") } }
            guard let session = ask("display-message", "-p", "-t", pane, "#{session_id}").first?.first else { return [] }
            _ = ask("select-window", "-t", pane, ";", "select-pane", "-t", pane)
            let all = ask("list-clients", "-F", "#{client_activity} #{client_pid} #{session_id} #{client_name}").filter { $0.count > 3 }.sorted { $0[0] > $1[0] }
            let mine = all.filter { $0[2] == session }
            if mine.isEmpty, let last = all.first { _ = ask("switch-client", "-c", last[3], "-t", pane) }      // it shows another session: let it show this one
            return (mine.isEmpty ? Array(all.prefix(1)) : mine).compactMap { pid_t($0[1]) }
        }
        if let pane = values["HERDR_PANE_ID"], let socket = values["HERDR_SOCKET_PATH"], let herdr = program("herdr") {
            let there = ["HERDR_SOCKET_PATH": socket]
            if !output(herdr, ["agent", "focus", pane], there).contains("\"result\""), let tab = values["HERDR_TAB_ID"] {      // it does not take this program for an agent
                _ = output(herdr, ["tab", "focus", tab], there)
            }
            return everything().filter { name($0) == "herdr" && $0.pbi_ppid > 1 }.sorted { $0.pbi_start_tvsec > $1.pbi_start_tvsec }.map { pid_t($0.pbi_pid) }
                .filter { herdrShows($0, socket) }
        }
        return []
    }

    /// A herdr with a name keeps its socket in sessions/NAME, and whoever looks at it was started with that name.
    private static func herdrShows(_ viewer: pid_t, _ socket: String) -> Bool {
        let folders = socket.components(separatedBy: "/"), words = texts(viewer), values = environment(viewer)
        if let own = values["HERDR_SOCKET_PATH"] { return own == socket }
        let named = words.contains("--session") || words.contains("attach")
        return folders.dropLast(2).last == "sessions" ? named && words.contains(folders[folders.count - 2]) : !named
    }

    private static func program(_ name: String) -> String? {
        ((ProcessInfo.processInfo.environment["PATH"] ?? "").components(separatedBy: ":") + ["~/.local/bin", "/opt/homebrew/bin", "/usr/local/bin", "~/.cargo/bin", "/run/current-system/sw/bin"])
            .map { Files.expand($0 + "/" + name) }
            .first(where: FileManager.default.isExecutableFile)
    }

    private static func output(_ program: String, _ words: [String], _ more: [String: String] = [:]) -> String {
        let process = Process(), pipe = Pipe()
        process.executableURL = URL(fileURLWithPath: program)
        process.arguments = words
        process.environment = ProcessInfo.processInfo.environment.merging(more) { $1 }
        process.standardOutput = pipe
        process.standardError = FileHandle.nullDevice
        do { try process.run() } catch { return "" }
        DispatchQueue.global().asyncAfter(deadline: .now() + 3) { if process.isRunning { process.terminate() } }
        return String(decoding: pipe.fileHandleForReading.readDataToEndOfFile(), as: UTF8.self)
    }

    // MARK: - processes

    /// Terminals start a shell through `login`, which belongs to root. macOS tells others only the short version about it:
    /// enough to get past it to the window.
    private static func info(_ process: pid_t) -> proc_bsdinfo? {
        var about = proc_bsdinfo(), little = proc_bsdshortinfo()
        let size = Int32(MemoryLayout<proc_bsdinfo>.size), less = Int32(MemoryLayout<proc_bsdshortinfo>.size)
        if proc_pidinfo(process, PROC_PIDTBSDINFO, 0, &about, size) == size { return about }
        guard proc_pidinfo(process, PROC_PIDT_SHORTBSDINFO, 0, &little, less) == less else { return nil }
        about = proc_bsdinfo()
        about.pbi_pid = little.pbsi_pid
        about.pbi_ppid = little.pbsi_ppid
        about.pbi_uid = little.pbsi_uid
        about.pbi_comm = little.pbsi_comm
        return about
    }

    private static func everything() -> [proc_bsdinfo] {
        var all = [pid_t](repeating: 0, count: Int(proc_listallpids(nil, 0)) + 64)
        let count = proc_listallpids(&all, Int32(all.count * MemoryLayout<pid_t>.size))
        return all.prefix(Int(max(0, count))).compactMap(info).filter { $0.pbi_uid == getuid() }
    }

    private static func name(_ about: proc_bsdinfo) -> String {
        withUnsafeBytes(of: about.pbi_name) { long in
            withUnsafeBytes(of: about.pbi_comm) { short in String(decoding: (long.first == 0 ? short : long).prefix { $0 != 0 }, as: UTF8.self) }
        }
    }

    private static func terminal(_ about: proc_bsdinfo) -> String? {
        about.e_tdev == UInt32.max || about.e_tdev == 0 ? nil : devname(dev_t(bitPattern: about.e_tdev), S_IFCHR).map { "/dev/" + String(cString: $0) }
    }

    /// The folder it works in.
    private static func folder(_ process: pid_t) -> String? {
        var about = proc_vnodepathinfo()
        let size = Int32(MemoryLayout<proc_vnodepathinfo>.size)
        guard proc_pidinfo(process, PROC_PIDVNODEPATHINFO, 0, &about, size) == size else { return nil }
        return withUnsafeBytes(of: about.pvi_cdir.vip_path) { String(decoding: $0.prefix { $0 != 0 }, as: UTF8.self) }
    }

    /// macOS gives one block: how many arguments, the program, the arguments, the environment.
    static func texts(_ process: pid_t) -> [String] {
        var what = [CTL_KERN, KERN_PROCARGS2, process], size = 0
        guard sysctl(&what, 3, nil, &size, nil, 0) == 0, size > 4 else { return [] }
        var bytes = [UInt8](repeating: 0, count: size)
        guard sysctl(&what, 3, &bytes, &size, nil, 0) == 0, size > 4 else { return [] }
        return bytes[4..<size].split(separator: 0).map { String(decoding: $0, as: UTF8.self) }
    }

    /// The last with a name counts: an argument may look like one as well.
    private static func environment(_ process: pid_t) -> [String: String] {
        Dictionary(texts(process).compactMap { text in text.firstIndex(of: "=").map { (String(text[..<$0]), String(text[text.index(after: $0)...])) } }) { $1 }
    }
}
