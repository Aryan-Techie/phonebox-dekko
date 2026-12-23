// Dekko Recorder: records the main screen with the Mac's sound and, if wanted, the microphone. `dekko-mac record` opens
// it and, on the next tap, interrupts it; it then closes the file, shows it in the Finder and quits.
// It is an app of its own so that macOS asks for, and remembers, screen and microphone access under its name.
import AppKit
import AVFoundation
import ScreenCaptureKit

let config = Config.load()
let agent = Agent(address: config.phonebox)

final class Recorder: NSObject, SCStreamDelegate, SCRecordingOutputDelegate {
    private var stream: SCStream?
    private var file: URL?
    private var withMicrophone = false
    private var hasEnded = false

    private struct Refused: LocalizedError { let errorDescription: String? }

    func start() async {
        do { try await begin() } catch { end(error: error.localizedDescription) }
    }

    private func begin() async throws {
        if config.recorder.microphone { withMicrophone = await AVCaptureDevice.requestAccess(for: .audio) }
        guard CGPreflightScreenCaptureAccess() || CGRequestScreenCaptureAccess() else {
            throw Refused(errorDescription: "Screen recording is not allowed. Allow Dekko Recorder in System Settings > Privacy & Security.")
        }
        let content = try await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: true)
        guard let display = content.displays.first(where: { $0.displayID == CGMainDisplayID() }) ?? content.displays.first else {
            throw Refused(errorDescription: "There is no screen to record.")
        }
        let mode = CGDisplayCopyDisplayMode(display.displayID)
        let settings = SCStreamConfiguration()
        settings.width = mode?.pixelWidth ?? display.width
        settings.height = mode?.pixelHeight ?? display.height
        settings.minimumFrameInterval = CMTime(value: 1, timescale: 30)
        settings.capturesAudio = true
        settings.captureMicrophone = withMicrophone

        let output = SCRecordingOutputConfiguration()
        let folder = URL(fileURLWithPath: Files.expand(config.recorder.folder), isDirectory: true)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let name = DateFormatter()
        name.locale = Locale(identifier: "en_US_POSIX")
        name.dateFormat = "yyyy-MM-dd 'at' HH.mm.ss"
        let file = folder.appendingPathComponent("Screen Recording \(name.string(from: Date())).mov")
        self.file = file
        output.outputURL = file
        output.outputFileType = .mov
        output.videoCodecType = settings.width <= 4096 && settings.height <= 2304 ? .h264 : .hevc
#if compiler(>=6.4)
        // one sound track with both, which every player and website plays. Older systems write two tracks.
        if #available(macOS 27.0, *) { output.mixesAudioWithMicrophone = withMicrophone }
#endif
        let stream = SCStream(filter: SCContentFilter(display: display, excludingWindows: []), configuration: settings, delegate: self)
        try stream.addRecordingOutput(SCRecordingOutput(configuration: output, delegate: self))
        self.stream = stream
        try await stream.startCapture()
    }

    func stop() {
        guard let stream else { return end(error: nil) }
        Task { do { try await stream.stopCapture() } catch { self.end(error: error.localizedDescription) } }
        DispatchQueue.main.asyncAfter(deadline: .now() + 15) { self.end(error: nil) }   // a file that will not close must not keep it open
    }

    func recordingOutputDidStartRecording(_ output: SCRecordingOutput) {
        agent.push("recording", ["on": true, "since": Int(Date().timeIntervalSince1970 * 1000), "microphone": withMicrophone])
    }
    func recordingOutputDidFinishRecording(_ output: SCRecordingOutput) { end(error: nil) }
    func recordingOutput(_ output: SCRecordingOutput, didFailWithError error: Error) { end(error: error.localizedDescription) }
    func stream(_ stream: SCStream, didStopWithError error: Error) {   // stopped from the menu bar, or the screen went away
        DispatchQueue.main.asyncAfter(deadline: .now() + 2) { self.end(error: nil) }
    }

    private func end(error: String?) {
        DispatchQueue.main.async { [self] in
            guard !hasEnded else { return }
            hasEnded = true
            if let error { log(error) }
            let size = file.flatMap { try? FileManager.default.attributesOfItem(atPath: $0.path)[.size] as? Int } ?? 0
            agent.push("recording", size > 0 ? ["on": false, "saved": true] : ["on": false, "error": true])
            if let file, size > 0 { NSWorkspace.shared.activateFileViewerSelecting([file]) }
            try? FileManager.default.removeItem(at: Files.recorderPid)
            exit(0)
        }
    }
}

NSApplication.shared.setActivationPolicy(.accessory)
try? String(getpid()).write(to: Files.recorderPid, atomically: true, encoding: .utf8)
let recorder = Recorder()
signal(SIGINT, SIG_IGN)
let interrupt = DispatchSource.makeSignalSource(signal: SIGINT, queue: .main)
interrupt.setEventHandler { recorder.stop() }
interrupt.resume()
Task { await recorder.start() }
NSApplication.shared.run()
