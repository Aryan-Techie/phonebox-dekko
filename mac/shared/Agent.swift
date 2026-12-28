// What all three tools share: where Dekko keeps its files, its settings, and PhoneBox's local API.
import Foundation

enum Files {
    /// DEKKO_HOME lets the tests run everything in a folder of their own.
    static let home = URL(fileURLWithPath: ProcessInfo.processInfo.environment["DEKKO_HOME"]
        ?? NSHomeDirectory() + "/.local/share/dekko", isDirectory: true)
    static let config = home.appendingPathComponent("config.json")
    static let state = home.appendingPathComponent("state", isDirectory: true)
    static let meetingLinks = state.appendingPathComponent("meeting-links.json")
    static let recorderPid = state.appendingPathComponent("recorder.pid")
    static let mutedMicrophones = state.appendingPathComponent("muted-microphones.json")
    static let stopwatch = state.appendingPathComponent("stopwatch.json")

    /// "~/Movies" as a full path.
    static func expand(_ path: String) -> String { NSString(string: path).expandingTildeInPath }
}

/// config.json as the installer checked it: every value is there.
struct Config: Decodable {
    struct Item: Decodable {
        let id: String, name: String
        let app: String?, path: String?, run: String?, shortcut: String?   // one of these, or a url
        let url: String?, match: String?, browser: String?
    }
    struct Tiles: Decodable { let grid: [Item], dock: [Item]? }      // no dock: it shows the first page's
    struct Shortcuts: Decodable { let grid: [Item], dock: [Item], more: [Tiles]? }
    struct Controls: Decodable { let hideOutputs: [String], screenshot: String, screenshotFolder: String, focusShortcut: String? }
    struct Music: Decodable { let lyrics: Bool, openPage: Bool, coverSearch: String?, ignore: [String]?, always: [String]? }
    struct Standby: Decodable { let onLock: Bool, whenAway: Int, darkAfter: Int }
    struct Live: Decodable { let show: Bool, ignore: [String] }
    struct Tasks: Decodable { let lists: [String] }
    struct Agents: Decodable { let enabled: Bool, show: String, branch: String? }
    struct Recorder: Decodable { let enabled: Bool, folder: String, microphone: Bool }
    struct Meetings: Decodable {
        struct Group: Decodable { let name: String, include: [String] }
        struct Link: Decodable { let name: String, host: String }
        let enabled: Bool, calendars: [Group], minutesBefore: Int, links: [Link]
    }
    let phonebox: String, clock: String, browsers: [String]
    let shortcuts: Shortcuts, tasks: Tasks, controls: Controls, music: Music, standby: Standby, live: Live, recorder: Recorder, meetings: Meetings, agents: Agents?

    var items: [Item] { shortcuts.grid + shortcuts.dock + (shortcuts.more ?? []).flatMap { $0.grid + ($0.dock ?? []) } }

    static func load() -> Config {
        do { return try JSONDecoder().decode(Config.self, from: Data(contentsOf: Files.config)) }
        catch { fail("\(Files.config.path) cannot be read. Run ./dekko install again. (\(error.localizedDescription))") }
    }
}

/// PhoneBox on this Mac. Short waits: a helper must never hang because PhoneBox is not running.
struct Agent {
    let address: String
    /// Never through a proxy: what goes to PhoneBox is for this Mac only.
    private static let session: URLSession = {
        let settings = URLSessionConfiguration.ephemeral
        settings.connectionProxyDictionary = [:]
        return URLSession(configuration: settings)
    }()

    /// All of an answer, or nil. A request ends after `seconds` whatever comes, and when more comes than anybody would send:
    /// otherwise answers that drip would pile up, and one without an end would fill the memory.
    static func load(_ request: URLRequest, _ session: URLSession, seconds: Double, most: Int = 8_000_000) -> Data? {
        let answer = Answer(most: most), task = session.dataTask(with: request)
        task.delegate = answer
        task.resume()
        guard answer.done.wait(timeout: .now() + seconds) == .success else { task.cancel(); return nil }
        return answer.isGood ? answer.data : nil
    }

    private final class Answer: NSObject, URLSessionDataDelegate {
        let most: Int, done = DispatchSemaphore(value: 0)
        private(set) var data = Data(), isGood = false

        init(most: Int) { self.most = most }

        func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive part: Data) {
            if data.count + part.count > most { dataTask.cancel() } else { data.append(part) }
        }

        func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
            isGood = error == nil && (task.response as? HTTPURLResponse)?.statusCode == 200
            done.signal()
        }
    }

    @discardableResult
    func request(_ path: String, method: String = "GET", body: Data? = nil) -> Data? {
        guard let url = URL(string: address + "/api/" + path) else { return nil }
        var request = URLRequest(url: url, timeoutInterval: 3)
        request.httpMethod = method
        request.httpBody = body
        if body != nil { request.setValue("application/json", forHTTPHeaderField: "Content-Type") }
        return Agent.load(request, Agent.session, seconds: 4)
    }

    /// Whether PhoneBox runs for the user this runs for. There is one port for the whole Mac: with two people signed in, the
    /// PhoneBox that answers may be the other's, and so may the phone.
    var isOurs: Bool {
        guard let place = (json("info") as? [String: Any])?["configPath"] as? String else { return true }
        var about = stat()
        for path in [place, (place as NSString).deletingLastPathComponent] {
            if stat(path, &about) == 0 { return about.st_uid == getuid() }
            if errno != ENOENT { return false }   // in a home folder that is closed to us
        }
        return true
    }

    /// Whether somebody could see what is sent: a phone with PhoneBox's app, or a browser that was paired with it, such as an
    /// iPhone's or iPad's. PhoneBox keeps the two apart.
    var hasPhone: Bool {
        func anyIsHere(_ devices: Any?) -> Bool {
            let now = Date().timeIntervalSince1970 * 1000
            return (devices as? [[String: Any]] ?? []).contains { now - (($0["lastSeen"] as? Double) ?? 0) < 20_000 }
        }
        return anyIsHere(json("phones")) || anyIsHere((json("browsers") as? [String: Any])?["browsers"])
    }

    func json(_ path: String) -> Any? {
        request(path).flatMap { try? JSONSerialization.jsonObject(with: $0) }
    }

    /// Puts a value under one of Dekko's push keys. The pages read it from there.
    @discardableResult
    func push(_ key: String, _ value: Any) -> Bool {
        guard let body = try? JSONSerialization.data(withJSONObject: value, options: [.fragmentsAllowed, .sortedKeys]) else { return false }
        return request("push/dekko-" + key, method: "POST", body: body) != nil
    }
}

/// A small number that always stands for the same text. The phone can only send numbers, so tasks, meetings and sound
/// outputs go by one, and the real id never leaves the Mac.
func number(for text: String) -> Int {
    var hash: UInt32 = 5381
    for byte in text.utf8 { hash = (hash &* 33) ^ UInt32(byte) }
    return Int(hash % 900_000) + 1
}

func log(_ text: String) {
    FileHandle.standardError.write(Data("\(ISO8601DateFormatter().string(from: Date())) \(text)\n".utf8))
}

func fail(_ text: String) -> Never {
    FileHandle.standardError.write(Data((text + "\n").utf8))
    exit(1)
}

@discardableResult
func start(_ program: String, _ arguments: [String]) -> Process? {
    let process = Process()
    process.executableURL = URL(fileURLWithPath: program)
    process.arguments = arguments
    do { try process.run() } catch { log("\(program): \(error.localizedDescription)"); return nil }
    return process
}
