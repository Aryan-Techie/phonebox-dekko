// The Mac's sound outputs and its volume, straight from Core Audio.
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

    private static func read<Value: BitwiseCopyable>(_ object: AudioObjectID, _ selector: AudioObjectPropertySelector, _ start: Value,
                                    _ scope: AudioObjectPropertyScope = kAudioObjectPropertyScopeGlobal) -> Value? {
        var place = address(selector, scope), value = start, size = UInt32(MemoryLayout<Value>.size)
        return AudioObjectGetPropertyData(object, &place, 0, nil, &size, &value) == noErr ? value : nil
    }

    private static func text(_ object: AudioObjectID, _ selector: AudioObjectPropertySelector) -> String {
        var place = address(selector), value: Unmanaged<CFString>?, size = UInt32(MemoryLayout<Unmanaged<CFString>?>.size)
        guard AudioObjectGetPropertyData(object, &place, 0, nil, &size, &value) == noErr else { return "" }
        return value?.takeRetainedValue() as String? ?? ""
    }

    static func outputs() -> [Output] {
        var place = address(kAudioHardwarePropertyDevices), size: UInt32 = 0
        guard AudioObjectGetPropertyDataSize(system, &place, 0, nil, &size) == noErr, size > 0 else { return [] }
        var devices = [AudioObjectID](repeating: 0, count: Int(size) / MemoryLayout<AudioObjectID>.size)
        guard AudioObjectGetPropertyData(system, &place, 0, nil, &size, &devices) == noErr else { return [] }
        return devices.compactMap { device in
            var streams = address(kAudioDevicePropertyStreams, kAudioObjectPropertyScopeOutput), bytes: UInt32 = 0
            guard AudioObjectGetPropertyDataSize(device, &streams, 0, nil, &bytes) == noErr, bytes > 0,
                  read(device, kAudioDevicePropertyIsHidden, UInt32(0)) != 1 else { return nil }
            return Output(device: device, uid: text(device, kAudioDevicePropertyDeviceUID), name: text(device, kAudioObjectPropertyName),
                          transport: read(device, kAudioDevicePropertyTransportType, UInt32(0)) ?? 0)
        }
    }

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
}
