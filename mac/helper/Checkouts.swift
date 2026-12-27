// Where an AI session works: the repository, its branch and the folder. Two sessions in two checkouts of one project look
// the same without them. Git is not started for this: .git says it all.
import Foundation

enum Checkouts {
    /// What is known of the folder of each session PhoneBox lists itself, by the number of its process. nil: no answer.
    static func every(_ agent: Agent, everywhere: Bool) -> [String: [String: String]]? {
        guard let work = agent.json("work") as? [String: Any] else { return nil }
        let processes = (work["sessions"] as? [[String: Any]] ?? []).compactMap { $0["pid"] as? Int }.compactMap { pid_t(exactly: $0) }
        return Dictionary(processes.compactMap { process in Sessions.folder(process).map { (String(process), about($0, everywhere: everywhere)) } }) { $1 }
    }

    static func about(_ place: String, home: String = NSHomeDirectory(), everywhere: Bool) -> [String: String] {
        var found = ["folder": place.hasPrefix(home + "/") ? "~" + place.dropFirst(home.count) : place]
        let reader = Reader(home: home, everywhere: everywhere)
        var folder = URL(fileURLWithPath: place, isDirectory: true).standardizedFileURL
        while folder.path != home, folder.path != "/" {      // a repository of all your settings is not the project
            var git = folder.appendingPathComponent(".git")
            if let there = reader.firstLine(git), there.hasPrefix("gitdir: ") {      // a worktree, or a submodule: the real one is elsewhere
                git = URL(fileURLWithPath: String(there.dropFirst(8)), relativeTo: folder).standardizedFileURL
            }
            if let head = reader.firstLine(git.appendingPathComponent("HEAD")) {
                found["repo"] = name(git, folder, reader)
                found["branch"] = branch(head)
                return found
            }
            folder.deleteLastPathComponent()
        }
        return found
    }

    /// A worktree has a folder with any name, and belongs to a repository with a better one.
    private static func name(_ git: URL, _ folder: URL, _ reader: Reader) -> String {
        guard let line = reader.firstLine(git.appendingPathComponent("commondir")) else { return folder.lastPathComponent }
        let common = URL(fileURLWithPath: line, relativeTo: URL(fileURLWithPath: git.path, isDirectory: true)).standardizedFileURL
        if common.lastPathComponent == ".git" { return common.deletingLastPathComponent().lastPathComponent }
        return common.pathExtension == "git" ? common.deletingPathExtension().lastPathComponent : common.lastPathComponent
    }

    private static func branch(_ head: String) -> String? {
        if head.hasPrefix("ref: refs/heads/") {
            let name = head.dropFirst(16)
            return name == ".invalid" ? nil : String(name.prefix(120))      // so says a repository that keeps its branches in tables
        }
        return [40, 64].contains(head.count) && head.allSatisfy("0123456789abcdef".contains) ? String(head.prefix(7)) : nil
    }

    /// macOS asks the user before anything reads their documents, another disk or what belongs to other apps. That question
    /// must not come out of nowhere, so those places are read only for somebody who wants it.
    struct Reader {
        let home: String, everywhere: Bool

        func mayRead(_ path: String) -> Bool {
            everywhere || !(["Documents", "Desktop", "Downloads", "Library"].map { home + "/" + $0 } + ["/Volumes", "/Network"])
                .contains { (path.lowercased() + "/").hasPrefix($0.lowercased() + "/") }
        }

        /// nil when there is no such file, or nothing in it.
        func firstLine(_ file: URL) -> String? {
            guard mayRead(file.path), mayRead(file.resolvingSymlinksInPath().path) else { return nil }
            var about = stat()
            guard stat(file.path, &about) == 0, about.st_mode & S_IFMT == S_IFREG, let handle = try? FileHandle(forReadingFrom: file) else { return nil }
            defer { try? handle.close() }
            guard let data = try? handle.read(upToCount: 4096) else { return nil }
            let line = String(decoding: data, as: UTF8.self).components(separatedBy: "\n")[0].trimmingCharacters(in: .whitespacesAndNewlines)
            return line.isEmpty ? nil : line
        }
    }
}
