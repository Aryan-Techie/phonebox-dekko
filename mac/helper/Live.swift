// Is a microphone or camera in use? The same facts as the dots in the menu bar, asked of Core Audio and Core Media IO:
// nothing is recorded, and no permission is needed.
import CoreAudio
import CoreMediaIO
import Foundation

enum Live {
    struct Now: Equatable {
        var microphone: [String] = [], camera = false, muted = false, canMute = false
        var inUse: Bool { camera || !microphone.isEmpty }
        var value: [String: Any] { ["microphone": microphone, "camera": camera, "muted": muted, "canMute": canMute] }
    }

    /// `ignored` are parts of names of apps that may listen without a light, such as one for dictation.
    static func look(ignored: [String]) -> Now {
        var now = Now(microphone: listening(ignored), camera: cameraRuns())
        guard !now.microphone.isEmpty else { return now }
        let inputs = Sound.inputsInUse()
        now.canMute = !inputs.isEmpty && inputs.allSatisfy(Sound.canMute)
        now.muted = now.canMute && inputs.allSatisfy(Sound.isMuted)
        return now
    }

    // MARK: microphone

    /// What Core Audio calls a process, and the app it belongs to. To ask one whether it listens takes half a millisecond,
    /// and most belong to macOS, so those are not asked again.
    private static var apps: [AudioObjectID: String?] = [:]

    /// The apps that listen, by name. Only macOS 14.2 and later can say which they are.
    private static func listening(_ ignored: [String]) -> [String] {
        guard #available(macOS 14.2, *), !Sound.inputsInUse().isEmpty else { return [] }
        let processes = Sound.objects(kAudioHardwarePropertyProcessObjectList)
        apps = Dictionary(uniqueKeysWithValues: processes.map { process in
            (process, apps[process] ?? Sound.read(process, kAudioProcessPropertyPID, pid_t(0)).flatMap { appName(path(of: $0)) })
        })
        let names = processes.compactMap { process -> String? in
            guard let name = apps[process] ?? nil, !ignored.contains(where: name.localizedCaseInsensitiveContains),
                  Sound.read(process, kAudioProcessPropertyIsRunningInput, UInt32(0)) == 1 else { return nil }
            return name
        }
        return Set(names).sorted()
    }

    /// Where the programs are that make a sound right now.
    static func playing() -> [String] {
        guard #available(macOS 14.2, *) else { return [] }
        return Sound.objects(kAudioHardwarePropertyProcessObjectList).filter { Sound.read($0, kAudioProcessPropertyIsRunningOutput, UInt32(0)) == 1 }
            .compactMap { Sound.read($0, kAudioProcessPropertyPID, pid_t(0)).map(path) }
    }

    private static func path(of pid: pid_t) -> String {
        var text = [CChar](repeating: 0, count: 4 * Int(MAXPATHLEN))
        return proc_pidpath(pid, &text, UInt32(text.count)) > 0 ? String(cString: text) : ""
    }

    /// "/Applications/Zoom.app/Contents/Helpers/x" is Zoom. macOS listens with services of its own, for "Hey Siri" for
    /// example, and shows no dot for them either.
    static func appName(_ path: String) -> String? {
        if path.contains("com.apple.WebKit.") { return "Safari" }   // these two record in processes that belong to macOS
        if path.hasSuffix("/replayd") { return "Screen recording" }
        if ["/System/Library/", "/usr/libexec/", "/usr/sbin/"].contains(where: path.hasPrefix) || path.isEmpty { return nil }
        let parts = path.split(separator: "/")
        if let app = parts.first(where: { $0.hasSuffix(".app") }) { return String(app.dropLast(4)) }
        return parts.last.map(String.init)
    }

    // MARK: camera

    private static func cameraRuns() -> Bool {
        func place(_ selector: Int) -> CMIOObjectPropertyAddress {
            CMIOObjectPropertyAddress(mSelector: CMIOObjectPropertySelector(selector), mScope: CMIOObjectPropertyScope(kCMIOObjectPropertyScopeGlobal),
                                      mElement: CMIOObjectPropertyElement(kCMIOObjectPropertyElementMain))
        }
        let system = CMIOObjectID(kCMIOObjectSystemObject)
        var devices = place(kCMIOHardwarePropertyDevices), size: UInt32 = 0, used: UInt32 = 0
        guard CMIOObjectGetPropertyDataSize(system, &devices, 0, nil, &size) == noErr, size > 0 else { return false }
        var cameras = [CMIOObjectID](repeating: 0, count: Int(size) / MemoryLayout<CMIOObjectID>.size)
        guard CMIOObjectGetPropertyData(system, &devices, 0, nil, size, &used, &cameras) == noErr else { return false }
        return cameras.contains { camera in
            var running = place(kCMIODevicePropertyDeviceIsRunningSomewhere), on: UInt32 = 0
            return CMIOObjectGetPropertyData(camera, &running, 0, nil, UInt32(MemoryLayout<UInt32>.size), &used, &on) == noErr && on != 0
        }
    }

    // MARK: mute

    /// Mutes every microphone in use, for all apps at once, or gives the sound back. What was muted is written down, so
    /// that the watcher can give it back when the last app stops listening: the next call never starts muted.
    static func toggleMute() {
        let inputs = Sound.inputsInUse().filter(Sound.canMute)
        if inputs.isEmpty || inputs.allSatisfy(Sound.isMuted) { return unmute(also: inputs) }
        let before = muted()
        let levels = inputs.map { (Sound.uid($0), Sound.mute($0)) }
        let all = before.merging(levels) { first, _ in first }   // muted twice: the level from before the first time counts
        try? JSONEncoder().encode(all).write(to: Files.mutedMicrophones)
    }

    /// One that was unplugged in the meantime stays on the list: it is still muted when it comes back.
    static func unmute(also others: [AudioObjectID] = []) {
        var left = muted()
        for input in Sound.inputs() {
            if let level = left.removeValue(forKey: Sound.uid(input)) { Sound.unmute(input, level: level) }
            else if others.contains(input), Sound.isMuted(input) { Sound.unmute(input, level: 1) }   // muted by something else, but the tap says on
        }
        if left.isEmpty { try? FileManager.default.removeItem(at: Files.mutedMicrophones) }
        else { try? JSONEncoder().encode(left).write(to: Files.mutedMicrophones) }
    }

    /// The microphones Dekko muted, with their level from before.
    static func muted() -> [String: Float32] {
        (try? Data(contentsOf: Files.mutedMicrophones)).flatMap { try? JSONDecoder().decode([String: Float32].self, from: $0) } ?? [:]
    }
}
