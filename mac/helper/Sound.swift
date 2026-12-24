// The Mac's sound outputs, its volume and its microphones, straight from Core Audio.
import AudioToolbox
import CoreAudio
import Foundation
import IOKit.ps

enum Sound {
    struct Output { let device: AudioObjectID, uid: String, name: String, transport: UInt32 }

    private static let system = AudioObjectID(kAudioObjectSystemObject)

    static func address(_ selector: AudioObjectPropertySelector, _ scope: AudioObjectPropertyScope = kAudioObjectPropertyScopeGlobal) -> AudioObjectPropertyAddress {
        AudioObjectPropertyAddress(mSelector: selector, mScope: scope, mElement: kAudioObjectPropertyElementMain)
    }

    static func read<Value: BitwiseCopyable>(_ object: AudioObjectID, _ selector: AudioObjectPropertySelector, _ start: Value,
                                    _ scope: AudioObjectPropertyScope = kAudioObjectPropertyScopeGlobal) -> Value? {
        var place = address(selector, scope), value = start, size = UInt32(MemoryLayout<Value>.size)
        return AudioObjectGetPropertyData(object, &place, 0, nil, &size, &value) == noErr ? value : nil
    }

    private static func text(_ object: AudioObjectID, _ selector: AudioObjectPropertySelector) -> String {
        var place = address(selector), value: Unmanaged<CFString>?, size = UInt32(MemoryLayout<Unmanaged<CFString>?>.size)
        guard AudioObjectGetPropertyData(object, &place, 0, nil, &size, &value) == noErr else { return "" }
        return value?.takeRetainedValue() as String? ?? ""
    }

    /// Core Audio's list of its devices, or of the processes that use them.
    static func objects(_ selector: AudioObjectPropertySelector) -> [AudioObjectID] {
        var place = address(selector), size: UInt32 = 0
        guard AudioObjectGetPropertyDataSize(system, &place, 0, nil, &size) == noErr, size > 0 else { return [] }
        var found = [AudioObjectID](repeating: 0, count: Int(size) / MemoryLayout<AudioObjectID>.size)
        guard AudioObjectGetPropertyData(system, &place, 0, nil, &size, &found) == noErr else { return [] }
        return Array(found.prefix(Int(size) / MemoryLayout<AudioObjectID>.size))   // one may have gone in between
    }

    private static func has(_ device: AudioObjectID, streams scope: AudioObjectPropertyScope) -> Bool {
        var streams = address(kAudioDevicePropertyStreams, scope), bytes: UInt32 = 0
        return AudioObjectGetPropertyDataSize(device, &streams, 0, nil, &bytes) == noErr && bytes > 0
    }

    static func outputs() -> [Output] {
        objects(kAudioHardwarePropertyDevices).compactMap { device in
            guard has(device, streams: kAudioObjectPropertyScopeOutput), read(device, kAudioDevicePropertyIsHidden, UInt32(0)) != 1 else { return nil }
            return Output(device: device, uid: uid(device), name: text(device, kAudioObjectPropertyName),
                          transport: read(device, kAudioDevicePropertyTransportType, UInt32(0)) ?? 0)
        }
    }

    static func uid(_ device: AudioObjectID) -> String { text(device, kAudioDevicePropertyDeviceUID) }

    static var current: AudioObjectID { read(system, kAudioHardwarePropertyDefaultOutputDevice, AudioObjectID(0)) ?? 0 }

    static func choose(_ wanted: Int) {
        guard let output = outputs().first(where: { number(for: $0.uid) == wanted }) else { return log("no sound output \(wanted)") }
        var place = address(kAudioHardwarePropertyDefaultOutputDevice), device = output.device
        let status = AudioObjectSetPropertyData(system, &place, 0, nil, UInt32(MemoryLayout<AudioObjectID>.size), &device)
        if status != noErr { log("sound output: error \(status)") }
    }

    static func setVolume(_ percent: Int) {
        let device = current
        var volume = Float32(max(0, min(100, percent))) / 100, muted: UInt32 = 0
        var level = address(kAudioHardwareServiceDeviceProperty_VirtualMainVolume, kAudioObjectPropertyScopeOutput)
        let status = AudioObjectSetPropertyData(device, &level, 0, nil, UInt32(MemoryLayout<Float32>.size), &volume)
        if status != noErr { log("volume: error \(status)") }   // some monitors have no volume of their own
        var mute = address(kAudioDevicePropertyMute, kAudioObjectPropertyScopeOutput)
        if percent > 0, AudioObjectHasProperty(device, &mute) {
            AudioObjectSetPropertyData(device, &mute, 0, nil, UInt32(MemoryLayout<UInt32>.size), &muted)
        }
    }

    private static let isLaptop: Bool = {
        guard let info = IOPSCopyPowerSourcesInfo()?.takeRetainedValue() else { return false }
        return !((IOPSCopyPowerSourcesList(info)?.takeRetainedValue() as? [Any]) ?? []).isEmpty
    }()

    /// Which drawing stands for it on the phone.
    private static func kind(_ output: Output) -> String {
        let name = output.name.lowercased()
        if ["headphone", "earbud", "buds", "airpods", "headset"].contains(where: name.contains) { return "headphones" }
        switch output.transport {
        case kAudioDeviceTransportTypeBuiltIn: return isLaptop ? "laptop" : "speaker"
        case kAudioDeviceTransportTypeHDMI, kAudioDeviceTransportTypeDisplayPort, kAudioDeviceTransportTypeThunderbolt: return "monitor"
        case kAudioDeviceTransportTypeBluetooth, kAudioDeviceTransportTypeBluetoothLE: return name.contains("speaker") ? "speaker" : "headphones"
        default: return "speaker"
        }
    }

    /// What the Mac controls page shows. `hidden` are parts of names the user never wants to see.
    static func list(hidden: [String]) -> [[String: Any]] {
        let now = current
        return outputs()
            .filter { output in output.device == now || !hidden.contains { output.name.localizedCaseInsensitiveContains($0) } }
            .map { ["n": number(for: $0.uid), "name": $0.name, "kind": kind($0), "on": $0.device == now] }
    }

    // MARK: microphones

    static func inputs() -> [AudioObjectID] {
        objects(kAudioHardwarePropertyDevices).filter { has($0, streams: kAudioObjectPropertyScopeInput) }
    }

    static func inputsInUse() -> [AudioObjectID] {
        inputs().filter { read($0, kAudioDevicePropertyDeviceIsRunningSomewhere, UInt32(0)) == 1 }
    }

    /// A microphone has a mute switch, or at least a level, or neither.
    private static func canSet(_ device: AudioObjectID, _ selector: AudioObjectPropertySelector) -> Bool {
        var place = address(selector, kAudioObjectPropertyScopeInput), can: DarwinBoolean = false
        return AudioObjectHasProperty(device, &place) && AudioObjectIsPropertySettable(device, &place, &can) == noErr && can.boolValue
    }

    private static func set<Value: BitwiseCopyable>(_ device: AudioObjectID, _ selector: AudioObjectPropertySelector, _ value: Value) {
        var place = address(selector, kAudioObjectPropertyScopeInput), value = value
        let status = AudioObjectSetPropertyData(device, &place, 0, nil, UInt32(MemoryLayout<Value>.size), &value)
        if status != noErr { log("microphone: error \(status)") }
    }

    private static let level = kAudioHardwareServiceDeviceProperty_VirtualMainVolume

    static func canMute(_ device: AudioObjectID) -> Bool { canSet(device, kAudioDevicePropertyMute) || canSet(device, level) }

    static func isMuted(_ device: AudioObjectID) -> Bool {
        canSet(device, kAudioDevicePropertyMute) ? read(device, kAudioDevicePropertyMute, UInt32(0), kAudioObjectPropertyScopeInput) == 1
            : read(device, level, Float32(1), kAudioObjectPropertyScopeInput) == 0
    }

    /// Returns the level it had, for `unmute`.
    static func mute(_ device: AudioObjectID) -> Float32 {
        let before = read(device, level, Float32(1), kAudioObjectPropertyScopeInput) ?? 1
        if canSet(device, kAudioDevicePropertyMute) { set(device, kAudioDevicePropertyMute, UInt32(1)) } else { set(device, level, Float32(0)) }
        return before
    }

    static func unmute(_ device: AudioObjectID, level before: Float32) {
        if canSet(device, kAudioDevicePropertyMute) { set(device, kAudioDevicePropertyMute, UInt32(0)) } else { set(device, level, before > 0 ? before : 1) }
    }
}
